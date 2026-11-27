use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{Duration, Utc};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    models::invitation::*,
    utils::security::{generate_opaque_token, sha256_hex},
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. TẠO LỜI MỜI MỚI (Email / Link / QR)
pub async fn create_invitation(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Json(req): Json<CreateInvitationReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.invite", Some(community_id), req.event_id)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền tạo lời mời trong cộng đồng này"));
    }

    if req.role_code == "super_admin" {
        return Err(err(StatusCode::FORBIDDEN, "unauthorized_role", "Không thể mời với vai trò Super Admin"));
    }
    if !matches!(req.delivery_method.as_str(), "email" | "share_link" | "qr_code") {
        return Err(err(StatusCode::BAD_REQUEST, "invalid_method", "Phương thức gửi không hợp lệ"));
    }
    if req.delivery_method == "email" && req.recipient_email.as_deref().unwrap_or("").trim().is_empty() {
        return Err(err(StatusCode::BAD_REQUEST, "email_required", "Vui lòng nhập email người nhận"));
    }

    let role_id: Uuid = sqlx::query_scalar("SELECT id FROM roles WHERE code::text = $1")
        .bind(&req.role_code)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
        .ok_or_else(|| err(StatusCode::BAD_REQUEST, "invalid_role", "Vai trò không tồn tại"))?;

    let expires_at = match req.expires_in.as_str() {
        "2h" => Some(Utc::now() + Duration::hours(2)),
        "1d" => Some(Utc::now() + Duration::days(1)),
        "7d" => Some(Utc::now() + Duration::days(7)),
        "never" => None,
        _ => return Err(err(StatusCode::BAD_REQUEST, "invalid_expiry", "Thời hạn chỉ chấp nhận: 2h, 1d, 7d, never")),
    };

    let max_uses = req.max_uses.unwrap_or(1).max(1);
    let raw_token = generate_opaque_token();
    let token_hash = sha256_hex(&raw_token);

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    let inv_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO invitations (
            community_id, event_id, invited_by_user_id, recipient_email,
            assigned_role_id, delivery_method, token_hash, message, max_uses, expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6::invitation_delivery_enum, $7, $8, $9, $10)
        RETURNING id
        "#,
    )
    .bind(community_id)
    .bind(req.event_id)
    .bind(auth_user.id)
    .bind(req.recipient_email.as_deref().map(|s| s.trim()).filter(|s| !s.is_empty()))
    .bind(role_id)
    .bind(&req.delivery_method)
    .bind(&token_hash)
    .bind(req.message)
    .bind(max_uses)
    .bind(expires_at)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể tạo lời mời"))?;

    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, event_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status, new_values
        )
        VALUES (
            $1, $2, $3, 'invitation'::audit_category_enum, 'invitation.created',
            'invitation', $4, $5, 'success'::audit_result_enum, $6
        )
        "#,
    )
    .bind(community_id)
    .bind(req.event_id)
    .bind(auth_user.id)
    .bind(inv_id)
    .bind(format!("Tạo lời mời vai trò {} ({})", req.role_code, req.delivery_method))
    .bind(json!({ "role_code": req.role_code, "delivery_method": req.delivery_method, "max_uses": max_uses }))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu dữ liệu"))?;

    let invite_url = format!("{}/invite?token={}", state.app_url, raw_token);

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": inv_id,
            "invite_url": invite_url,
            "message": "Tạo lời mời thành công"
        })),
    ))
}

