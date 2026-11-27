use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    models::team::*,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. DANH SÁCH THÀNH VIÊN TRONG CỘNG ĐỒNG (Tìm kiếm + Lọc theo Role & Status)
pub async fn list_members(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Query(q): Query<ListMembersQuery>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.change_role", Some(community_id), None)
        .await
        .unwrap_or(false);

    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xem danh sách quản trị thành viên"));
    }

    let search_pattern = q.search.as_deref().map(|s| format!("%{}%", s.trim())).unwrap_or_else(|| "%".into());

    let rows = sqlx::query(
        r#"
        SELECT
            cm.id AS membership_id,
            u.id AS user_id,
            u.full_name,
            u.email::text AS email,
            u.avatar_url,
            r.code::text AS role_code,
            r.name AS role_name,
            cm.status::text AS status,
            cm.joined_at,
            u.last_active_at,
            (
                SELECT COUNT(*)
                FROM event_team_members etm
                JOIN events e ON e.id = etm.event_id
                WHERE etm.user_id = u.id AND e.community_id = cm.community_id AND etm.is_active = TRUE
            ) AS assigned_events_count,
            (
                SELECT COUNT(*)
                FROM membership_permission_overrides mpo
                WHERE mpo.membership_id = cm.id
            ) AS custom_overrides_count
        FROM community_memberships cm
        JOIN users u ON u.id = cm.user_id
        JOIN roles r ON r.id = cm.role_id
        WHERE cm.community_id = $1
          AND (u.full_name ILIKE $2 OR u.email::text ILIKE $2)
          AND ($3::text IS NULL OR r.code::text = $3)
          AND ($4::text IS NULL OR cm.status::text = $4)
        ORDER BY r.hierarchy_level DESC, cm.joined_at DESC
        "#,
    )
    .bind(community_id)
    .bind(&search_pattern)
    .bind(q.role.filter(|s| !s.is_empty()))
    .bind(q.status.filter(|s| !s.is_empty()))
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách thành viên"))?;

    let items: Vec<MemberItem> = rows
        .into_iter()
        .map(|row| MemberItem {
            membership_id: row.get("membership_id"),
            user_id: row.get("user_id"),
            full_name: row.get("full_name"),
            email: row.get("email"),
            avatar_url: row.get("avatar_url"),
            role_code: row.get("role_code"),
            role_name: row.get("role_name"),
            status: row.get("status"),
            assigned_events_count: row.get("assigned_events_count"),
            custom_overrides_count: row.get("custom_overrides_count"),
            joined_at: row.get("joined_at"),
            last_active_at: row.get("last_active_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "members": items }))))
}

// 2. XEM CHI TIẾT QUYỀN CỦA 1 THÀNH VIÊN (Quyền kế thừa từ Role + Custom Overrides)
pub async fn get_member_permissions(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((community_id, membership_id)): Path<(Uuid, Uuid)>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.change_role", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Không có quyền xem cấu hình phân quyền"));
    }

    let rows = sqlx::query(
        r#"
        SELECT
            p.id AS permission_id,
            p.code,
            p.category::text AS category,
            p.name,
            p.description,
            EXISTS (
                SELECT 1 FROM role_permissions rp
                WHERE rp.role_id = cm.role_id AND rp.permission_id = p.id
            ) AS role_inherited,
            mpo.is_granted AS custom_override
        FROM community_memberships cm
        CROSS JOIN permissions p
        LEFT JOIN membership_permission_overrides mpo
            ON mpo.membership_id = cm.id AND mpo.permission_id = p.id
        WHERE cm.id = $1 AND cm.community_id = $2
        ORDER BY p.category, p.code
        "#,
    )
    .bind(membership_id)
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách quyền"))?;

    let perms: Vec<PermissionStateItem> = rows
        .into_iter()
        .map(|row| {
            let role_inherited: bool = row.get("role_inherited");
            let custom_override: Option<bool> = row.get("custom_override");
            PermissionStateItem {
                permission_id: row.get("permission_id"),
                code: row.get("code"),
                category: row.get("category"),
                name: row.get("name"),
                description: row.get("description"),
                role_inherited,
                custom_override,
                effective: custom_override.unwrap_or(role_inherited),
            }
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "permissions": perms }))))
}

