use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::{check_permission, AuthUser},
    models::registration::*,
    utils::security::sha256_hex,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

/// Tạo mã QR an toàn (không chứa PII) có thể tái tạo cho chủ vé và xác thực qua qr_token_hash
fn build_qr_payload(ticket_reference: &str, secret: &str) -> String {
    let sig = &sha256_hex(&format!("{}:{}", ticket_reference, secret))[..16];
    format!("{}.{}", ticket_reference, sig)
}

// 1. ĐĂNG KÝ THAM GIA SỰ KIỆN (Module 4: tự xử lý Confirmed / Pending / Waitlist + cấp Vé QR)
pub async fn register_event(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<RegisterEventReq>,
) -> ApiRes {
    if !req.agreed_to_terms {
        return Err(err(StatusCode::BAD_REQUEST, "terms_required", "Bạn cần đồng ý với điều khoản tham gia"));
    }

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    // Khóa dòng sự kiện để kiểm tra sức chứa chính xác khi có nhiều người đăng ký cùng lúc
    let ev = sqlx::query(
        r#"
        SELECT id, community_id, title, status::text AS status, capacity,
               requires_approval, waitlist_enabled, registration_close_at
        FROM events
        WHERE id = $1
        FOR UPDATE
        "#,
    )
    .bind(event_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện"))?;

    let ev_status: String = ev.get("status");
    if ev_status != "published" && ev_status != "in_progress" {
        return Err(err(StatusCode::BAD_REQUEST, "registration_closed", "Sự kiện hiện không mở đăng ký"));
    }

    let close_at: Option<chrono::DateTime<chrono::Utc>> = ev.get("registration_close_at");
    if close_at.map(|t| t < chrono::Utc::now()).unwrap_or(false) {
        return Err(err(StatusCode::BAD_REQUEST, "deadline_passed", "Đã quá hạn đăng ký sự kiện"));
    }

    let confirmed_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM event_registrations WHERE event_id = $1 AND status = 'confirmed'",
    )
    .bind(event_id)
    .fetch_one(&mut *tx)
    .await
    .unwrap_or(0);

    let capacity: Option<i32> = ev.get("capacity");
    let requires_approval: bool = ev.get("requires_approval");
    let waitlist_enabled: bool = ev.get("waitlist_enabled");
    let is_full = capacity.map(|cap| confirmed_count >= cap as i64).unwrap_or(false);

    let (reg_status, waitlist_pos): (&str, Option<i32>) = if is_full {
        if !waitlist_enabled {
            return Err(err(StatusCode::CONFLICT, "event_full", "Sự kiện đã hết chỗ"));
        }
        let max_pos: i32 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(waitlist_position), 0) FROM event_registrations WHERE event_id = $1 AND status = 'waitlisted'",
        )
        .bind(event_id)
        .fetch_one(&mut *tx)
        .await
        .unwrap_or(0);
        ("waitlisted", Some(max_pos + 1))
    } else if requires_approval {
        ("pending_approval", None)
    } else {
        ("confirmed", None)
    };

    // Lấy thông tin mặc định từ bảng users nếu người dùng không điền
    let user_row = sqlx::query("SELECT full_name, email::text AS email, phone_number FROM users WHERE id = $1")
        .bind(auth_user.id)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lấy thông tin user"))?;

    let full_name = req.attendee_full_name.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| user_row.get("full_name"));
    let email = req.attendee_email.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| user_row.get("email"));
    let phone: Option<String> = req.attendee_phone.or_else(|| user_row.get("phone_number"));

    let short_code = &Uuid::new_v4().to_string().replace('-', "")[..6].to_uppercase();
    let reg_ref = format!("REG-{}", short_code);

    let reg_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO event_registrations (
            registration_reference, event_id, user_id,
            attendee_full_name, attendee_email, attendee_phone,
            status, waitlist_position, agreed_to_terms
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::registration_status_enum, $8, TRUE)
        RETURNING id
        "#,
    )
    .bind(&reg_ref)
    .bind(event_id)
    .bind(auth_user.id)
    .bind(&full_name)
    .bind(&email)
    .bind(&phone)
    .bind(reg_status)
    .bind(waitlist_pos)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| {
        if e.to_string().contains("uq_active_event_registration") {
            err(StatusCode::CONFLICT, "duplicate_registration", "Bạn đã đăng ký sự kiện này rồi")
        } else {
            err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể đăng ký sự kiện")
        }
    })?;

    // Nếu được xác nhận ngay -> phát hành Vé điện tử QR
    let mut ticket_ref_out: Option<String> = None;
    if reg_status == "confirmed" {
        let ticket_ref = format!("EVT-{}", short_code);
        let qr_payload = build_qr_payload(&ticket_ref, &state.jwt_secret);
        let qr_hash = sha256_hex(&qr_payload);

        sqlx::query(
            r#"
            INSERT INTO tickets (ticket_reference, registration_id, event_id, user_id, qr_token_hash, status)
            VALUES ($1, $2, $3, $4, $5, 'valid'::ticket_status_enum)
            "#,
        )
        .bind(&ticket_ref)
        .bind(reg_id)
        .bind(event_id)
        .bind(auth_user.id)
        .bind(&qr_hash)
        .execute(&mut *tx)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "ticket_error", "Lỗi phát hành vé điện tử"))?;

        ticket_ref_out = Some(ticket_ref);
    }

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu giao dịch"))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "registration_id": reg_id,
            "registration_reference": reg_ref,
            "status": reg_status,
            "waitlist_position": waitlist_pos,
            "ticket_reference": ticket_ref_out,
            "message": match reg_status {
                "confirmed" => "Đăng ký thành công! Vé điện tử QR đã sẵn sàng.",
                "pending_approval" => "Đã gửi đăng ký. Vui lòng chờ ban tổ chức phê duyệt.",
                _ => "Bạn đã được thêm vào danh sách chờ (Waitlist)."
            }
        })),
    ))
}

