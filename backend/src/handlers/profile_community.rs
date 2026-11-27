use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    utils::security::{hash_password, verify_password},
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

#[derive(Debug, Deserialize)]
pub struct UpdateProfileReq {
    pub full_name: String,
    pub phone_number: Option<String>,
    pub bio: Option<String>,
    pub location: Option<String>,
    pub theme: Option<String>,    // light, dark, system
    pub language: Option<String>, // vi, en
    pub privacy_show_profile: Option<bool>,
    pub privacy_show_attendance: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordReq {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCommunitySettingsReq {
    pub name: String,
    pub description: Option<String>,
    pub rules: Option<String>,
    pub location: Option<String>,
    pub is_public: bool,
    pub requires_join_approval: bool,
}

// 1. LẤY HỒ SƠ & CÀI ĐẶT CÁ NHÂN (Module 14)
pub async fn get_profile(State(state): State<AppState>, auth_user: AuthUser) -> ApiRes {
    let row = sqlx::query(
        r#"
        SELECT
            u.id, u.email::text AS email, u.full_name, u.phone_number, u.bio, u.location, u.avatar_url,
            COALESCE(s.theme::text, 'light') AS theme,
            COALESCE(s.language, 'vi') AS language,
            COALESCE(s.privacy_show_profile, TRUE) AS privacy_show_profile,
            COALESCE(s.privacy_show_attendance, FALSE) AS privacy_show_attendance
        FROM users u
        LEFT JOIN user_settings s ON s.user_id = u.id
        WHERE u.id = $1
        "#,
    )
    .bind(auth_user.id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải hồ sơ cá nhân"))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "profile": {
                "id": row.get::<Uuid, _>("id"),
                "email": row.get::<String, _>("email"),
                "full_name": row.get::<String, _>("full_name"),
                "phone_number": row.get::<Option<String>, _>("phone_number"),
                "bio": row.get::<Option<String>, _>("bio"),
                "location": row.get::<Option<String>, _>("location"),
                "avatar_url": row.get::<Option<String>, _>("avatar_url"),
                "theme": row.get::<String, _>("theme"),
                "language": row.get::<String, _>("language"),
                "privacy_show_profile": row.get::<bool, _>("privacy_show_profile"),
                "privacy_show_attendance": row.get::<bool, _>("privacy_show_attendance"),
            }
        })),
    ))
}

// 2. CẬP NHẬT HỒ SƠ & CÀI ĐẶT CÁ NHÂN
pub async fn update_profile(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<UpdateProfileReq>,
) -> ApiRes {
    if req.full_name.trim().len() < 2 {
        return Err(err(StatusCode::BAD_REQUEST, "validation_error", "Họ và tên phải từ 2 ký tự trở lên"));
    }

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    sqlx::query(
        "UPDATE users SET full_name = $1, phone_number = $2, bio = $3, location = $4 WHERE id = $5",
    )
    .bind(req.full_name.trim())
    .bind(&req.phone_number)
    .bind(&req.bio)
    .bind(&req.location)
    .bind(auth_user.id)
    .execute(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể cập nhật hồ sơ"))?;

    sqlx::query(
        r#"
        INSERT INTO user_settings (user_id, theme, language, privacy_show_profile, privacy_show_attendance)
        VALUES ($1, $2::theme_mode_enum, $3, $4, $5)
        ON CONFLICT (user_id) DO UPDATE SET
            theme = EXCLUDED.theme,
            language = EXCLUDED.language,
            privacy_show_profile = EXCLUDED.privacy_show_profile,
            privacy_show_attendance = EXCLUDED.privacy_show_attendance,
            updated_at = NOW()
        "#,
    )
    .bind(auth_user.id)
    .bind(req.theme.as_deref().unwrap_or("light"))
    .bind(req.language.as_deref().unwrap_or("vi"))
    .bind(req.privacy_show_profile.unwrap_or(true))
    .bind(req.privacy_show_attendance.unwrap_or(false))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.ok();
    Ok((StatusCode::OK, Json(json!({ "message": "Đã lưu thông tin hồ sơ và cài đặt" }))))
}

// 3. ĐỔI MẬT KHẨU
pub async fn change_password(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<ChangePasswordReq>,
) -> ApiRes {
    if req.new_password.len() < 8 {
        return Err(err(StatusCode::BAD_REQUEST, "validation_error", "Mật khẩu mới phải từ 8 ký tự trở lên"));
    }

    let current_hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .bind(auth_user.id)
        .fetch_one(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    if !verify_password(&req.current_password, &current_hash) {
        return Err(err(StatusCode::BAD_REQUEST, "wrong_password", "Mật khẩu hiện tại không đúng"));
    }

    let new_hash = hash_password(&req.new_password)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "hash_error", "Lỗi mã hóa mật khẩu"))?;

    sqlx::query("UPDATE users SET password_hash = $1 WHERE id = $2")
        .bind(&new_hash)
        .bind(auth_user.id)
        .execute(&state.db)
        .await
        .ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đổi mật khẩu thành công" }))))
}

