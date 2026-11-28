use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    utils::security::sha256_hex,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

fn build_qr_payload(ticket_reference: &str, secret: &str) -> String {
    let sig = &sha256_hex(&format!("{}:{}", ticket_reference, secret))[..16];
    format!("{}.{}", ticket_reference, sig)
}

#[derive(Debug, Deserialize)]
pub struct ParticipantQuery {
    pub status: Option<String>, // confirmed, pending_approval, waitlisted, rejected, cancelled
    pub search: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct RegistrationDecisionReq {
    pub action: String, // "approve" | "reject" | "promote_waitlist"
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ParticipantItem {
    pub registration_id: Uuid,
    pub registration_reference: String,
    pub user_id: Uuid,
    pub attendee_full_name: String,
    pub attendee_email: String,
    pub attendee_phone: Option<String>,
    pub status: String,
    pub waitlist_position: Option<i32>,
    pub ticket_reference: Option<String>,
    pub ticket_status: Option<String>,
    pub checked_in_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

// 1. DANH SÁCH NGƯỜI THAM GIA CỦA 1 SỰ KIỆN
pub async fn list_participants(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Query(q): Query<ParticipantQuery>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "event.edit_assigned", None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền xem danh sách người tham gia sự kiện này",
        ));
    }

    let search_pattern = q
        .search
        .as_deref()
        .map(|s| format!("%{}%", s.trim()))
        .unwrap_or_else(|| "%".into());

    let rows = sqlx::query(
        r#"
        SELECT
            r.id AS registration_id,
            r.registration_reference,
            r.user_id,
            r.attendee_full_name,
            r.attendee_email::text AS attendee_email,
            r.attendee_phone,
            r.status::text AS status,
            r.waitlist_position,
            t.ticket_reference,
            t.status::text AS ticket_status,
            t.checked_in_at,
            r.created_at
        FROM event_registrations r
        LEFT JOIN tickets t ON t.registration_id = r.id
        WHERE r.event_id = $1
          AND ($2::text IS NULL OR r.status::text = $2)
          AND (
              r.attendee_full_name ILIKE $3
              OR r.attendee_email::text ILIKE $3
              OR r.registration_reference ILIKE $3
              OR COALESCE(t.ticket_reference, '') ILIKE $3
          )
        ORDER BY
            CASE r.status
                WHEN 'pending_approval' THEN 1
                WHEN 'waitlisted' THEN 2
                WHEN 'confirmed' THEN 3
                ELSE 4
            END,
            r.waitlist_position ASC NULLS LAST,
            r.created_at DESC
        LIMIT 200
        "#,
    )
    .bind(event_id)
    .bind(q.status.filter(|s| !s.is_empty()))
    .bind(&search_pattern)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách người tham gia"))?;

    let participants: Vec<ParticipantItem> = rows
        .into_iter()
        .map(|r| ParticipantItem {
            registration_id: r.get("registration_id"),
            registration_reference: r.get("registration_reference"),
            user_id: r.get("user_id"),
            attendee_full_name: r.get("attendee_full_name"),
            attendee_email: r.get("attendee_email"),
            attendee_phone: r.get("attendee_phone"),
            status: r.get("status"),
            waitlist_position: r.get("waitlist_position"),
            ticket_reference: r.get("ticket_reference"),
            ticket_status: r.get("ticket_status"),
            checked_in_at: r.get("checked_in_at"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "participants": participants }))))
}

