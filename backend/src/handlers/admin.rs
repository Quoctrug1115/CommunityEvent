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
    models::admin::*,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. DANH SÁCH NHẬT KÝ HOẠT ĐỘNG / AUDIT LOGS (Module 11)
pub async fn list_audit_logs(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Query(q): Query<AuditLogQuery>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "analytics.view_stats", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xem nhật ký hoạt động của cộng đồng này"));
    }

    let search_pattern = q.search.as_deref().map(|s| format!("%{}%", s.trim())).unwrap_or_else(|| "%".into());
    let limit = q.limit.unwrap_or(50).clamp(1, 200);

    let rows = sqlx::query(
        r#"
        SELECT
            al.id,
            COALESCE(u.full_name, 'Hệ thống (System)') AS actor_name,
            al.actor_role_snapshot,
            al.action_category::text AS action_category,
            al.action_type,
            al.description,
            al.result_status::text AS result_status,
            e.title AS event_title,
            al.previous_values,
            al.new_values,
            al.created_at
        FROM audit_logs al
        LEFT JOIN users u ON u.id = al.actor_user_id
        LEFT JOIN events e ON e.id = al.event_id
        WHERE al.community_id = $1
          AND (al.description ILIKE $2 OR al.action_type ILIKE $2 OR COALESCE(u.full_name, '') ILIKE $2)
          AND ($3::text IS NULL OR al.action_category::text = $3)
          AND ($4::text IS NULL OR al.result_status::text = $4)
        ORDER BY al.created_at DESC
        LIMIT $5
        "#,
    )
    .bind(community_id)
    .bind(&search_pattern)
    .bind(q.category.filter(|s| !s.is_empty()))
    .bind(q.result_status.filter(|s| !s.is_empty()))
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải nhật ký hoạt động"))?;

    let logs: Vec<AuditLogItem> = rows
        .into_iter()
        .map(|r| AuditLogItem {
            id: r.get("id"),
            actor_name: r.get("actor_name"),
            actor_role_snapshot: r.get("actor_role_snapshot"),
            action_category: r.get("action_category"),
            action_type: r.get("action_type"),
            description: r.get("description"),
            result_status: r.get("result_status"),
            event_title: r.get("event_title"),
            previous_values: r.get("previous_values"),
            new_values: r.get("new_values"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "logs": logs }))))
}

// 2. THỐNG KÊ & BÁO CÁO HIỆU SUẤT CỘNG ĐỒNG (Module 13)
pub async fn get_community_analytics(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "analytics.view_stats", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xem thống kê cộng đồng này"));
    }

    // 2.1. Tổng quan cộng đồng từ View v_community_analytics_summary
    let summary_row = sqlx::query(
        r#"
        SELECT
            total_events,
            published_events,
            total_registrations::BIGINT AS total_registrations,
            confirmed_registrations::BIGINT AS confirmed_registrations,
            total_checkins::BIGINT AS total_checkins,
            overall_attendance_rate_pct::FLOAT8 AS overall_attendance_rate_pct
        FROM v_community_analytics_summary
        WHERE community_id = $1
        "#,
    )
    .bind(community_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải tổng quan thống kê"))?;

    let summary = match summary_row {
        Some(r) => json!({
            "total_events": r.get::<i64, _>("total_events"),
            "published_events": r.get::<i64, _>("published_events"),
            "total_registrations": r.get::<i64, _>("total_registrations"),
            "confirmed_registrations": r.get::<i64, _>("confirmed_registrations"),
            "total_checkins": r.get::<i64, _>("total_checkins"),
            "overall_attendance_rate_pct": r.get::<f64, _>("overall_attendance_rate_pct"),
        }),
        None => json!({
            "total_events": 0, "published_events": 0, "total_registrations": 0,
            "confirmed_registrations": 0, "total_checkins": 0, "overall_attendance_rate_pct": 0.0
        }),
    };

    // 2.2. Hiệu suất từng sự kiện từ View v_event_performance_summary
    let perf_rows = sqlx::query(
        r#"
        SELECT
            event_id, title, status::text AS status, start_time, capacity,
            total_registrations, confirmed_registrations, pending_approvals,
            waitlist_count, checked_in_count,
            attendance_rate_pct::FLOAT8 AS attendance_rate_pct,
            capacity_utilization_pct::FLOAT8 AS capacity_utilization_pct
        FROM v_event_performance_summary
        WHERE community_id = $1
        ORDER BY start_time DESC
        LIMIT 30
        "#,
    )
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải báo cáo sự kiện"))?;

    let events: Vec<EventPerformanceItem> = perf_rows
        .into_iter()
        .map(|r| EventPerformanceItem {
            event_id: r.get("event_id"),
            title: r.get("title"),
            status: r.get("status"),
            start_time: r.get("start_time"),
            capacity: r.get("capacity"),
            total_registrations: r.get("total_registrations"),
            confirmed_registrations: r.get("confirmed_registrations"),
            pending_approvals: r.get("pending_approvals"),
            waitlist_count: r.get("waitlist_count"),
            checked_in_count: r.get("checked_in_count"),
            attendance_rate_pct: r.get("attendance_rate_pct"),
            capacity_utilization_pct: r.get("capacity_utilization_pct"),
        })
        .collect();

    // 2.3. Phân bổ sự kiện theo danh mục
    let cat_rows = sqlx::query(
        r#"
        SELECT COALESCE(c.name, 'Khác') AS category_name, COUNT(e.id) AS event_count
        FROM events e
        LEFT JOIN event_categories c ON c.id = e.category_id
        WHERE e.community_id = $1
        GROUP BY c.name
        ORDER BY event_count DESC
        "#,
    )
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    let category_distribution: Vec<Value> = cat_rows
        .into_iter()
        .map(|r| {
            json!({
                "category_name": r.get::<String, _>("category_name"),
                "event_count": r.get::<i64, _>("event_count"),
            })
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "summary": summary,
            "events": events,
            "category_distribution": category_distribution
        })),
    ))
}