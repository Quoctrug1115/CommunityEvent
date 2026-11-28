use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    models::event::*,
    AppState,
};
#[derive(Debug, Deserialize)]
pub struct AgendaItemInput {
    pub title: String,
    pub description: Option<String>,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub speaker_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SpeakerInput {
    pub name: String,
    pub role_title: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEventReq {
    pub category_id: Option<Uuid>,
    pub title: String,
    pub short_description: Option<String>,
    pub full_description: Option<String>,
    pub cover_image_url: Option<String>,
    pub format: String, // "in_person" | "online" | "hybrid"
    pub venue_name: Option<String>,
    pub venue_address: Option<String>,
    pub online_meeting_url: Option<String>,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub capacity: Option<i32>,
    pub requires_approval: bool,
    pub waitlist_enabled: bool,
    pub visibility: String, // "public" | "community_only" | "private_invite_only"
    pub agenda_items: Option<Vec<AgendaItemInput>>,
    pub speakers: Option<Vec<SpeakerInput>>,
}

pub async fn update_event(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<UpdateEventReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "event.edit_assigned", None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(
            StatusCode::FORBIDDEN,
            "access_denied",
            "Bạn không có quyền chỉnh sửa sự kiện này",
        ));
    }

    if req.title.trim().is_empty() || req.end_time <= req.start_time {
        return Err(err(
            StatusCode::BAD_REQUEST,
            "invalid_input",
            "Tên sự kiện không được trống và thời gian kết thúc phải sau thời gian bắt đầu",
        ));
    }

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kết nối DB"))?;

    let community_id: Uuid = sqlx::query_scalar(
        r#"
        UPDATE events
        SET category_id = $1,
            title = $2,
            short_description = $3,
            full_description = $4,
            cover_image_url = $5,
            format = $6::event_format_enum,
            venue_name = $7,
            venue_address = $8,
            online_meeting_url = $9,
            start_time = $10,
            end_time = $11,
            capacity = $12,
            requires_approval = $13,
            waitlist_enabled = $14,
            visibility = $15::event_visibility_enum,
            updated_at = NOW()
        WHERE id = $16
        RETURNING community_id
        "#,
    )
    .bind(req.category_id)
    .bind(req.title.trim())
    .bind(&req.short_description)
    .bind(&req.full_description)
    .bind(&req.cover_image_url)
    .bind(&req.format)
    .bind(&req.venue_name)
    .bind(&req.venue_address)
    .bind(&req.online_meeting_url)
    .bind(req.start_time)
    .bind(req.end_time)
    .bind(req.capacity)
    .bind(req.requires_approval)
    .bind(req.waitlist_enabled)
    .bind(&req.visibility)
    .bind(event_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| {
        eprintln!("[ERROR update_event] {:?}", e);
        err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể cập nhật sự kiện")
    })?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện"))?;

    // Đồng bộ Lịch trình (Agenda)
    if let Some(items) = req.agenda_items {
        sqlx::query("DELETE FROM event_agenda_items WHERE event_id = $1")
            .bind(event_id)
            .execute(&mut *tx)
            .await
            .ok();

        for (idx, item) in items.into_iter().enumerate() {
            if item.title.trim().is_empty() {
                continue;
            }
            sqlx::query(
                r#"
                INSERT INTO event_agenda_items (event_id, title, description, start_time, end_time, speaker_name, sort_order)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                "#,
            )
            .bind(event_id)
            .bind(item.title.trim())
            .bind(&item.description)
            .bind(item.start_time)
            .bind(item.end_time)
            .bind(&item.speaker_name)
            .bind(idx as i32)
            .execute(&mut *tx)
            .await
            .map_err(|e| {
                eprintln!("[ERROR insert agenda] {:?}", e);
                err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu lịch trình sự kiện")
            })?;
        }
    }