// 2. PHÊ DUYỆT / TỪ CHỐI / ĐẨY WAITLIST LÊN CONFIRMED
pub async fn decide_registration(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((event_id, registration_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<RegistrationDecisionReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "event.edit_assigned", None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền phê duyệt đăng ký cho sự kiện này",
        ));
    }

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kết nối DB"))?;

    let reg = sqlx::query(
        r#"
        SELECT r.id, r.user_id, r.attendee_full_name, r.status::text AS status,
               e.community_id, e.title AS event_title
        FROM event_registrations r
        JOIN events e ON e.id = r.event_id
        WHERE r.id = $1 AND r.event_id = $2
        FOR UPDATE
        "#,
    )
    .bind(registration_id)
    .bind(event_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi truy vấn đăng ký"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy đơn đăng ký"))?;

    let attendee_user_id: Uuid = reg.get("user_id");
    let attendee_name: String = reg.get("attendee_full_name");
    let community_id: Uuid = reg.get("community_id");
    let event_title: String = reg.get("event_title");

    match req.action.as_str() {
        "approve" | "promote_waitlist" => {
            sqlx::query(
                r#"
                UPDATE event_registrations
                SET status = 'confirmed'::registration_status_enum,
                    waitlist_position = NULL,
                    updated_at = NOW()
                WHERE id = $1
                "#,
            )
            .bind(registration_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể duyệt đăng ký"))?;

            // Tự động phát hành Vé điện tử QR nếu chưa có
            let existing_ticket: Option<Uuid> =
                sqlx::query_scalar("SELECT id FROM tickets WHERE registration_id = $1")
                    .bind(registration_id)
                    .fetch_optional(&mut *tx)
                    .await
                    .unwrap_or(None);

            if existing_ticket.is_none() {
                let short_code = &Uuid::new_v4().to_string().replace('-', "")[..6].to_uppercase();
                let ticket_ref = format!("EVT-{}", short_code);
                let qr_payload = build_qr_payload(&ticket_ref, &state.jwt_secret);
                let qr_hash = sha256_hex(&qr_payload);

                sqlx::query(
                    r#"
                    INSERT INTO tickets (ticket_reference, registration_id, event_id, user_id, qr_token_hash, status)
                    VALUES ($1, $2, $3, $4, $5, 'valid'::ticket_status_enum)
                    "#,
                )
                .bind(&ticket_ref)
                .bind(registration_id)
                .bind(event_id)
                .bind(attendee_user_id)
                .bind(&qr_hash)
                .execute(&mut *tx)
                .await
                .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "ticket_error", "Lỗi phát hành vé QR"))?;
            }

            // Gửi thông báo cho người tham gia
            let notif_title = if req.action == "promote_waitlist" {
                "Bạn đã được chuyển từ danh sách chờ lên chính thức"
            } else {
                "Đăng ký sự kiện đã được phê duyệt"
            };
            sqlx::query(
                r#"
                INSERT INTO notifications (
                    recipient_user_id, category, notification_type, title, description,
                    related_entity_type, related_entity_id, action_route
                )
                VALUES ($1, 'registrations'::notification_category_enum, 'registration_approved', $2, $3, 'event', $4, '/my-events')
                "#,
            )
            .bind(attendee_user_id)
            .bind(notif_title)
            .bind(format!("Vé điện tử QR cho sự kiện '{}' đã sẵn sàng trong mục Sự kiện của tôi.", event_title))
            .bind(event_id)
            .execute(&mut *tx)
            .await
            .ok();

            // Ghi Audit Log
            sqlx::query(
                r#"
                INSERT INTO audit_logs (
                    community_id, event_id, actor_user_id, action_category, action_type,
                    target_resource_type, target_resource_id, description, result_status
                )
                VALUES ($1, $2, $3, 'event'::audit_category_enum, 'registration.approved', 'registration', $4, $5, 'success'::audit_result_enum)
                "#,
            )
            .bind(community_id)
            .bind(event_id)
            .bind(auth_user.id)
            .bind(registration_id)
            .bind(format!("Phê duyệt đăng ký cho {} tại sự kiện '{}'", attendee_name, event_title))
            .execute(&mut *tx)
            .await
            .ok();

            tx.commit().await.ok();
            Ok((StatusCode::OK, Json(json!({ "message": "Đã phê duyệt và phát hành vé QR thành công" }))))
        }

        "reject" => {
            let reason = req
                .reason
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Không đáp ứng điều kiện tham gia");

            sqlx::query(
                r#"
                UPDATE event_registrations
                SET status = 'rejected'::registration_status_enum,
                    cancellation_reason = $1,
                    updated_at = NOW()
                WHERE id = $2
                "#,
            )
            .bind(reason)
            .bind(registration_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể từ chối đăng ký"))?;

            sqlx::query(
                r#"
                INSERT INTO notifications (
                    recipient_user_id, category, notification_type, title, description,
                    related_entity_type, related_entity_id, action_route
                )
                VALUES ($1, 'registrations'::notification_category_enum, 'registration_rejected', 'Đăng ký sự kiện chưa được duyệt', $2, 'event', $3, '/my-events')
                "#,
            )
            .bind(attendee_user_id)
            .bind(format!("Đơn đăng ký sự kiện '{}' bị từ chối. Lý do: {}", event_title, reason))
            .bind(event_id)
            .execute(&mut *tx)
            .await
            .ok();

            sqlx::query(
                r#"
                INSERT INTO audit_logs (
                    community_id, event_id, actor_user_id, action_category, action_type,
                    target_resource_type, target_resource_id, description, result_status
                )
                VALUES ($1, $2, $3, 'event'::audit_category_enum, 'registration.rejected', 'registration', $4, $5, 'success'::audit_result_enum)
                "#,
            )
            .bind(community_id)
            .bind(event_id)
            .bind(auth_user.id)
            .bind(registration_id)
            .bind(format!("Từ chối đăng ký của {} (Lý do: {})", attendee_name, reason))
            .execute(&mut *tx)
            .await
            .ok();

            tx.commit().await.ok();
            Ok((StatusCode::OK, Json(json!({ "message": "Đã từ chối đơn đăng ký" }))))
        }

        _ => Err(err(StatusCode::BAD_REQUEST, "invalid_action", "Hành động không hợp lệ")),
    }
}