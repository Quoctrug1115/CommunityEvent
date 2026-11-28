use axum::{extract::State, http::StatusCode, Json};
use chrono::{Duration, Utc};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    middleware::rbac::AuthUser,
    models::auth::*,
    utils::security::*,
    AppState,
};

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

// 1. ĐĂNG KÝ (Tạo user + user_settings + notification_preferences + token xác thực email)
pub async fn register(State(state): State<AppState>, Json(req): Json<RegisterReq>) -> ApiRes {
    if !req.agree_terms {
        return Err(err(StatusCode::BAD_REQUEST, "terms_required", "Bạn phải đồng ý với Điều khoản sử dụng"));
    }
    if req.full_name.trim().len() < 2 || req.password.len() < 8 || !req.email.contains('@') {
        return Err(err(StatusCode::BAD_REQUEST, "validation_error", "Họ tên, email hoặc mật khẩu (tối thiểu 8 ký tự) không hợp lệ"));
    }

    let password_hash = hash_password(&req.password)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "hash_error", "Không thể xử lý mật khẩu"))?;

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi kết nối DB"))?;

    let user_id: Uuid = sqlx::query_scalar(
        // Đổi từ 'pending_verification' thành 'active'
            // INSERT INTO users (email, password_hash, full_name, status, email_verified_at)
            // VALUES ($1, $2, $3, 'active'::user_status_enum, NOW())
        r#"
        INSERT INTO users (email, password_hash, full_name, status)
        VALUES ($1, $2, $3, 'pending_verification'::user_status_enum)
        RETURNING id
        "#,
    )
    .bind(req.email.trim())
    .bind(&password_hash)
    .bind(req.full_name.trim())
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| {
        if e.to_string().contains("unique") {
            err(StatusCode::CONFLICT, "email_exists", "Email này đã được đăng ký")
        } else {
            err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Không thể tạo tài khoản")
        }
    })?;

    // Tạo mặc định user_settings và notification_preferences
    sqlx::query("INSERT INTO user_settings (user_id) VALUES ($1)").bind(user_id).execute(&mut *tx).await.ok();
    sqlx::query("INSERT INTO notification_preferences (user_id) VALUES ($1)").bind(user_id).execute(&mut *tx).await.ok();

    // Tạo token xác thực email (hết hạn sau 24h)
    let raw_token = generate_opaque_token();
    let token_hash = sha256_hex(&raw_token);
    sqlx::query(
        r#"
        INSERT INTO auth_tokens (user_id, token_hash, token_type, expires_at)
        VALUES ($1, $2, 'email_verification'::auth_token_type_enum, $3)
        "#,
    )
    .bind(user_id)
    .bind(&token_hash)
    .bind(Utc::now() + Duration::hours(24))
    .execute(&mut *tx)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "token_error", "Lỗi tạo mã xác thực"))?;

    tx.commit().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi lưu dữ liệu"))?;

    // let verify_url = format!("{}/verify-email?token={}", state.app_url, raw_token);
    // let mailer = state.mailer.clone();
    let to_email = req.email.trim().to_string();
    // let full_name = req.full_name.trim().to_string();

    if let Some(mailer) = state.mailer.clone() {
        println!("[SMTP] Bắt đầu gửi mail xác thực tới {}...", to_email);
        tokio::spawn(async move {
            match mailer.send_verification_email(&to_email, &raw_token).await {
                Ok(_) => println!("[SMTP OK] Đã gửi mail xác thực tới {}", to_email),
                Err(e) => eprintln!("[SMTP ERROR - VERIFY] Không thể gửi mail tới {}: {}", to_email, e),
            }
        });
    } else {
        eprintln!("[SMTP SKIPPED] state.mailer đang là None, không gửi mail tới {}", to_email);
    }

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.",
            "user_id": user_id
        })),
    ))
}

