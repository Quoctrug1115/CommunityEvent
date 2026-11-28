use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};

use serde_json::{json, Value};
use sqlx::Row;
use std::time::Duration;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    models::announcement::*,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

async fn has_announce_permission(state: &AppState, auth_user: &AuthUser, event_id: Uuid) -> bool {
    if check_permission(&state.db, auth_user, "event.send_announcements", None, Some(event_id))
        .await
        .unwrap_or(false)
    {
        return true;
    }
    check_permission(&state.db, auth_user, "event.edit_assigned", None, Some(event_id))
        .await
        .unwrap_or(false)
}

// 1. XEM LỊCH SỬ THÔNG BÁO CỦA SỰ KIỆN
pub async fn list_event_announcements(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
) -> ApiRes {
    if !has_announce_permission(&state, &auth_user, event_id).await {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền xem thông báo của sự kiện này",
        ));
    }

    let rows = sqlx::query(
        r#"
        SELECT a.id, a.title, a.message, a.target_audience, a.send_email,
               a.recipient_count, a.created_at, u.full_name AS sender_name
        FROM event_announcements a
        JOIN users u ON u.id = a.sender_user_id
        WHERE a.event_id = $1
        ORDER BY a.created_at DESC
        LIMIT 50
        "#,
    )
    .bind(event_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải lịch sử thông báo"))?;

    let announcements: Vec<AnnouncementItem> = rows
        .into_iter()
        .map(|r| AnnouncementItem {
            id: r.get("id"),
            title: r.get("title"),
            message: r.get("message"),
            target_audience: r.get("target_audience"),
            send_email: r.get("send_email"),
            recipient_count: r.get("recipient_count"),
            sender_name: r.get("sender_name"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "announcements": announcements }))))
}

// 2. GỬI THÔNG BÁO HÀNG LOẠT (IN-APP + EMAIL SMTP)
#[axum::debug_handler]
pub async fn send_event_announcement(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<SendAnnouncementReq>,
) -> ApiRes {
    if !has_announce_permission(&state, &auth_user, event_id).await {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền gửi thông báo cho sự kiện này",
        ));
    }

    let title = req.title.trim().to_string();
    let message = req.message.trim().to_string();
    if title.is_empty() || message.is_empty() {
        return Err(err(
            StatusCode::BAD_REQUEST,
            "invalid_input",
            "Tiêu đề và nội dung thông báo không được để trống",
        ));
    }

    let target_audience = match req.target_audience.as_deref() {
        Some("checked_in") => "checked_in",
        Some("all_active") => "all_active",
        _ => "confirmed",
    };
    let send_email = req.send_email.unwrap_or(true);

    let event_row = sqlx::query("SELECT community_id, title FROM events WHERE id = $1")
        .bind(event_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi truy vấn sự kiện"))?
        .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện"))?;

    let community_id: Uuid = event_row.get("community_id");
    let event_title: String = event_row.get("title");

    // Lấy danh sách người nhận theo nhóm đối tượng
    let recipients = sqlx::query(
        r#"
        SELECT DISTINCT r.user_id, r.attendee_full_name, r.attendee_email::text AS attendee_email
        FROM event_registrations r
        LEFT JOIN tickets t ON t.registration_id = r.id
        WHERE r.event_id = $1
          AND (
              ($2 = 'confirmed' AND r.status = 'confirmed'::registration_status_enum)
              OR ($2 = 'checked_in' AND t.status = 'checked_in'::ticket_status_enum)
              OR ($2 = 'all_active' AND r.status IN (
                  'confirmed'::registration_status_enum,
                  'pending_approval'::registration_status_enum,
                  'waitlisted'::registration_status_enum
              ))
          )
        "#,
    )
    .bind(event_id)
    .bind(target_audience)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lấy danh sách người nhận"))?;

    if recipients.is_empty() {
        return Err(err(
            StatusCode::BAD_REQUEST,
            "no_recipients",
            "Không có người tham gia nào thuộc nhóm đối tượng đã chọn",
        ));
    }

    let recipient_count = recipients.len() as i32;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kết nối DB"))?;

    let announcement_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO event_announcements (
            event_id, sender_user_id, title, message, target_audience, send_email, recipient_count
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
        "#,
    )
    .bind(event_id)
    .bind(auth_user.id)
    .bind(&title)
    .bind(&message)
    .bind(target_audience)
    .bind(send_email)
    .bind(recipient_count)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể lưu lịch sử thông báo"))?;

    let action_route = format!("/events/{}", event_id);
    let notif_title = format!("[{}] {}", event_title, title);
    let mut email_targets: Vec<(String, String)> = Vec::with_capacity(recipients.len());

    for r in recipients {
        let user_id: Uuid = r.get("user_id");
        let name: String = r.get("attendee_full_name");
        let email: String = r.get("attendee_email");
        email_targets.push((email, name));

        sqlx::query(
            r#"
            INSERT INTO notifications (
                recipient_user_id, category, notification_type, title, description,
                related_entity_type, related_entity_id, action_route
            )
            VALUES ($1, 'registrations'::notification_category_enum, 'event_announcement', $2, $3, 'event', $4, $5)
            "#,
        )
        .bind(user_id)
        .bind(&notif_title)
        .bind(&message)
        .bind(event_id)
        .bind(&action_route)
        .execute(&mut *tx)
        .await
        .ok();
    }

    // Ghi Audit Log
    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, event_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES ($1, $2, $3, 'event'::audit_category_enum, 'event.announcement_sent', 'event', $2, $4, 'success'::audit_result_enum)
        "#,
    )
    .bind(community_id)
    .bind(event_id)
    .bind(auth_user.id)
    .bind(format!(
        "Gửi thông báo '{}' tới {} người tham gia ({})",
        title, recipient_count, target_audience
    ))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit()
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

    // Phát email SMTP tuần tự chạy ngầm
    if send_email {
        if let Some(mailer) = state.mailer.clone() {
            let ev_id_str = event_id.to_string();
            let ev_title_clone = event_title.clone();
            let title_clone = title.clone();
            let msg_clone = message.clone();
            tokio::spawn(async move {
                for (email, name) in email_targets {
                    if let Err(e) = mailer
                        .send_event_announcement(
                            &email,
                            &name,
                            &ev_title_clone,
                            &title_clone,
                            &msg_clone,
                            &ev_id_str,
                        )
                        .await
                    {
                        eprintln!("[SMTP ERROR - ANNOUNCEMENT] {email}: {e}");
                    }
                    tokio::time::sleep(Duration::from_millis(120)).await;
                }
            });
        }
    }

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": announcement_id,
            "recipient_count": recipient_count,
            "message": format!("Đã gửi thông báo tới {} người tham gia", recipient_count)
        })),
    ))
}