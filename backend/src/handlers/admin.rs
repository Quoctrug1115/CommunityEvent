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
    models::admin::{
        AnalyticsSummary, AuditLogItem, AuditLogQuery, CategoryDistributionItem,
        EventPerformanceItem,
    },
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. DANH SÁCH NHẬT KÝ HOẠT ĐỘNG (AUDIT LOGS)
pub async fn list_audit_logs(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Query(q): Query<AuditLogQuery>,
) -> ApiRes {
    let allowed = check_permission(
        &state.db,
        &auth_user,
        "analytics.view_stats",
        Some(community_id),
        None,
    )
    .await
    .unwrap_or(false)
        || check_permission(
            &state.db,
            &auth_user,
            "community.change_role",
            Some(community_id),
            None,
        )
        .await
        .unwrap_or(false);

    if !allowed {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền xem nhật ký hoạt động của cộng đồng này",
        ));
    }

    let limit = q.limit.unwrap_or(100).clamp(1, 500);
    let search_pattern = q
        .search
        .as_deref()
        .map(|s| format!("%{}%", s.trim()))
        .unwrap_or_else(|| "%".to_string());

    let rows = sqlx::query(
        r#"
        SELECT
            a.id,
            a.community_id,
            a.event_id,
            a.actor_user_id,
            u.full_name AS actor_name,
            u.email::text AS actor_email,
            a.action_category::text AS action_category,
            a.action_type,
            a.target_resource_type,
            a.target_resource_id,
            a.description,
            a.result_status::text AS result_status,
            a.created_at
        FROM audit_logs a
        LEFT JOIN users u ON u.id = a.actor_user_id
        WHERE a.community_id = $1
          AND ($2::text IS NULL OR a.action_category::text = $2)
          AND (
              a.description ILIKE $3
              OR a.action_type ILIKE $3
              OR COALESCE(u.full_name, '') ILIKE $3
              OR COALESCE(u.email::text, '') ILIKE $3
          )
        ORDER BY a.created_at DESC
        LIMIT $4
        "#,
    )
    .bind(community_id)
    .bind(q.category.filter(|s| !s.is_empty()))
    .bind(&search_pattern)
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|e| {
        eprintln!("[ERROR list_audit_logs] {:?}", e);
        err(
            StatusCode::INTERNAL_SERVER_ERROR,
            "db_error",
            "Lỗi tải nhật ký hoạt động",
        )
    })?;

    let logs: Vec<AuditLogItem> = rows
        .into_iter()
        .map(|r| AuditLogItem {
            id: r.get("id"),
            community_id: r.get("community_id"),
            event_id: r.get("event_id"),
            actor_user_id: r.get("actor_user_id"),
            actor_name: r.get("actor_name"),
            actor_email: r.get("actor_email"),
            action_category: r.get("action_category"),
            action_type: r.get("action_type"),
            target_resource_type: r.get("target_resource_type"),
            target_resource_id: r.get("target_resource_id"),
            description: r.get("description"),
            result_status: r.get("result_status"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "logs": logs }))))
}