// 3. ĐỔI VAI TRÒ (ROLE) CỦA THÀNH VIÊN + GHI AUDIT LOG
pub async fn update_member_role(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((community_id, membership_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<UpdateRoleReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.change_role", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền thay đổi vai trò thành viên"));
    }

    if req.role_code == "super_admin" {
        return Err(err(StatusCode::FORBIDDEN, "invalid_role", "Không thể gán vai trò Super Admin ở cấp cộng đồng"));
    }

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    let old_role: String = sqlx::query_scalar(
        r#"
        SELECT r.code::text FROM community_memberships cm
        JOIN roles r ON r.id = cm.role_id
        WHERE cm.id = $1 AND cm.community_id = $2
        "#,
    )
    .bind(membership_id)
    .bind(community_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy thành viên"))?;

    let new_role_id: Uuid = sqlx::query_scalar("SELECT id FROM roles WHERE code::text = $1")
        .bind(&req.role_code)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
        .ok_or_else(|| err(StatusCode::BAD_REQUEST, "invalid_role", "Vai trò không tồn tại"))?;

    sqlx::query("UPDATE community_memberships SET role_id = $1 WHERE id = $2")
        .bind(new_role_id)
        .bind(membership_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể cập nhật vai trò"))?;

    // Ghi Audit Log (Module 11)
    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description,
            result_status, previous_values, new_values
        )
        VALUES (
            $1, $2, 'permission'::audit_category_enum, 'member.role_changed',
            'community_membership', $3, $4,
            'success'::audit_result_enum, $5, $6
        )
        "#,
    )
    .bind(community_id)
    .bind(auth_user.id)
    .bind(membership_id)
    .bind(format!("Thay đổi vai trò từ {} sang {}", old_role, req.role_code))
    .bind(json!({ "role_code": old_role }))
    .bind(json!({ "role_code": req.role_code }))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Cập nhật vai trò thành công" }))))
}

// 4. CẬP NHẬT QUYỀN GHI ĐÈ (CUSTOM PERMISSION OVERRIDES) + GHI AUDIT LOG
pub async fn update_member_permissions(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((community_id, membership_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<UpdatePermissionsReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.change_role", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền chỉnh sửa phân quyền chi tiết"));
    }

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    for item in &req.overrides {
        let perm_id_opt: Option<Uuid> = sqlx::query_scalar("SELECT id FROM permissions WHERE code = $1")
            .bind(&item.permission_code)
            .fetch_optional(&mut *tx)
            .await
            .unwrap_or(None);

        let Some(perm_id) = perm_id_opt else { continue };

        match item.is_granted {
            Some(granted) => {
                sqlx::query(
                    r#"
                    INSERT INTO membership_permission_overrides (membership_id, permission_id, is_granted, granted_by)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (membership_id, permission_id)
                    DO UPDATE SET is_granted = EXCLUDED.is_granted, granted_by = EXCLUDED.granted_by, updated_at = NOW()
                    "#,
                )
                .bind(membership_id)
                .bind(perm_id)
                .bind(granted)
                .bind(auth_user.id)
                .execute(&mut *tx)
                .await
                .ok();
            }
            None => {
                sqlx::query(
                    "DELETE FROM membership_permission_overrides WHERE membership_id = $1 AND permission_id = $2",
                )
                .bind(membership_id)
                .bind(perm_id)
                .execute(&mut *tx)
                .await
                .ok();
            }
        }
    }

    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES (
            $1, $2, 'permission'::audit_category_enum, 'member.permissions_updated',
            'community_membership', $3, 'Cập nhật phân quyền tùy chỉnh cho thành viên', 'success'::audit_result_enum
        )
        "#,
    )
    .bind(community_id)
    .bind(auth_user.id)
    .bind(membership_id)
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu dữ liệu"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Đã lưu cấu hình quyền thành công" }))))
}

// 5. TẠM KHÓA / KÍCH HOẠT LẠI / XÓA THÀNH VIÊN (MEMBER LIFECYCLE)
pub async fn update_member_status(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((community_id, membership_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<UpdateMemberStatusReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "community.suspend_member", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền thay đổi trạng thái thành viên"));
    }

    if !matches!(req.status.as_str(), "active" | "suspended" | "removed") {
        return Err(err(StatusCode::BAD_REQUEST, "invalid_status", "Trạng thái không hợp lệ"));
    }

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    sqlx::query(
        r#"
        UPDATE community_memberships
        SET status = $1::membership_status_enum,
            suspended_at = CASE WHEN $1 = 'suspended' THEN NOW() ELSE NULL END
        WHERE id = $2 AND community_id = $3
        "#,
    )
    .bind(&req.status)
    .bind(membership_id)
    .bind(community_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể cập nhật trạng thái"))?;

    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status, new_values
        )
        VALUES (
            $1, $2, 'team'::audit_category_enum, 'member.status_changed',
            'community_membership', $3, $4, 'success'::audit_result_enum, $5
        )
        "#,
    )
    .bind(community_id)
    .bind(auth_user.id)
    .bind(membership_id)
    .bind(format!("Chuyển trạng thái thành viên sang {}", req.status))
    .bind(json!({ "status": req.status, "reason": req.reason }))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đã cập nhật trạng thái thành viên" }))))
}