// 4. DANH SÁCH SỰ KIỆN QUẢN LÝ (CHO ORGANIZER DASHBOARD — bao gồm cả Draft/Cancelled)
pub async fn list_managed_events(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "event.edit_assigned", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xem bảng điều khiển tổ chức"));
    }

    let rows = sqlx::query(
        r#"
        SELECT
            event_id, title, status::text AS status, start_time, capacity,
            total_registrations, confirmed_registrations, pending_approvals, checked_in_count
        FROM v_event_performance_summary
        WHERE community_id = $1
        ORDER BY start_time DESC
        LIMIT 50
        "#,
    )
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải sự kiện quản lý"))?;

    let events: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.get::<Uuid, _>("event_id"),
                "title": r.get::<String, _>("title"),
                "status": r.get::<String, _>("status"),
                "start_time": r.get::<chrono::DateTime<chrono::Utc>, _>("start_time"),
                "capacity": r.get::<Option<i32>, _>("capacity"),
                "total_registrations": r.get::<i64, _>("total_registrations"),
                "confirmed_registrations": r.get::<i64, _>("confirmed_registrations"),
                "pending_approvals": r.get::<i64, _>("pending_approvals"),
                "checked_in_count": r.get::<i64, _>("checked_in_count"),
            })
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "events": events }))))
}

// 5. LẤY & CẬP NHẬT CÀI ĐẶT CỘNG ĐỒNG (Community Settings)
pub async fn get_community_settings(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.manage_settings", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền quản lý cài đặt cộng đồng"));
    }

    let row = sqlx::query(
        "SELECT id, name, slug::text AS slug, description, rules, location, is_public, requires_join_approval FROM communities WHERE id = $1",
    )
    .bind(community_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy cộng đồng"))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "community": {
                "id": row.get::<Uuid, _>("id"),
                "name": row.get::<String, _>("name"),
                "slug": row.get::<String, _>("slug"),
                "description": row.get::<Option<String>, _>("description"),
                "rules": row.get::<Option<String>, _>("rules"),
                "location": row.get::<Option<String>, _>("location"),
                "is_public": row.get::<bool, _>("is_public"),
                "requires_join_approval": row.get::<bool, _>("requires_join_approval"),
            }
        })),
    ))
}

pub async fn update_community_settings(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Json(req): Json<UpdateCommunitySettingsReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.manage_settings", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền chỉnh sửa cài đặt cộng đồng"));
    }

    sqlx::query(
        r#"
        UPDATE communities
        SET name = $1, description = $2, rules = $3, location = $4,
            is_public = $5, requires_join_approval = $6
        WHERE id = $7
        "#,
    )
    .bind(req.name.trim())
    .bind(&req.description)
    .bind(&req.rules)
    .bind(&req.location)
    .bind(req.is_public)
    .bind(req.requires_join_approval)
    .bind(community_id)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể lưu cài đặt cộng đồng"))?;

    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES ($1, $2, 'community'::audit_category_enum, 'community.settings_updated', 'community', $1, 'Cập nhật cài đặt cộng đồng', 'success'::audit_result_enum)
        "#,
    )
    .bind(community_id)
    .bind(auth_user.id)
    .execute(&state.db)
    .await
    .ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đã cập nhật cài đặt cộng đồng" }))))
}