// 2. HỦY ĐĂNG KÝ SỰ KIỆN (Vô hiệu hóa vé tương ứng)
pub async fn cancel_registration(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(registration_id): Path<Uuid>,
    Json(req): Json<CancelRegistrationReq>,
) -> ApiRes {
    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    let updated = sqlx::query(
        r#"
        UPDATE event_registrations
        SET status = 'cancelled'::registration_status_enum,
            cancelled_at = NOW(),
            cancellation_reason = $1
        WHERE id = $2 AND user_id = $3 AND status != 'cancelled'
        "#,
    )
    .bind(&req.reason)
    .bind(registration_id)
    .bind(auth_user.id)
    .execute(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi hủy đăng ký"))?;

    if updated.rows_affected() == 0 {
        return Err(err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy lượt đăng ký hợp lệ để hủy"));
    }

    sqlx::query(
        "UPDATE tickets SET status = 'cancelled'::ticket_status_enum, invalidated_at = NOW() WHERE registration_id = $1",
    )
    .bind(registration_id)
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.ok();
    Ok((StatusCode::OK, Json(json!({ "message": "Đã hủy đăng ký và vô hiệu hóa vé" }))))
}

// 3. DANH SÁCH SỰ KIỆN & VÉ ĐIỆN TỬ CỦA TÔI (Module 5)
pub async fn my_events(State(state): State<AppState>, auth_user: AuthUser) -> ApiRes {
    let rows = sqlx::query(
        r#"
        SELECT
            r.id AS registration_id, r.registration_reference, r.status::text AS registration_status,
            r.waitlist_position,
            e.id AS event_id, e.title AS event_title, e.start_time, e.end_time,
            e.venue_name, e.format::text AS format,
            t.id AS ticket_id, t.ticket_reference, t.status::text AS ticket_status, t.checked_in_at
        FROM event_registrations r
        JOIN events e ON e.id = r.event_id
        LEFT JOIN tickets t ON t.registration_id = r.id
        WHERE r.user_id = $1
        ORDER BY e.start_time DESC
        "#,
    )
    .bind(auth_user.id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi tải danh sách sự kiện của tôi"))?;

    let items: Vec<MyEventItem> = rows
        .into_iter()
        .map(|row| {
            let ticket_ref: Option<String> = row.get("ticket_reference");
            let qr_payload = ticket_ref.as_deref().map(|tr| build_qr_payload(tr, &state.jwt_secret));
            MyEventItem {
                registration_id: row.get("registration_id"),
                registration_reference: row.get("registration_reference"),
                registration_status: row.get("registration_status"),
                waitlist_position: row.get("waitlist_position"),
                event_id: row.get("event_id"),
                event_title: row.get("event_title"),
                start_time: row.get("start_time"),
                end_time: row.get("end_time"),
                venue_name: row.get("venue_name"),
                format: row.get("format"),
                ticket_id: row.get("ticket_id"),
                ticket_reference: ticket_ref,
                ticket_status: row.get("ticket_status"),
                qr_payload,
                checked_in_at: row.get("checked_in_at"),
            }
        })
        .collect();

    Ok((StatusCode::OK, Json(json!({ "items": items }))))
}

// 4. THỐNG KÊ CHECK-IN CỦA SỰ KIỆN (Module 8.1)
pub async fn checkin_stats(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "checkin.scan", None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền check-in cho sự kiện này"));
    }

    let row = sqlx::query(
        r#"
        SELECT
            e.title,
            COUNT(r.id) FILTER (WHERE r.status = 'confirmed') AS total_registered,
            COUNT(t.id) FILTER (WHERE t.status = 'checked_in') AS checked_in_count
        FROM events e
        LEFT JOIN event_registrations r ON r.event_id = e.id
        LEFT JOIN tickets t ON t.registration_id = r.id
        WHERE e.id = $1
        GROUP BY e.id
        "#,
    )
    .bind(event_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy sự kiện"))?;

    let total: i64 = row.get("total_registered");
    let checked_in: i64 = row.get("checked_in_count");
    let remaining = (total - checked_in).max(0);
    let pct = if total > 0 { ((checked_in as f64 / total as f64) * 100.0).round() } else { 0.0 };

    Ok((
        StatusCode::OK,
        Json(json!({
            "event_title": row.get::<String, _>("title"),
            "total_registered": total,
            "checked_in_count": checked_in,
            "not_checked_in_count": remaining,
            "attendance_percentage": pct
        })),
    ))
}

// 5. QUÉT QR / CHECK-IN THỦ CÔNG & KIỂM ĐỊNH VÉ (Module 8.2 - 8.5)
pub async fn scan_checkin(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(event_id): Path<Uuid>,
    Json(req): Json<CheckinScanReq>,
) -> ApiRes {
    let allowed = check_permission(&state.db, &auth_user, "checkin.confirm", None, Some(event_id))
        .await
        .unwrap_or(false);
    if !allowed {
        return Err(err(StatusCode::FORBIDDEN, "access_denied", "Bạn không có quyền xác nhận check-in"));
    }

    let method = req.method.as_deref().unwrap_or(if req.qr_payload.is_some() { "qr_scan" } else { "manual_lookup" });

    // Tìm vé theo qr_token_hash hoặc ticket_reference
    let ticket_opt = if let Some(ref qr) = req.qr_payload {
        let hash = sha256_hex(qr.trim());
        sqlx::query(
            r#"
            SELECT t.id, t.ticket_reference, t.event_id, t.user_id, t.status::text AS status,
                   t.checked_in_at, u.full_name AS attendee_name, e.title AS event_title
            FROM tickets t
            JOIN users u ON u.id = t.user_id
            JOIN events e ON e.id = t.event_id
            WHERE t.qr_token_hash = $1
            "#,
        )
        .bind(&hash)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    } else if let Some(ref tref) = req.ticket_reference {
        sqlx::query(
            r#"
            SELECT t.id, t.ticket_reference, t.event_id, t.user_id, t.status::text AS status,
                   t.checked_in_at, u.full_name AS attendee_name, e.title AS event_title
            FROM tickets t
            JOIN users u ON u.id = t.user_id
            JOIN events e ON e.id = t.event_id
            WHERE UPPER(t.ticket_reference) = UPPER($1)
            "#,
        )
        .bind(tref.trim())
        .fetch_optional(&state.db)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    } else {
        return Err(err(StatusCode::BAD_REQUEST, "missing_input", "Vui lòng quét mã QR hoặc nhập mã vé"));
    };

    let Some(t) = ticket_opt else {
        sqlx::query(
            r#"
            INSERT INTO checkin_records (event_id, scanned_by_user_id, method, validation_result, notes)
            VALUES ($1, $2, $3::checkin_method_enum, 'invalid_ticket'::checkin_validation_result_enum, 'Không tìm thấy vé')
            "#,
        )
        .bind(event_id)
        .bind(auth_user.id)
        .bind(method)
        .execute(&state.db)
        .await
        .ok();

        return Ok((
            StatusCode::OK,
            Json(json!({ "result": "invalid_ticket", "message": "Vé không tồn tại hoặc mã QR không hợp lệ." })),
        ));
    };

    let ticket_id: Uuid = t.get("id");
    let ticket_event_id: Uuid = t.get("event_id");
    let attendee_id: Uuid = t.get("user_id");
    let attendee_name: String = t.get("attendee_name");
    let ticket_ref: String = t.get("ticket_reference");
    let ticket_event_title: String = t.get("event_title");
    let status: String = t.get("status");
    let checked_in_at: Option<chrono::DateTime<chrono::Utc>> = t.get("checked_in_at");

    let (result_code, message) = if ticket_event_id != event_id {
        ("wrong_event", format!("Vé này thuộc sự kiện khác: {}", ticket_event_title))
    } else if status == "checked_in" {
        ("already_checked_in", "Vé này đã được check-in trước đó.".to_string())
    } else if status == "cancelled" {
        ("cancelled_ticket", "Vé này đã bị hủy.".to_string())
    } else if status == "expired" {
        ("expired_ticket", "Vé này đã hết hạn.".to_string())
    } else if status != "valid" {
        ("invalid_ticket", "Vé không hợp lệ.".to_string())
    } else {
        ("success", "Check-in thành công!".to_string())
    };

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;

    if result_code == "success" {
        sqlx::query("UPDATE tickets SET status = 'checked_in'::ticket_status_enum, checked_in_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&mut *tx)
            .await
            .ok();
    }

    sqlx::query(
        r#"
        INSERT INTO checkin_records (ticket_id, event_id, attendee_user_id, scanned_by_user_id, method, validation_result)
        VALUES ($1, $2, $3, $4, $5::checkin_method_enum, $6::checkin_validation_result_enum)
        "#,
    )
    .bind(ticket_id)
    .bind(event_id)
    .bind(attendee_id)
    .bind(auth_user.id)
    .bind(method)
    .bind(result_code)
    .execute(&mut *tx)
    .await
    .ok();

    tx.commit().await.ok();

    Ok((
        StatusCode::OK,
        Json(json!({
            "result": result_code,
            "message": message,
            "ticket_reference": ticket_ref,
            "attendee_name": attendee_name,
            "event_title": ticket_event_title,
            "checked_in_at": checked_in_at.unwrap_or_else(chrono::Utc::now)
        })),
    ))
}