    // Đồng bộ Diễn giả (Speakers)
    if let Some(speakers) = req.speakers {
        sqlx::query("DELETE FROM event_speakers WHERE event_id = $1")
            .bind(event_id)
            .execute(&mut *tx)
            .await
            .ok();

        for (idx, sp) in speakers.into_iter().enumerate() {
            if sp.name.trim().is_empty() {
                continue;
            }
            sqlx::query(
                r#"
                INSERT INTO event_speakers (event_id, name, role_title, sort_order)
                VALUES ($1, $2, $3, $4)
                "#,
            )
            .bind(event_id)
            .bind(sp.name.trim())
            .bind(&sp.role_title)
            .bind(idx as i32)
            .execute(&mut *tx)
            .await
            .ok();
        }
    }

    // Ghi Audit Log
    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, event_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES ($1, $2, $3, 'event'::audit_category_enum, 'event.updated', 'event', $2, $4, 'success'::audit_result_enum)
        "#,
    )
    .bind(community_id)
    .bind(event_id)
    .bind(auth_user.id)
    .bind(format!("Cập nhật thông tin & lịch trình sự kiện '{}'", req.title.trim()))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit()
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Cập nhật sự kiện thành công", "id": event_id }))))
}

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

fn make_slug(title: &str) -> String {
    let base: String = title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let trimmed = base.trim_matches('-');
    let short_id = &Uuid::new_v4().to_string()[..6];
    format!("{}-{}", if trimmed.is_empty() { "event" } else { trimmed }, short_id)
}

// 1. DANH SÁCH DANH MỤC SỰ KIỆN
pub async fn list_categories(State(state): State<AppState>) -> ApiRes {
    let rows = sqlx::query(
        "SELECT id, name, slug::text AS slug, icon_name FROM event_categories ORDER BY display_order ASC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh mục"))?;

    let items: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.get::<Uuid, _>("id"),
                "name": r.get::<String, _>("name"),
                "slug": r.get::<String, _>("slug"),
                "icon_name": r.get::<Option<String>, _>("icon_name"),
            })
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "categories": items }))))
}

// 2. KHÁM PHÁ & TÌM KIẾM SỰ KIỆN (Module 3)
pub async fn explore_events(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(q): Query<ExploreEventsQuery>,
) -> ApiRes {
    let search_pattern = q.search.as_deref().map(|s| format!("%{}%", s.trim())).unwrap_or_else(|| "%".into());

    let order_clause = match q.sort.as_deref() {
        Some("popular") => "registered_count DESC, e.start_time ASC",
        Some("newest") => "e.published_at DESC NULLS LAST, e.created_at DESC",
        _ => "e.start_time ASC",
    };

    let sql = format!(
        r#"
        SELECT
            e.id, e.community_id, c.name AS community_name,
            e.category_id, cat.name AS category_name,
            e.title, e.short_description, e.cover_image_url,
            e.format::text AS format, e.venue_name,
            e.start_time, e.end_time, e.capacity,
            e.status::text AS status, e.is_featured,
            (
                SELECT COUNT(*) FROM event_registrations r
                WHERE r.event_id = e.id AND r.status = 'confirmed'
            ) AS registered_count,
            EXISTS (
                SELECT 1 FROM saved_events se
                WHERE se.event_id = e.id AND se.user_id = $1
            ) AS is_saved
        FROM events e
        JOIN communities c ON c.id = e.community_id
        LEFT JOIN event_categories cat ON cat.id = e.category_id
        WHERE e.status IN ('published', 'in_progress')
          AND (
              e.visibility = 'public'
              OR EXISTS (
                  SELECT 1 FROM community_memberships cm
                  WHERE cm.community_id = e.community_id AND cm.user_id = $1 AND cm.status = 'active'
              )
          )
          AND (e.title ILIKE $2 OR COALESCE(e.short_description, '') ILIKE $2 OR c.name ILIKE $2)
          AND ($3::uuid IS NULL OR e.category_id = $3)
          AND ($4::text IS NULL OR e.format::text = $4)
        ORDER BY {}
        LIMIT 50
        "#,
        order_clause
    );

    let rows = sqlx::query(&sql)
        .bind(auth_user.id)
        .bind(&search_pattern)
        .bind(q.category_id)
        .bind(q.format.filter(|s| !s.is_empty()))
        .fetch_all(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách sự kiện"))?;

    let events: Vec<EventCardItem> = rows
        .into_iter()
        .map(|r| EventCardItem {
            id: r.get("id"),
            community_id: r.get("community_id"),
            community_name: r.get("community_name"),
            category_id: r.get("category_id"),
            category_name: r.get("category_name"),
            title: r.get("title"),
            short_description: r.get("short_description"),
            cover_image_url: r.get("cover_image_url"),
            format: r.get("format"),
            venue_name: r.get("venue_name"),
            start_time: r.get("start_time"),
            end_time: r.get("end_time"),
            capacity: r.get("capacity"),
            registered_count: r.get("registered_count"),
            status: r.get("status"),
            is_featured: r.get("is_featured"),
            is_saved: r.get("is_saved"),
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "events": events }))))
}

