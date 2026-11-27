use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::AuthUser,
    models::notification::*,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. DANH SÁCH THÔNG BÁO + SỐ LƯỢNG CHƯA ĐỌC
pub async fn list_notifications(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(q): Query<ListNotificationsQuery>,
) -> ApiRes {
    let limit = q.limit.unwrap_or(50).clamp(1, 100);
    let unread_only = q.unread_only.unwrap_or(false);

    let rows = sqlx::query(
        r#"
        SELECT
            id, category::text AS category, notification_type,
            title, description, related_entity_type, related_entity_id,
            action_route, is_read, read_at, created_at
        FROM notifications
        WHERE recipient_user_id = $1
          AND ($2::text IS NULL OR category::text = $2)
          AND ($3 = FALSE OR is_read = FALSE)
        ORDER BY created_at DESC
        LIMIT $4
        "#,
    )
    .bind(auth_user.id)
    .bind(q.category.filter(|s| !s.is_empty()))
    .bind(unread_only)
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách thông báo"))?;

    let unread_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM notifications WHERE recipient_user_id = $1 AND is_read = FALSE",
    )
    .bind(auth_user.id)
    .fetch_one(&state.db)
    .await
    .unwrap_or(0);

    let items: Vec<NotificationItem> = rows
        .into_iter()
        .map(|r| NotificationItem {
            id: r.get("id"),
            category: r.get("category"),
            notification_type: r.get("notification_type"),
            title: r.get("title"),
            description: r.get("description"),
            related_entity_type: r.get("related_entity_type"),
            related_entity_id: r.get("related_entity_id"),
            action_route: r.get("action_route"),
            is_read: r.get("is_read"),
            read_at: r.get("read_at"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "unread_count": unread_count,
            "notifications": items
        })),
    ))
}

// 2. ĐÁNH DẤU 1 THÔNG BÁO ĐÃ ĐỌC
pub async fn mark_as_read(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(notification_id): Path<Uuid>,
) -> ApiRes {
    sqlx::query(
        r#"
        UPDATE notifications
        SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
        WHERE id = $1 AND recipient_user_id = $2
        "#,
    )
    .bind(notification_id)
    .bind(auth_user.id)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi cập nhật thông báo"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Đã đánh dấu đã đọc" }))))
}

// 3. ĐÁNH DẤU TẤT CẢ ĐÃ ĐỌC
pub async fn mark_all_as_read(State(state): State<AppState>, auth_user: AuthUser) -> ApiRes {
    sqlx::query(
        r#"
        UPDATE notifications
        SET is_read = TRUE, read_at = NOW()
        WHERE recipient_user_id = $1 AND is_read = FALSE
        "#,
    )
    .bind(auth_user.id)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi cập nhật thông báo"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Đã đánh dấu tất cả thông báo là đã đọc" }))))
}

// 4. LẤY CÀI ĐẶT THÔNG BÁO (NOTIFICATION PREFERENCES)
pub async fn get_preferences(State(state): State<AppState>, auth_user: AuthUser) -> ApiRes {
    let row = sqlx::query(
        r#"
        SELECT channel_in_app, channel_push, channel_email,
               pref_event_reminders, pref_registration_updates,
               pref_invitations, pref_volunteer_tasks, pref_announcements
        FROM notification_preferences
        WHERE user_id = $1
        "#,
    )
    .bind(auth_user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải cài đặt thông báo"))?;

    let prefs = match row {
        Some(r) => NotificationPreferencesDto {
            channel_in_app: r.get("channel_in_app"),
            channel_push: r.get("channel_push"),
            channel_email: r.get("channel_email"),
            pref_event_reminders: r.get("pref_event_reminders"),
            pref_registration_updates: r.get("pref_registration_updates"),
            pref_invitations: r.get("pref_invitations"),
            pref_volunteer_tasks: r.get("pref_volunteer_tasks"),
            pref_announcements: r.get("pref_announcements"),
        },
        None => NotificationPreferencesDto {
            channel_in_app: true,
            channel_push: true,
            channel_email: true,
            pref_event_reminders: true,
            pref_registration_updates: true,
            pref_invitations: true,
            pref_volunteer_tasks: true,
            pref_announcements: true,
        },
    };

    Ok((StatusCode::OK, Json(json!({ "preferences": prefs }))))
}

// 5. CẬP NHẬT CÀI ĐẶT THÔNG BÁO
pub async fn update_preferences(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<NotificationPreferencesDto>,
) -> ApiRes {
    sqlx::query(
        r#"
        INSERT INTO notification_preferences (
            user_id, channel_in_app, channel_push, channel_email,
            pref_event_reminders, pref_registration_updates,
            pref_invitations, pref_volunteer_tasks, pref_announcements
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (user_id) DO UPDATE SET
            channel_in_app = EXCLUDED.channel_in_app,
            channel_push = EXCLUDED.channel_push,
            channel_email = EXCLUDED.channel_email,
            pref_event_reminders = EXCLUDED.pref_event_reminders,
            pref_registration_updates = EXCLUDED.pref_registration_updates,
            pref_invitations = EXCLUDED.pref_invitations,
            pref_volunteer_tasks = EXCLUDED.pref_volunteer_tasks,
            pref_announcements = EXCLUDED.pref_announcements,
            updated_at = NOW()
        "#,
    )
    .bind(auth_user.id)
    .bind(req.channel_in_app)
    .bind(req.channel_push)
    .bind(req.channel_email)
    .bind(req.pref_event_reminders)
    .bind(req.pref_registration_updates)
    .bind(req.pref_invitations)
    .bind(req.pref_volunteer_tasks)
    .bind(req.pref_announcements)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể lưu cài đặt thông báo"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Đã lưu cài đặt thông báo" }))))
}