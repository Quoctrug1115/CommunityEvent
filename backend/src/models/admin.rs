use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct AuditLogQuery {
    pub search: Option<String>,
    pub category: Option<String>,
    pub result_status: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct AuditLogItem {
    pub id: Uuid,
    pub actor_name: String,
    pub actor_role_snapshot: Option<String>,
    pub action_category: String,
    pub action_type: String,
    pub description: String,
    pub result_status: String,
    pub event_title: Option<String>,
    pub previous_values: Option<Value>,
    pub new_values: Option<Value>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct EventPerformanceItem {
    pub event_id: Uuid,
    pub title: String,
    pub status: String,
    pub start_time: DateTime<Utc>,
    pub capacity: Option<i32>,
    pub total_registrations: i64,
    pub confirmed_registrations: i64,
    pub pending_approvals: i64,
    pub waitlist_count: i64,
    pub checked_in_count: i64,
    pub attendance_rate_pct: f64,
    pub capacity_utilization_pct: Option<f64>,
}