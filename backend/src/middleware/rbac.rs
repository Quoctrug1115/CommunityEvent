use axum::{
    async_trait,
    extract::{FromRef, FromRequestParts},
    http::{header, request::Parts, StatusCode},
    Json,
};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{models::auth::AccessClaims, utils::security::decode_access_token, AppState};

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub id: Uuid,
    pub email: String,
    pub is_super_admin: bool,
}

#[async_trait]
impl<S> FromRequestParts<S> for AuthUser
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = (StatusCode, Json<serde_json::Value>);

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let app_state = AppState::from_ref(state);
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| {
                (
                    StatusCode::UNAUTHORIZED,
                    Json(json!({ "error": "unauthorized", "message": "Thiếu Authorization token" })),
                )
            })?;

        let token = auth_header.strip_prefix("Bearer ").ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "unauthorized", "message": "Định dạng Bearer token không hợp lệ" })),
            )
        })?;

        let claims: AccessClaims = decode_access_token(token, &app_state.jwt_secret).map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "session_expired", "message": "Phiên đăng nhập đã hết hạn hoặc không hợp lệ" })),
            )
        })?;

        // Kiểm tra lại trạng thái user trong DB (đảm bảo tài khoản bị suspend/disable bị chặn ngay lập tức)
        let status_opt: Option<String> = sqlx::query_scalar(
            "SELECT status::text FROM users WHERE id = $1 AND deleted_at IS NULL",
        )
        .bind(claims.sub)
        .fetch_optional(&app_state.db)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "server_error", "message": "Lỗi kiểm tra tài khoản" })),
            )
        })?;

        match status_opt.as_deref() {
            Some("active") => Ok(AuthUser {
                id: claims.sub,
                email: claims.email,
                is_super_admin: claims.is_super_admin,
            }),
            Some("suspended") => Err((
                StatusCode::FORBIDDEN,
                Json(json!({ "error": "account_suspended", "message": "Tài khoản đang bị tạm khóa" })),
            )),
            Some("disabled") => Err((
                StatusCode::FORBIDDEN,
                Json(json!({ "error": "account_disabled", "message": "Tài khoản đã bị vô hiệu hóa" })),
            )),
            _ => Err((
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "unauthorized", "message": "Tài khoản không hợp lệ" })),
            )),
        }
    }
}

/// Kiểm tra quyền theo thứ tự ưu tiên:
/// 1. Super Admin -> luôn được phép
/// 2. Event-scoped override (nếu có event_id)
/// 3. Community-scoped override (membership_permission_overrides)
/// 4. Quyền mặc định của Role trong Community (role_permissions)
pub async fn check_permission(
    db: &PgPool,
    user: &AuthUser,
    permission_code: &str,
    community_id: Option<Uuid>,
    event_id: Option<Uuid>,
) -> Result<bool, sqlx::Error> {
    if user.is_super_admin {
        return Ok(true);
    }

    // 1. Kiểm tra Event-scoped permission override (nếu hành động gắn với sự kiện cụ thể)
    if let Some(eid) = event_id {
        let event_override: Option<bool> = sqlx::query_scalar(
            r#"
            SELECT etp.is_granted
            FROM event_team_members etm
            JOIN event_team_permissions etp ON etp.event_team_member_id = etm.id
            JOIN permissions p ON p.id = etp.permission_id
            WHERE etm.event_id = $1 AND etm.user_id = $2 AND etm.is_active = TRUE AND p.code = $3
            "#,
        )
        .bind(eid)
        .bind(user.id)
        .bind(permission_code)
        .fetch_optional(db)
        .await?;

        if let Some(granted) = event_override {
            return Ok(granted);
        }
    }

    // 2. Xác định community_id (từ tham số hoặc truy ra từ event_id)
    let resolved_comm_id = match community_id {
        Some(cid) => Some(cid),
        None => match event_id {
            Some(eid) => sqlx::query_scalar("SELECT community_id FROM events WHERE id = $1")
                .bind(eid)
                .fetch_optional(db)
                .await?,
            None => None,
        },
    };

    let Some(cid) = resolved_comm_id else {
        return Ok(false);
    };

    // 3. Kiểm tra membership_permission_overrides (ghi đè cấp thành viên cộng đồng)
    let comm_override: Option<bool> = sqlx::query_scalar(
        r#"
        SELECT mpo.is_granted
        FROM community_memberships cm
        JOIN membership_permission_overrides mpo ON mpo.membership_id = cm.id
        JOIN permissions p ON p.id = mpo.permission_id
        WHERE cm.community_id = $1 AND cm.user_id = $2 AND cm.status = 'active' AND p.code = $3
        "#,
    )
    .bind(cid)
    .bind(user.id)
    .bind(permission_code)
    .fetch_optional(db)
    .await?;

    if let Some(granted) = comm_override {
        return Ok(granted);
    }

    // 4. Kiểm tra quyền kế thừa từ Role mặc định trong cộng đồng
    let role_granted: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS (
            SELECT 1
            FROM community_memberships cm
            JOIN role_permissions rp ON rp.role_id = cm.role_id
            JOIN permissions p ON p.id = rp.permission_id
            WHERE cm.community_id = $1 AND cm.user_id = $2 AND cm.status = 'active' AND p.code = $3
        )
        "#,
    )
    .bind(cid)
    .bind(user.id)
    .bind(permission_code)
    .fetch_one(db)
    .await?;

    Ok(role_granted)
}