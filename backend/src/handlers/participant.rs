use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    utils::security::sha256_hex,
    models::participant::*,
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

// DANH SÁCH TỔNG HỢP NGƯỜI THAM GIA (Mặc định lấy tất cả trong phạm vi quản lý, lọc tùy chọn theo community_id / event_id)
pub async fn list_all_managed_participants(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(q): Query<GlobalParticipantQuery>,
) -> ApiRes {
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
            e.id AS event_id,
            e.title AS event_title,
            c.id AS community_id,
            c.name AS community_name,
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
        JOIN events e ON e.id = r.event_id
        JOIN communities c ON c.id = e.community_id
        LEFT JOIN tickets t ON t.registration_id = r.id
        WHERE
            (
                $1 = TRUE
                OR e.organizer_id = $2
                OR EXISTS (
                    SELECT 1
                    FROM community_memberships cm
                    JOIN roles rl ON rl.id = cm.role_id
                    WHERE cm.community_id = e.community_id
                      AND cm.user_id = $2
                      AND cm.status = 'active'
                      AND rl.code IN ('community_admin', 'event_organizer')
                )
            )
            AND ($3::uuid IS NULL OR e.community_id = $3)
            AND ($4::uuid IS NULL OR e.id = $4)
            AND ($5::text IS NULL OR r.status::text = $5)
            AND (
                r.attendee_full_name ILIKE $6
                OR r.attendee_email::text ILIKE $6
                OR r.registration_reference ILIKE $6
                OR e.title ILIKE $6
                OR COALESCE(t.ticket_reference, '') ILIKE $6
            )
        ORDER BY
            CASE r.status
                WHEN 'pending_approval' THEN 1
                WHEN 'waitlisted' THEN 2
                WHEN 'confirmed' THEN 3
                ELSE 4
            END,
            r.created_at DESC
        LIMIT 300
        "#,
    )
    .bind(auth_user.is_super_admin)
    .bind(auth_user.id)
    .bind(q.community_id)
    .bind(q.event_id)
    .bind(q.status.filter(|s| !s.is_empty()))
    .bind(&search_pattern)
    .fetch_all(&state.db)
    .await
    .map_err(|e| {
        eprintln!("[ERROR list_all_managed_participants] {:?}", e);
        err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách người tham gia")
    })?;

    let participants: Vec<GlobalParticipantItem> = rows
        .into_iter()
        .map(|r| GlobalParticipantItem {
            registration_id: r.get("registration_id"),
            registration_reference: r.get("registration_reference"),
            event_id: r.get("event_id"),
            event_title: r.get("event_title"),
            community_id: r.get("community_id"),
            community_name: r.get("community_name"),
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

// 2. PHÊ DUYỆT / TỪ CHỐI / ĐẨY WAITLIST LÊN CONFIRMED + GỬI EMAIL TỰ ĐỘNG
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
        SELECT r.id, r.user_id, r.attendee_full_name,
               r.attendee_email::text AS attendee_email,
               r.status::text AS status,
               e.community_id, e.title AS event_title, e.start_time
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
    let attendee_email: String = reg.get("attendee_email");
    let community_id: Uuid = reg.get("community_id");
    let event_title: String = reg.get("event_title");
    let event_start_time: DateTime<Utc> = reg.get("start_time");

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
            let existing_ticket_ref: Option<String> =
                sqlx::query_scalar("SELECT ticket_reference FROM tickets WHERE registration_id = $1")
                    .bind(registration_id)
                    .fetch_optional(&mut *tx)
                    .await
                    .unwrap_or(None);

            let issued_ticket_ref = if let Some(existing_ref) = existing_ticket_ref {
                existing_ref
            } else {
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

                ticket_ref
            };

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
            .bind(format!(
                "Vé điện tử QR ({}) cho sự kiện '{}' đã sẵn sàng trong mục Sự kiện của tôi.",
                issued_ticket_ref, event_title
            ))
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

            tx.commit()
                .await
                .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

            // Gửi email vé điện tử chạy ngầm
            if let Some(mailer) = state.mailer.clone() {
                let start_str = event_start_time.format("%H:%M %d/%m/%Y (UTC)").to_string();
                tokio::spawn(async move {
                    if let Err(e) = mailer
                        .send_ticket_confirmation(
                            &attendee_email,
                            &attendee_name,
                            &event_title,
                            &issued_ticket_ref,
                            &start_str,
                        )
                        .await
                    {
                        eprintln!("[SMTP ERROR - APPROVE] {attendee_email}: {e}");
                    }
                });
            }

            Ok((StatusCode::OK, Json(json!({ "message": "Đã phê duyệt và phát hành vé QR thành công" }))))
        }

        "reject" => {
            let reason = req
                .reason
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Không đáp ứng điều kiện tham gia")
                .to_string();

            sqlx::query(
                r#"
                UPDATE event_registrations
                SET status = 'rejected'::registration_status_enum,
                    cancellation_reason = $1,
                    updated_at = NOW()
                WHERE id = $2
                "#,
            )
            .bind(&reason)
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

            tx.commit()
                .await
                .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

            // Gửi email thông báo từ chối chạy ngầm
            if let Some(mailer) = state.mailer.clone() {
                tokio::spawn(async move {
                    if let Err(e) = mailer
                        .send_registration_rejected(&attendee_email, &attendee_name, &event_title, &reason)
                        .await
                    {
                        eprintln!("[SMTP ERROR - REJECT] {attendee_email}: {e}");
                    }
                });
            }

            Ok((StatusCode::OK, Json(json!({ "message": "Đã từ chối đơn đăng ký" }))))
        }

        _ => Err(err(StatusCode::BAD_REQUEST, "invalid_action", "Hành động không hợp lệ")),
    }
}