// 3. CHI TIẾT SỰ KIỆN (Module 4.1: gồm Agenda, Speakers, Sức chứa, Trạng thái đăng ký của user)
pub async fn get_event_detail(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
) -> ApiRes {
    let row = sqlx::query(
        r#"
        SELECT
            e.id, e.community_id, c.name AS community_name,
            e.category_id, cat.name AS category_name,
            e.organizer_id, u.full_name AS organizer_name,
            e.title, e.short_description, e.full_description, e.cover_image_url,
            e.format::text AS format, e.venue_name, e.venue_address,
            e.online_meeting_url, e.online_meeting_info,
            e.start_time, e.end_time, e.timezone, e.capacity,
            e.registration_open_at, e.registration_close_at,
            e.requires_approval, e.waitlist_enabled,
            e.participation_requirements, e.cancellation_policy,
            e.visibility::text AS visibility, e.status::text AS status,
            (
                SELECT COUNT(*) FROM event_registrations r
                WHERE r.event_id = e.id AND r.status = 'confirmed'
            ) AS registered_count,
            EXISTS (
                SELECT 1 FROM saved_events se
                WHERE se.event_id = e.id AND se.user_id = $2
            ) AS is_saved,
            (
                SELECT r.status::text FROM event_registrations r
                WHERE r.event_id = e.id AND r.user_id = $2 AND r.status != 'cancelled'
                ORDER BY r.created_at DESC LIMIT 1
            ) AS my_registration_status
        FROM events e
        JOIN communities c ON c.id = e.community_id
        JOIN users u ON u.id = e.organizer_id
        LEFT JOIN event_categories cat ON cat.id = e.category_id
        WHERE e.id = $1
        "#,
    )
    .bind(event_id)
    .bind(auth_user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi truy vấn sự kiện"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện"))?;

    let agenda_rows = sqlx::query(
        "SELECT id, title, description, start_time, end_time, location_or_room FROM event_agenda_items WHERE event_id = $1 ORDER BY display_order, start_time",
    )
    .bind(event_id)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    let speaker_rows = sqlx::query(
        "SELECT id, name, role_title, bio, avatar_url FROM event_speakers WHERE event_id = $1 ORDER BY display_order",
    )
    .bind(event_id)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    let capacity: Option<i32> = row.get("capacity");
    let registered_count: i64 = row.get("registered_count");
    let remaining_seats = capacity.map(|cap| (cap as i64 - registered_count).max(0));

    let agenda: Vec<Value> = agenda_rows
        .into_iter()
        .map(|a| {
            json!({
                "id": a.get::<Uuid, _>("id"),
                "title": a.get::<String, _>("title"),
                "description": a.get::<Option<String>, _>("description"),
                "start_time": a.get::<chrono::DateTime<chrono::Utc>, _>("start_time"),
                "end_time": a.get::<chrono::DateTime<chrono::Utc>, _>("end_time"),
                "location_or_room": a.get::<Option<String>, _>("location_or_room"),
            })
        })
        .collect();

    let speakers: Vec<Value> = speaker_rows
        .into_iter()
        .map(|s| {
            json!({
                "id": s.get::<Uuid, _>("id"),
                "name": s.get::<String, _>("name"),
                "role_title": s.get::<Option<String>, _>("role_title"),
                "bio": s.get::<Option<String>, _>("bio"),
                "avatar_url": s.get::<Option<String>, _>("avatar_url"),
            })
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "event": {
                "id": row.get::<Uuid, _>("id"),
                "community_id": row.get::<Uuid, _>("community_id"),
                "community_name": row.get::<String, _>("community_name"),
                "category_name": row.get::<Option<String>, _>("category_name"),
                "organizer_name": row.get::<String, _>("organizer_name"),
                "title": row.get::<String, _>("title"),
                "short_description": row.get::<Option<String>, _>("short_description"),
                "full_description": row.get::<Option<String>, _>("full_description"),
                "cover_image_url": row.get::<Option<String>, _>("cover_image_url"),
                "format": row.get::<String, _>("format"),
                "venue_name": row.get::<Option<String>, _>("venue_name"),
                "venue_address": row.get::<Option<String>, _>("venue_address"),
                "online_meeting_url": row.get::<Option<String>, _>("online_meeting_url"),
                "start_time": row.get::<chrono::DateTime<chrono::Utc>, _>("start_time"),
                "end_time": row.get::<chrono::DateTime<chrono::Utc>, _>("end_time"),
                "timezone": row.get::<String, _>("timezone"),
                "capacity": capacity,
                "registered_count": registered_count,
                "remaining_seats": remaining_seats,
                "requires_approval": row.get::<bool, _>("requires_approval"),
                "waitlist_enabled": row.get::<bool, _>("waitlist_enabled"),
                "cancellation_policy": row.get::<Option<String>, _>("cancellation_policy"),
                "visibility": row.get::<String, _>("visibility"),
                "status": row.get::<String, _>("status"),
                "is_saved": row.get::<bool, _>("is_saved"),
                "my_registration_status": row.get::<Option<String>, _>("my_registration_status"),
            },
            "agenda": agenda,
            "speakers": speakers
        })),
    ))
}

