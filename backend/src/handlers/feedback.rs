use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::AuthUser,
    models::feedback::{FeedbackItem, SubmitFeedbackReq},
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. LẤY DANH SÁCH ĐÁNH GIÁ & ĐIỂM TRUNG BÌNH CỦA SỰ KIỆN
pub async fn list_event_feedbacks(
    State(state): State<AppState>,
    Path(event_id): Path<Uuid>,
) -> ApiRes {
    let stats_row = sqlx::query(
        r#"
        SELECT
            COUNT(*)::bigint AS total_feedbacks,
            COALESCE(ROUND(AVG(rating)::numeric, 2)::float8, 0.0) AS average_rating
        FROM event_feedbacks
        WHERE event_id = $1
        "#,
    )
    .bind(event_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải thống kê đánh giá"))?;

    let rows = sqlx::query(
        r#"
        SELECT f.id, f.user_id, u.full_name AS user_name, u.avatar_url AS user_avatar,
               f.rating, f.comment, f.created_at, f.updated_at
        FROM event_feedbacks f
        JOIN users u ON u.id = f.user_id
        WHERE f.event_id = $1
        ORDER BY f.updated_at DESC
        LIMIT 100
        "#,
    )
    .bind(event_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách đánh giá"))?;

    let feedbacks: Vec<FeedbackItem> = rows
        .into_iter()
        .map(|r| FeedbackItem {
            id: r.get("id"),
            user_id: r.get("user_id"),
            user_name: r.get("user_name"),
            user_avatar: r.get("user_avatar"),
            rating: r.get("rating"),
            comment: r.get("comment"),
            created_at: r.get("created_at"),
            updated_at: r.get("updated_at"),
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "total_feedbacks": stats_row.get::<i64, _>("total_feedbacks"),
            "average_rating": stats_row.get::<f64, _>("average_rating"),
            "feedbacks": feedbacks
        })),
    ))
}

// 2. GỬI / CẬP NHẬT ĐÁNH GIÁ (CHỈ DÀNH CHO NGƯỜI ĐÃ CHECK-IN SAU KHI SỰ KIỆN KẾT THÚC)
pub async fn submit_event_feedback(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<SubmitFeedbackReq>,
) -> ApiRes {
    if !(1..=5).contains(&req.rating) {
        return Err(err(
            StatusCode::BAD_REQUEST,
            "invalid_rating",
            "Điểm đánh giá phải từ 1 đến 5 sao",
        ));
    }

    // Kiểm tra sự kiện tồn tại và đã kết thúc chưa
    let event_ended: Option<bool> = sqlx::query_scalar(
        "SELECT (end_time <= NOW()) FROM events WHERE id = $1",
    )
    .bind(event_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kiểm tra sự kiện"))?;

    match event_ended {
        None => return Err(err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện")),
        Some(false) => {
            return Err(err(
                StatusCode::BAD_REQUEST,
                "event_not_ended",
                "Chỉ có thể gửi đánh giá sau khi sự kiện đã kết thúc",
            ));
        }
        Some(true) => {}
    }

    // Kiểm tra người dùng đã check-in sự kiện này chưa
    let has_checked_in: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS (
            SELECT 1
            FROM event_registrations r
            JOIN tickets t ON t.registration_id = r.id
            WHERE r.event_id = $1
              AND r.user_id = $2
              AND t.status = 'checked_in'::ticket_status_enum
        )
        "#,
    )
    .bind(event_id)
    .bind(auth_user.id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kiểm tra trạng thái check-in"))?;

    if !has_checked_in {
        return Err(err(
            StatusCode::FORBIDDEN,
            "not_checked_in",
            "Chỉ người tham dự đã check-in tại sự kiện mới có thể gửi đánh giá",
        ));
    }

    let clean_comment = req
        .comment
        .as_deref()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let feedback_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO event_feedbacks (event_id, user_id, rating, comment)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (event_id, user_id)
        DO UPDATE SET
            rating = EXCLUDED.rating,
            comment = EXCLUDED.comment,
            updated_at = NOW()
        RETURNING id
        "#,
    )
    .bind(event_id)
    .bind(auth_user.id)
    .bind(req.rating)
    .bind(&clean_comment)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể lưu đánh giá"))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": feedback_id,
            "message": "Cảm ơn bạn đã gửi đánh giá cho sự kiện!"
        })),
    ))
}