// 2. THỐNG KÊ & BÁO CÁO CỘNG ĐỒNG (KÈM ĐIỂM HÀI LÒNG ĐÁNH GIÁ)
pub async fn get_community_analytics(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
) -> ApiRes {
    let allowed = check_permission(
        &state.db,
        &auth_user,
        "analytics.view_stats",
        Some(community_id),
        None,
    )
    .await
    .unwrap_or(false);

    if !allowed {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền xem thống kê của cộng đồng này",
        ));
    }

    // Tổng quan sự kiện, đăng ký, check-in
    let summary_row = sqlx::query(
        r#"
        SELECT
            (SELECT COUNT(*)::bigint FROM events WHERE community_id = $1) AS total_events,
            (SELECT COUNT(*)::bigint FROM events WHERE community_id = $1 AND status = 'published'::event_status_enum) AS published_events,
            (SELECT COUNT(*)::bigint
             FROM event_registrations r
             JOIN events e ON e.id = r.event_id
             WHERE e.community_id = $1) AS total_registrations,
            (SELECT COUNT(*)::bigint
             FROM event_registrations r
             JOIN events e ON e.id = r.event_id
             WHERE e.community_id = $1 AND r.status = 'confirmed'::registration_status_enum) AS confirmed_registrations,
            (SELECT COUNT(*)::bigint
             FROM tickets t
             JOIN event_registrations r ON r.id = t.registration_id
             JOIN events e ON e.id = r.event_id
             WHERE e.community_id = $1 AND t.status = 'checked_in'::ticket_status_enum) AS total_checkins,
            (SELECT COUNT(*)::bigint
             FROM event_feedbacks f
             JOIN events e ON e.id = f.event_id
             WHERE e.community_id = $1) AS total_feedbacks,
            (SELECT COALESCE(ROUND(AVG(f.rating)::numeric, 2)::float8, 0.0)
             FROM event_feedbacks f
             JOIN events e ON e.id = f.event_id
             WHERE e.community_id = $1) AS average_rating
        "#,
    )
    .bind(community_id)
    .fetch_one(&state.db)
    .await
    .map_err(|e| {
        eprintln!("[ERROR get_community_analytics summary] {:?}", e);
        err(
            StatusCode::INTERNAL_SERVER_ERROR,
            "db_error",
            "Lỗi tổng hợp chỉ số cộng đồng",
        )
    })?;

    let confirmed_regs: i64 = summary_row.get("confirmed_registrations");
    let total_checkins: i64 = summary_row.get("total_checkins");
    let overall_rate = if confirmed_regs > 0 {
        ((total_checkins as f64 / confirmed_regs as f64) * 10000.0).round() / 100.0
    } else {
        0.0
    };

    let summary = AnalyticsSummary {
        total_events: summary_row.get("total_events"),
        published_events: summary_row.get("published_events"),
        total_registrations: summary_row.get("total_registrations"),
        confirmed_registrations: confirmed_regs,
        total_checkins,
        overall_attendance_rate_pct: overall_rate,
        average_rating: summary_row.get("average_rating"),
        total_feedbacks: summary_row.get("total_feedbacks"),
    };

    // Phân bổ sự kiện theo danh mục
    let cat_rows = sqlx::query(
        r#"
        SELECT
            COALESCE(c.name, 'Chưa phân loại') AS category_name,
            COUNT(e.id)::bigint AS event_count
        FROM events e
        LEFT JOIN event_categories c ON c.id = e.category_id
        WHERE e.community_id = $1
        GROUP BY c.name
        ORDER BY event_count DESC, category_name ASC
        "#,
    )
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .map_err(|e| {
        eprintln!("[ERROR get_community_analytics categories] {:?}", e);
        err(
            StatusCode::INTERNAL_SERVER_ERROR,
            "db_error",
            "Lỗi tải phân bổ danh mục",
        )
    })?;

    let category_distribution: Vec<CategoryDistributionItem> = cat_rows
        .into_iter()
        .map(|r| CategoryDistributionItem {
            category_name: r.get("category_name"),
            event_count: r.get("event_count"),
        })
        .collect();

    // Hiệu suất từng sự kiện (kèm số lượng & điểm đánh giá trung bình)
    let event_rows = sqlx::query(
        r#"
        SELECT
            e.id AS event_id,
            e.title,
            e.status::text AS status,
            e.start_time,
            e.capacity,
            (SELECT COUNT(*)::bigint
             FROM event_registrations r
             WHERE r.event_id = e.id AND r.status = 'confirmed'::registration_status_enum) AS confirmed_registrations,
            (SELECT COUNT(*)::bigint
             FROM tickets t
             JOIN event_registrations r ON r.id = t.registration_id
             WHERE r.event_id = e.id AND t.status = 'checked_in'::ticket_status_enum) AS checked_in_count,
            (SELECT COUNT(*)::bigint
             FROM event_registrations r
             WHERE r.event_id = e.id AND r.status = 'pending_approval'::registration_status_enum) AS pending_approvals,
            (SELECT COUNT(*)::bigint
             FROM event_registrations r
             WHERE r.event_id = e.id AND r.status = 'waitlisted'::registration_status_enum) AS waitlist_count,
            (SELECT COUNT(*)::bigint
             FROM event_feedbacks f
             WHERE f.event_id = e.id) AS feedback_count,
            (SELECT COALESCE(ROUND(AVG(f.rating)::numeric, 2)::float8, 0.0)
             FROM event_feedbacks f
             WHERE f.event_id = e.id) AS average_rating
        FROM events e
        WHERE e.community_id = $1
        ORDER BY e.start_time DESC
        LIMIT 100
        "#,
    )
    .bind(community_id)
    .fetch_all(&state.db)
    .await
    .map_err(|e| {
        eprintln!("[ERROR get_community_analytics events] {:?}", e);
        err(
            StatusCode::INTERNAL_SERVER_ERROR,
            "db_error",
            "Lỗi tải hiệu suất sự kiện",
        )
    })?;

    let events: Vec<EventPerformanceItem> = event_rows
        .into_iter()
        .map(|r| {
            let confirmed: i64 = r.get("confirmed_registrations");
            let checked_in: i64 = r.get("checked_in_count");
            let rate = if confirmed > 0 {
                ((checked_in as f64 / confirmed as f64) * 10000.0).round() / 100.0
            } else {
                0.0
            };

            EventPerformanceItem {
                event_id: r.get("event_id"),
                title: r.get("title"),
                status: r.get("status"),
                start_time: r.get("start_time"),
                capacity: r.get("capacity"),
                confirmed_registrations: confirmed,
                checked_in_count: checked_in,
                attendance_rate_pct: rate,
                pending_approvals: r.get("pending_approvals"),
                waitlist_count: r.get("waitlist_count"),
                average_rating: r.get("average_rating"),
                feedback_count: r.get("feedback_count"),
            }
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "summary": summary,
            "category_distribution": category_distribution,
            "events": events
        })),
    ))
}