mod handlers;
mod middleware;
mod models;
mod utils;
use crate::utils::mailer::Mailer;
use axum::{
    extract::{Path, State, DefaultBodyLimit},
    http::{HeaderValue, Method, StatusCode},
    routing::{get, post, patch},
    Json, Router,
};
use serde_json::{json, Value};
use sqlx::postgres::PgPoolOptions;
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;
use std::sync::Arc;
use crate::middleware::rbac::{check_permission, AuthUser};
use tower_http::services::ServeDir;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub jwt_secret: String,
    pub access_token_minutes: i64,
    pub refresh_token_days: i64,
    pub app_url: String,
    pub mailer: Option<Arc<Mailer>>,
}

// Ví dụ route có kiểm tra RBAC theo phạm vi Cộng đồng (event.create)
async fn demo_create_event_guard(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(community_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let allowed = check_permission(&state.db, &auth_user, "event.create", Some(community_id), None)
        .await
        .unwrap_or(false);

    if !allowed {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "access_denied", "message": "Bạn không có quyền tạo sự kiện trong cộng đồng này" })),
        ));
    }

    Ok(Json(json!({ "message": "Hợp lệ: User có quyền event.create trong cộng đồng này" })))
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    let db_url = std::env::var("DATABASE_URL").expect("Thiếu DATABASE_URL trong .env");
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&db_url)
        .await
        .expect("Không thể kết nối PostgreSQL");

    let mailer = match Mailer::from_env() {
        Ok(m) => Some(Arc::new(m)),
        Err(e) => {
            eprintln!("[WARN] Mailer chưa được cấu hình: {e}");
            None
        }
    };

    let state = AppState {
        db: pool,
        jwt_secret: std::env::var("JWT_SECRET").expect("Thiếu JWT_SECRET"),
        access_token_minutes: std::env::var("ACCESS_TOKEN_MINUTES").unwrap_or("15".into()).parse().unwrap_or(15),
        refresh_token_days: std::env::var("REFRESH_TOKEN_DAYS").unwrap_or("30".into()).parse().unwrap_or(30),
        app_url: std::env::var("APP_URL").unwrap_or("http://localhost:5173".into()),
        mailer,
    };

    let cors = CorsLayer::new()
        .allow_origin("http://localhost:5173".parse::<HeaderValue>().unwrap())
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::PATCH, Method::DELETE])
        .allow_headers(Any);

    let app = Router::new()
        //auth
        .route("/api/auth/register", post(handlers::auth::register))
        .route("/api/auth/verify-email", post(handlers::auth::verify_email))
        .route("/api/auth/login", post(handlers::auth::login))
        .route("/api/auth/refresh", post(handlers::auth::refresh_token))
        .route("/api/auth/forgot-password", post(handlers::auth::forgot_password))
        .route("/api/auth/reset-password", post(handlers::auth::reset_password))
        .route("/api/auth/logout", post(handlers::auth::logout))
        .route("/api/auth/me", get(handlers::auth::me))
        .route("/api/me/change-password", post(handlers::profile_community::change_password))
        .route("/api/me/profile", get(handlers::profile_community::get_profile).put(handlers::profile_community::update_profile))
        // community
        .route("/api/communities/:community_id/settings", get(handlers::profile_community::get_community_settings).put(handlers::profile_community::update_community_settings))
        .route("/api/communities/:community_id/events/check-access", get(demo_create_event_guard))
        .route("/api/communities/:community_id/members", get(handlers::team::list_members))
        .route("/api/communities/:community_id/members/:membership_id/permissions", get(handlers::team::get_member_permissions).put(handlers::team::update_member_permissions))
        .route("/api/communities/:community_id/members/:membership_id/role", patch(handlers::team::update_member_role))
        .route("/api/communities/:community_id/members/:membership_id/status", patch(handlers::team::update_member_status))
        .route("/api/communities/:community_id/invitations", get(handlers::invitation::list_invitations).post(handlers::invitation::create_invitation))
        .route("/api/communities/:community_id/invitations/:invitation_id/revoke", patch(handlers::invitation::revoke_invitation))
        .route("/api/communities/:community_id/events", post(handlers::event::create_event))
        .route("/api/communities/:community_id/events/manage", get(handlers::profile_community::list_managed_events))
        .route("/api/communities/:community_id/audit-logs", get(handlers::admin::list_audit_logs))
        .route("/api/communities/:community_id/analytics", get(handlers::admin::get_community_analytics))
        .route("/api/communities", post(handlers::profile_community::create_community))
        // invirations
        .route("/api/invitations/preview", get(handlers::invitation::preview_invitation))
        .route("/api/invitations/accept", post(handlers::invitation::accept_invitation))
        // catagory
        .route("/api/categories", get(handlers::event::list_categories))
        .route("/api/manage/participants", get(handlers::participant::list_all_managed_participants))
        .route("/api/registrations/:registration_id/cancel", post(handlers::registration::cancel_registration))
        .route("/api/upload/image",post(handlers::upload::upload_image).layer(DefaultBodyLimit::max(6 * 1024 * 1024)),).nest_service("/uploads", ServeDir::new("uploads"))
        // events
        .route("/api/events", get(handlers::event::explore_events))
        .route("/api/events/:event_id", get(handlers::event::get_event_detail).put(handlers::event::update_event))
        .route("/api/events/:event_id/save", post(handlers::event::toggle_save_event))
        .route("/api/events/:event_id/status", patch(handlers::event::update_event_status))
        .route("/api/events/:event_id/checkin", post(handlers::registration::scan_checkin))
        .route("/api/events/:event_id/register", post(handlers::registration::register_event))
        .route("/api/events/:event_id/feedbacks",get(handlers::feedback::list_event_feedbacks).post(handlers::feedback::submit_event_feedback),)
        .route("/api/events/:event_id/participants", get(handlers::participant::list_participants))
        .route("/api/events/:event_id/checkin/stats", get(handlers::registration::checkin_stats))
        .route("/api/events/:event_id/announcements",get(handlers::announcement::list_event_announcements).post(handlers::announcement::send_event_announcement),)
        .route("/api/events/:event_id/registrations/:registration_id/decision", post(handlers::participant::decide_registration))
        .route("/api/me/events", get(handlers::registration::my_events))
        // 
        .route("/api/notifications", get(handlers::notification::list_notifications))
        .route("/api/notifications/read-all", patch(handlers::notification::mark_all_as_read))
        .route("/api/notifications/:notification_id/read", patch(handlers::notification::mark_as_read))
        .route("/api/notifications/preferences", get(handlers::notification::get_preferences).put(handlers::notification::update_preferences))
        .layer(cors)
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.unwrap();
    println!("EventHub Rust Backend đang chạy tại http://localhost:8080");
    axum::serve(listener, app).await.unwrap();
}