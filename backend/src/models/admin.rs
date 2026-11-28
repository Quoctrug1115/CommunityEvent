use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct AuditLogQuery {
    pub category: Option<String>,
    pub search: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct AuditLogItem {
    pub id: Uuid,
    pub community_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub actor_user_id: Option<Uuid>,
    pub actor_name: Option<String>,
    pub actor_email: Option<String>,
    pub action_category: String,
    pub action_type: String,
    pub target_resource_type: Option<String>,
    pub target_resource_id: Option<Uuid>,
    pub description: String,
    pub result_status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct AnalyticsSummary {
    pub total_events: i64,
    pub published_events: i64,
    pub total_registrations: i64,
    pub confirmed_registrations: i64,
    pub total_checkins: i64,
    pub overall_attendance_rate_pct: f64,
    pub average_rating: f64,
    pub total_feedbacks: i64,
}

#[derive(Debug, Serialize)]
pub struct CategoryDistributionItem {
    pub category_name: String,
    pub event_count: i64,
}

#[derive(Debug, Serialize)]
pub struct EventPerformanceItem {
    pub event_id: Uuid,
    pub title: String,
    pub status: String,
    pub start_time: DateTime<Utc>,
    pub capacity: Option<i32>,
    pub confirmed_registrations: i64,
    pub checked_in_count: i64,
    pub attendance_rate_pct: f64,
    pub pending_approvals: i64,
    pub waitlist_count: i64,
    pub average_rating: f64,
    pub feedback_count: i64,
}