// 4. LƯU / BỎ LƯU SỰ KIỆN (BOOKMARK)
pub async fn toggle_save_event(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
) -> ApiRes {
    let deleted = sqlx::query("DELETE FROM saved_events WHERE user_id = $1 AND event_id = $2")
        .bind(auth_user.id)
        .bind(event_id)
        .execute(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    if deleted.rows_affected() > 0 {
        return Ok((StatusCode::OK, Json(json!({ "is_saved": false, "message": "Đã bỏ lưu sự kiện" }))));
    }

    sqlx::query("INSERT INTO saved_events (user_id, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING")
        .bind(auth_user.id)
        .bind(event_id)
        .execute(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể lưu sự kiện"))?;

    Ok((StatusCode::OK, Json(json!({ "is_saved": true, "message": "Đã lưu sự kiện" }))))
}

// 5. TẠO SỰ KIỆN MỚI (Module 6 — kiểm tra RBAC event.create)
pub async fn create_event(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
    Json(req): Json<CreateEventReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "event.create", Some(community_id), None)
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền tạo sự kiện trong cộng đồng này"));
    }

    if req.title.trim().len() < 3 {
        return Err(err(StatusCode::BAD_REQUEST, "validation_error", "Tên sự kiện phải có ít nhất 3 ký tự"));
    }
    if req.end_time <= req.start_time {
        return Err(err(StatusCode::BAD_REQUEST, "invalid_dates", "Thời gian kết thúc phải sau thời gian bắt đầu"));
    }

    let publish_now = req.publish_now.unwrap_or(false);
    let status = if publish_now { "published" } else { "draft" };
    let slug = make_slug(&req.title);

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    let event_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO events (
            community_id, category_id, organizer_id, title, slug,
            short_description, full_description, cover_image_url,
            format, venue_name, venue_address, online_meeting_url,
            start_time, end_time, timezone, capacity,
            requires_approval, waitlist_enabled, cancellation_policy,
            visibility, status, published_at
        )
        VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8,
            $9::event_format_enum, $10, $11, $12,
            $13, $14, $15, $16,
            $17, $18, $19,
            $20::event_visibility_enum, $21::event_status_enum,
            CASE WHEN $21 = 'published' THEN NOW() ELSE NULL END
        )
        RETURNING id
        "#,
    )
    .bind(community_id)
    .bind(req.category_id)
    .bind(auth_user.id)
    .bind(req.title.trim())
    .bind(&slug)
    .bind(req.short_description)
    .bind(req.full_description)
    .bind(req.cover_image_url)
    .bind(&req.format)
    .bind(req.venue_name)
    .bind(req.venue_address)
    .bind(req.online_meeting_url)
    .bind(req.start_time)
    .bind(req.end_time)
    .bind(req.timezone.unwrap_or_else(|| "Asia/Ho_Chi_Minh".into()))
    .bind(req.capacity)
    .bind(req.requires_approval.unwrap_or(false))
    .bind(req.waitlist_enabled.unwrap_or(false))
    .bind(req.cancellation_policy)
    .bind(&req.visibility)
    .bind(status)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể tạo sự kiện"))?;

    // Lưu Agenda items nếu có
    if let Some(agenda_list) = req.agenda {
        for (idx, item) in agenda_list.into_iter().enumerate() {
            sqlx::query(
                r#"
                INSERT INTO event_agenda_items (event_id, title, description, start_time, end_time, location_or_room, display_order)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                "#,
            )
            .bind(event_id)
            .bind(item.title)
            .bind(item.description)
            .bind(item.start_time)
            .bind(item.end_time)
            .bind(item.location_or_room)
            .bind(idx as i16)
            .execute(&mut *tx)
            .await
            .ok();
        }
    }

    // Lưu Speakers nếu có
    if let Some(speaker_list) = req.speakers {
        for (idx, sp) in speaker_list.into_iter().enumerate() {
            sqlx::query(
                r#"
                INSERT INTO event_speakers (event_id, name, role_title, bio, avatar_url, display_order)
                VALUES ($1, $2, $3, $4, $5, $6)
                "#,
            )
            .bind(event_id)
            .bind(sp.name)
            .bind(sp.role_title)
            .bind(sp.bio)
            .bind(sp.avatar_url)
            .bind(idx as i16)
            .execute(&mut *tx)
            .await
            .ok();
        }
    }

    // Ghi Audit Log
    sqlx::query(
        r#"
        INSERT INTO audit_logs (
            community_id, event_id, actor_user_id, action_category, action_type,
            target_resource_type, target_resource_id, description, result_status
        )
        VALUES ($1, $2, $3, 'event'::audit_category_enum, $4, 'event', $2, $5, 'success'::audit_result_enum)
        "#,
    )
    .bind(community_id)
    .bind(event_id)
    .bind(auth_user.id)
    .bind(if publish_now { "event.published" } else { "event.draft_created" })
    .bind(format!("{} sự kiện '{}'", if publish_now { "Xuất bản" } else { "Tạo bản nháp" }, req.title.trim()))
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": event_id,
            "status": status,
            "message": if publish_now { "Xuất bản sự kiện thành công" } else { "Đã lưu bản nháp sự kiện" }
        })),
    ))
}

// 6. CẬP NHẬT TRẠNG THÁI VÒNG ĐỜI SỰ KIỆN (Publish / Postpone / Cancel)
pub async fn update_event_status(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<UpdateEventStatusReq>,
) -> ApiRes {
    let required_perm = if req.status == "published" { "event.publish" } else { "event.postpone_cancel" };
    let allowed = check_permission(&state.db, &auth_user, required_perm, None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền thay đổi trạng thái sự kiện này"));
    }

    sqlx::query(
        r#"
        UPDATE events
        SET status = $1::event_status_enum,
            published_at = CASE WHEN $1 = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END,
            cancelled_at = CASE WHEN $1 = 'cancelled' THEN NOW() ELSE cancelled_at END,
            cancellation_reason = COALESCE($2, cancellation_reason)
        WHERE id = $3
        "#,
    )
    .bind(&req.status)
    .bind(&req.reason)
    .bind(event_id)
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể cập nhật trạng thái sự kiện"))?;

    Ok((StatusCode::OK, Json(json!({ "message": "Đã cập nhật trạng thái sự kiện" }))))
}