// 2. DANH SÁCH LỜI MỜI CỦA CỘNG ĐỒNG
pub async fn list_invitations(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Query(q): Query<ListInvitationsQuery>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.invite", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xem danh sách lời mời"));
    }

    // Tự động chuyển trạng thái các lời mời quá hạn sang expired
    sqlx::query(
        "UPDATE invitations SET status = 'expired'::invitation_status_enum WHERE community_id = $1 AND status = 'pending' AND expires_at IS NOT NULL AND expires_at < NOW()",
    )
    .bind(community_id)
    .execute(&state.db)
    .await
    .ok();

    let rows = sqlx::query(
        r#"
        SELECT
            i.id, i.community_id, i.event_id, e.title AS event_title,
            i.recipient_email::text AS recipient_email,
            r.code::text AS role_code, r.name AS role_name,
            i.delivery_method::text AS delivery_method,
            i.status::text AS status,
            i.max_uses, i.use_count, i.message, i.expires_at, i.created_at
        FROM invitations i
        JOIN roles r ON r.id = i.assigned_role_id
        LEFT JOIN events e ON e.id = i.event_id
        WHERE i.community_id = $1
          AND ($2::text IS NULL OR i.status::text = $2)
        ORDER BY i.created_at DESC
        "#,
    )
    .bind(community_id)
    .bind(q.status.filter(|s| !s.is_empty()))
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách lời mời"))?;

    let items: Vec<InvitationItem> = rows
        .into_iter()
        .map(|row| InvitationItem {
            id: row.get("id"),
            community_id: row.get("community_id"),
            event_id: row.get("event_id"),
            event_title: row.get("event_title"),
            recipient_email: row.get("recipient_email"),
            role_code: row.get("role_code"),
            role_name: row.get("role_name"),
            delivery_method: row.get("delivery_method"),
            status: row.get("status"),
            max_uses: row.get("max_uses"),
            use_count: row.get("use_count"),
            message: row.get("message"),
            expires_at: row.get("expires_at"),
            created_at: row.get("created_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "invitations": items }))))
}

// 3. THU HỒI LỜI MỜI (REVOKE)
pub async fn revoke_invitation(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((community_id, invitation_id)): Path<(Uuid, Uuid)>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.invite", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền thu hồi lời mời"));
    }

    let result = sqlx::query(
        r#"
        UPDATE invitations
        SET status = 'revoked'::invitation_status_enum, revoked_by_user_id = $1, revoked_at = NOW()
        WHERE id = $2 AND community_id = $3 AND status = 'pending'
        "#,
    )
    .bind(auth_user.id)
    .bind(invitation_id)
    .bind(community_id)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    if result.rows_affected() == 0 {
        return Err(err(StatusCode::BAD_REQUEST, "cannot_revoke", "Lời mời không tồn tại hoặc không ở trạng thái chờ"));
    }

    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES ($1, $2, 'invitation'::audit_category_enum, 'invitation.revoked', 'invitation', $3, 'Thu hồi lời mời', 'success'::audit_result_enum)
        "#,
    )
    .bind(community_id)
    .bind(auth_user.id)
    .bind(invitation_id)
    .execute(&state.db)
    .await
    .ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đã thu hồi lời mời" }))))
}

// 4. XEM TRƯỚC THÔNG TIN LỜI MỜI QUA TOKEN (KHÔNG CẦN ĐĂNG NHẬP)
pub async fn preview_invitation(State(state): State<AppState>, Query(q): Query<TokenQuery>) -> ApiRes {
    let token_hash = sha256_hex(&q.token);

    let row = sqlx::query(
        r#"
        SELECT
            i.status::text AS status, i.expires_at, i.max_uses, i.use_count, i.message,
            c.name AS community_name, e.title AS event_title,
            r.name AS role_name, u.full_name AS invited_by_name
        FROM invitations i
        JOIN roles r ON r.id = i.assigned_role_id
        JOIN users u ON u.id = i.invited_by_user_id
        LEFT JOIN communities c ON c.id = i.community_id
        LEFT JOIN events e ON e.id = i.event_id
        WHERE i.token_hash = $1
        "#,
    )
    .bind(&token_hash)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "invalid_invitation", "Lời mời không tồn tại hoặc đường dẫn sai"))?;

    let status: String = row.get("status");
    let expires_at: Option<chrono::DateTime<Utc>> = row.get("expires_at");
    let max_uses: i32 = row.get("max_uses");
    let use_count: i32 = row.get("use_count");

    if status == "revoked" {
        return Err(err(StatusCode::GONE, "revoked_invitation", "Lời mời này đã bị quản trị viên thu hồi"));
    }
    if status == "accepted" || use_count >= max_uses {
        return Err(err(StatusCode::GONE, "used_invitation", "Lời mời này đã được sử dụng hết lượt"));
    }
    if status == "expired" || expires_at.map(|t| t < Utc::now()).unwrap_or(false) {
        return Err(err(StatusCode::GONE, "expired_invitation", "Lời mời này đã hết hạn"));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "community_name": row.get::<Option<String>, _>("community_name"),
            "event_title": row.get::<Option<String>, _>("event_title"),
            "role_name": row.get::<String, _>("role_name"),
            "invited_by_name": row.get::<String, _>("invited_by_name"),
            "message": row.get::<Option<String>, _>("message"),
            "expires_at": expires_at
        })),
    ))
}