// 2. XÁC THỰC EMAIL
pub async fn verify_email(State(state): State<AppState>, Json(req): Json<VerifyEmailReq>) -> ApiRes {
    let token_hash = sha256_hex(&req.token);

    let row = sqlx::query(
        r#"
        SELECT id, user_id, expires_at, used_at
        FROM auth_tokens
        WHERE token_hash = $1 AND token_type = 'email_verification'::auth_token_type_enum
        "#,
    )
    .bind(&token_hash)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::BAD_REQUEST, "invalid_token", "Liên kết xác thực không hợp lệ"))?;

    let used_at: Option<chrono::DateTime<Utc>> = row.get("used_at");
    let expires_at: chrono::DateTime<Utc> = row.get("expires_at");
    if used_at.is_some() || expires_at < Utc::now() {
        return Err(err(StatusCode::BAD_REQUEST, "expired_token", "Liên kết xác thực đã hết hạn hoặc đã sử dụng"));
    }

    let token_id: Uuid = row.get("id");
    let user_id: Uuid = row.get("user_id");

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;
    sqlx::query("UPDATE auth_tokens SET used_at = NOW() WHERE id = $1").bind(token_id).execute(&mut *tx).await.ok();
    sqlx::query("UPDATE users SET status = 'active'::user_status_enum, email_verified_at = NOW() WHERE id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await
        .ok();
    tx.commit().await.ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Xác thực email thành công. Bạn có thể đăng nhập." }))))
}

// 3. ĐĂNG NHẬP
pub async fn login(State(state): State<AppState>, Json(req): Json<LoginReq>) -> ApiRes {
    let row = sqlx::query(
        r#"
        SELECT id, email::text AS email, password_hash, full_name, avatar_url, status::text AS status, is_super_admin
        FROM users
        WHERE (email = $1 OR username = $1) AND deleted_at IS NULL
        "#,
    )
    .bind(req.identifier.trim())
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi truy vấn"))?
    .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "invalid_credentials", "Email hoặc mật khẩu không đúng"))?;

    let password_hash: String = row.get("password_hash");
    if !verify_password(&req.password, &password_hash) {
        return Err(err(StatusCode::UNAUTHORIZED, "invalid_credentials", "Email hoặc mật khẩu không đúng"));
    }

    let status: String = row.get("status");
    match status.as_str() {
        "pending_verification" => return Err(err(StatusCode::FORBIDDEN, "email_not_verified", "Vui lòng xác thực email trước khi đăng nhập")),
        "suspended" => return Err(err(StatusCode::FORBIDDEN, "account_suspended", "Tài khoản đang bị tạm khóa")),
        "disabled" => return Err(err(StatusCode::FORBIDDEN, "account_disabled", "Tài khoản đã bị vô hiệu hóa")),
        "active" => {}
        _ => return Err(err(StatusCode::FORBIDDEN, "account_restricted", "Tài khoản không khả dụng")),
    }

    let user_id: Uuid = row.get("id");
    let email: String = row.get("email");
    let is_super_admin: bool = row.get("is_super_admin");

    let access_token = create_access_token(user_id, &email, is_super_admin, &state.jwt_secret, state.access_token_minutes)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "jwt_error", "Lỗi tạo token"))?;

    let raw_refresh = generate_opaque_token();
    let refresh_hash = sha256_hex(&raw_refresh);
    let remember = req.remember_me.unwrap_or(false);
    let refresh_days = if remember { state.refresh_token_days } else { 1 };

    sqlx::query(
        r#"
        INSERT INTO user_sessions (user_id, refresh_token_hash, device_name, platform, remember_me, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        "#,
    )
    .bind(user_id)
    .bind(&refresh_hash)
    .bind(req.device_name)
    .bind(req.platform.unwrap_or_else(|| "web".into()))
    .bind(remember)
    .bind(Utc::now() + Duration::days(refresh_days))
    .execute(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "session_error", "Không thể tạo phiên đăng nhập"))?;

    sqlx::query("UPDATE users SET last_active_at = NOW() WHERE id = $1").bind(user_id).execute(&state.db).await.ok();

    let resp = AuthResponse {
        access_token,
        refresh_token: raw_refresh,
        token_type: "Bearer",
        user: UserPublic {
            id: user_id,
            email,
            full_name: row.get("full_name"),
            avatar_url: row.get("avatar_url"),
            status,
            is_super_admin,
        },
    };
    Ok((StatusCode::OK, Json(json!(resp))))
}