// 5. CHẤP NHẬN LỜI MỜI (YÊU CẦU ĐĂNG NHẬP, BACKEND XÁC THỰC SCOPE)
pub async fn accept_invitation(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<AcceptInvitationReq>,
) -> ApiRes {
    let token_hash = sha256_hex(&req.token);
    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    let row = sqlx::query(
        r#"
        SELECT i.id, i.community_id, i.event_id, i.recipient_email::text AS recipient_email,
               i.assigned_role_id, r.code::text AS role_code, i.status::text AS status,
               i.max_uses, i.use_count, i.expires_at
        FROM invitations i
        JOIN roles r ON r.id = i.assigned_role_id
        WHERE i.token_hash = $1
        FOR UPDATE OF i
        "#,
    )
    .bind(&token_hash)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "invalid_invitation", "Lời mời không hợp lệ"))?;

    let status: String = row.get("status");
    let max_uses: i32 = row.get("max_uses");
    let use_count: i32 = row.get("use_count");
    let expires_at: Option<chrono::DateTime<Utc>> = row.get("expires_at");
    let recipient_email: Option<String> = row.get("recipient_email");

    if status == "revoked" {
        return Err(err(StatusCode::GONE, "revoked_invitation", "Lời mời đã bị thu hồi"));
    }
    if status == "accepted" || use_count >= max_uses {
        return Err(err(StatusCode::GONE, "used_invitation", "Lời mời đã hết lượt sử dụng"));
    }
    if status == "expired" || expires_at.map(|t| t < Utc::now()).unwrap_or(false) {
        return Err(err(StatusCode::GONE, "expired_invitation", "Lời mời đã hết hạn"));
    }
    if let Some(ref target_email) = recipient_email {
        if !target_email.eq_ignore_ascii_case(&auth_user.email) {
            return Err(err(StatusCode::FORBIDDEN, "email_mismatch", "Lời mời này được gửi cho một địa chỉ email khác"));
        }
    }

    let inv_id: Uuid = row.get("id");
    let community_id: Option<Uuid> = row.get("community_id");
    let event_id: Option<Uuid> = row.get("event_id");
    let assigned_role_id: Uuid = row.get("assigned_role_id");
    let role_code: String = row.get("role_code");

    // 1. Gán vào community_memberships nếu có community_id
    if let Some(cid) = community_id {
        sqlx::query(
            r#"
            INSERT INTO community_memberships (community_id, user_id, role_id, status)
            VALUES ($1, $2, $3, 'active'::membership_status_enum)
            ON CONFLICT (community_id, user_id)
            DO UPDATE SET role_id = EXCLUDED.role_id, status = 'active'::membership_status_enum, updated_at = NOW()
            "#,
        )
        .bind(cid)
        .bind(auth_user.id)
        .bind(assigned_role_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể thêm vào cộng đồng"))?;
    }

    // 2. Nếu có event_id và role thuộc nhóm tổ chức/tình nguyện viên -> gán vào event_team_members
    if let Some(eid) = event_id {
        let team_role = match role_code.as_str() {
            "event_organizer" | "community_admin" => Some("co_organizer"),
            "volunteer" => Some("volunteer"),
            _ => None,
        };
        if let Some(tr) = team_role {
            sqlx::query(
                r#"
                INSERT INTO event_team_members (event_id, user_id, role_type, is_active)
                VALUES ($1, $2, $3::event_team_role_enum, TRUE)
                ON CONFLICT (event_id, user_id)
                DO UPDATE SET role_type = EXCLUDED.role_type, is_active = TRUE, updated_at = NOW()
                "#,
            )
            .bind(eid)
            .bind(auth_user.id)
            .bind(tr)
            .execute(&mut *tx)
            .await
            .ok();
        }
    }

    // 3. Cập nhật lượt dùng & trạng thái lời mời
    let next_uses = use_count + 1;
    let next_status = if next_uses >= max_uses { "accepted" } else { "pending" };

    sqlx::query(
        r#"
        UPDATE invitations
        SET use_count = $1,
            status = $2::invitation_status_enum,
            accepted_by_user_id = $3,
            accepted_at = NOW()
        WHERE id = $4
        "#,
    )
    .bind(next_uses)
    .bind(next_status)
    .bind(auth_user.id)
    .bind(inv_id)
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu dữ liệu"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Bạn đã tham gia thành công!" }))))
}