// 4. LÀM MỚI ACCESS TOKEN (REFRESH TOKEN)
pub async fn refresh_token(State(state): State<AppState>, Json(req): Json<RefreshReq>) -> ApiRes {
    let refresh_hash = sha256_hex(&req.refresh_token);

    let row = sqlx::query(
        r#"
        SELECT s.id AS session_id, s.expires_at, s.revoked_at,
               u.id AS user_id, u.email::text AS email, u.status::text AS status, u.is_super_admin
        FROM user_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.refresh_token_hash = $1
        "#,
    )
    .bind(&refresh_hash)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "session_expired", "Phiên đăng nhập không tồn tại"))?;

    let revoked_at: Option<chrono::DateTime<Utc>> = row.get("revoked_at");
    let expires_at: chrono::DateTime<Utc> = row.get("expires_at");
    let status: String = row.get("status");

    if revoked_at.is_some() || expires_at < Utc::now() || status != "active" {
        return Err(err(StatusCode::UNAUTHORIZED, "session_expired", "Phiên đăng nhập đã hết hạn"));
    }

    let access_token = create_access_token(
        row.get("user_id"),
        &row.get::<String, _>("email"),
        row.get("is_super_admin"),
        &state.jwt_secret,
        state.access_token_minutes,
    )
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "jwt_error", "Lỗi tạo token"))?;

    Ok((StatusCode::OK, Json(json!({ "access_token": access_token, "token_type": "Bearer" }))))
}

// 5. QUÊN MẬT KHẨU (Luôn trả 200 để tránh lộ email có tồn tại hay không)
pub async fn forgot_password(State(state): State<AppState>, Json(req): Json<ForgotPasswordReq>) -> ApiRes {
    let user_id_opt: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL",
    )
    .bind(req.email.trim())
    .fetch_optional(&state.db)
    .await
    .unwrap_or(None);

    if let Some(user_id) = user_id_opt {
        let raw_token = generate_opaque_token();
        let token_hash = sha256_hex(&raw_token);

        sqlx::query(
            r#"
            INSERT INTO auth_tokens (user_id, token_hash, token_type, expires_at)
            VALUES ($1, $2, 'password_reset'::auth_token_type_enum, $3)
            "#,
        )
        .bind(user_id)
        .bind(&token_hash)
        .bind(Utc::now() + Duration::minutes(30))
        .execute(&state.db)
        .await
        .ok();

        // let reset_url = format!("{}/reset-password?token={}", state.app_url, raw_token);
        // let mailer = state.mailer.clone();
        let to_email = req.email.trim().to_string();

       if let Some(mailer) = state.mailer.clone() {
            tokio::spawn(async move {
                if let Err(e) = mailer.send_password_reset_email(&to_email, &raw_token).await {
                    eprintln!("[SMTP ERROR - RESET] Không thể gửi mail tới {}: {}", to_email, e);
                }
            });
        }
    }

    Ok((
        StatusCode::OK,
        Json(json!({ "message": "Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi." })),
    ))
}

// 6. ĐẶT LẠI MẬT KHẨU (Và thu hồi toàn bộ phiên đăng nhập cũ)
pub async fn reset_password(State(state): State<AppState>, Json(req): Json<ResetPasswordReq>) -> ApiRes {
    if req.new_password.len() < 8 {
        return Err(err(StatusCode::BAD_REQUEST, "validation_error", "Mật khẩu mới phải từ 8 ký tự trở lên"));
    }

    let token_hash = sha256_hex(&req.token);
    let row = sqlx::query(
        r#"
        SELECT id, user_id, expires_at, used_at
        FROM auth_tokens
        WHERE token_hash = $1 AND token_type = 'password_reset'::auth_token_type_enum
        "#,
    )
    .bind(&token_hash)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?
    .ok_or_else(|| err(StatusCode::BAD_REQUEST, "invalid_token", "Liên kết đặt lại mật khẩu không hợp lệ"))?;

    let used_at: Option<chrono::DateTime<Utc>> = row.get("used_at");
    let expires_at: chrono::DateTime<Utc> = row.get("expires_at");
    if used_at.is_some() || expires_at < Utc::now() {
        return Err(err(StatusCode::BAD_REQUEST, "expired_token", "Liên kết đã hết hạn hoặc đã được sử dụng"));
    }

    let new_hash = hash_password(&req.new_password)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "hash_error", "Lỗi mã hóa mật khẩu"))?;

    let token_id: Uuid = row.get("id");
    let user_id: Uuid = row.get("user_id");

    let mut tx = state.db.begin().await.map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "db_error", "Lỗi DB"))?;
    sqlx::query("UPDATE users SET password_hash = $1 WHERE id = $2").bind(&new_hash).bind(user_id).execute(&mut *tx).await.ok();
    sqlx::query("UPDATE auth_tokens SET used_at = NOW() WHERE id = $1").bind(token_id).execute(&mut *tx).await.ok();
    // Thu hồi toàn bộ session cũ để bảo mật
    sqlx::query("UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL")
        .bind(user_id)
        .execute(&mut *tx)
        .await
        .ok();
    tx.commit().await.ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại." }))))
}

// 7. ĐĂNG XUẤT
pub async fn logout(State(state): State<AppState>, Json(req): Json<RefreshReq>) -> ApiRes {
    let refresh_hash = sha256_hex(&req.refresh_token);
    sqlx::query("UPDATE user_sessions SET revoked_at = NOW() WHERE refresh_token_hash = $1")
        .bind(&refresh_hash)
        .execute(&state.db)
        .await
        .ok();

    Ok((StatusCode::OK, Json(json!({ "message": "Đã đăng xuất thành công" }))))
}

// 8. LẤY THÔNG TIN USER + VAI TRÒ & QUYỀN HIỆN TẠI (/api/auth/me)
pub async fn me(State(state): State<AppState>, auth_user: AuthUser) -> ApiRes {
    let user_row = sqlx::query(
        "SELECT id, email::text AS email, full_name, avatar_url, status::text AS status, is_super_admin FROM users WHERE id = $1",
    )
    .bind(auth_user.id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| err(StatusCode::NOT_FOUND, "not_found", "Không tìm thấy người dùng"))?;

    // Lấy danh sách cộng đồng + role của user
    let memberships = sqlx::query(
        r#"
        SELECT cm.community_id, c.name AS community_name, r.code::text AS role_code, r.name AS role_name
        FROM community_memberships cm
        JOIN communities c ON c.id = cm.community_id
        JOIN roles r ON r.id = cm.role_id
        WHERE cm.user_id = $1 AND cm.status = 'active'
        "#,
    )
    .bind(auth_user.id)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    let communities_json: Vec<Value> = memberships
        .into_iter()
        .map(|m| {
            json!({
                "community_id": m.get::<Uuid, _>("community_id"),
                "community_name": m.get::<String, _>("community_name"),
                "role_code": m.get::<String, _>("role_code"),
                "role_name": m.get::<String, _>("role_name"),
            })
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "user": {
                "id": user_row.get::<Uuid, _>("id"),
                "email": user_row.get::<String, _>("email"),
                "full_name": user_row.get::<String, _>("full_name"),
                "avatar_url": user_row.get::<Option<String>, _>("avatar_url"),
                "status": user_row.get::<String, _>("status"),
                "is_super_admin": user_row.get::<bool, _>("is_super_admin"),
            },
            "memberships": communities_json
        })),
    ))
}