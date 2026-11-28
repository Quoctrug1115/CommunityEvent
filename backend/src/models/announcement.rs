use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;


#[derive(Debug, Serialize, Deserialize)]
pub struct SendAnnouncementReq {
    pub title: String,
    pub message: String,
    pub target_audience: Option<String>, // "confirmed" | "checked_in" | "all_active"
    pub send_email: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct AnnouncementItem {
    pub id: Uuid,
    pub title: String,
    pub message: String,
    pub target_audience: String,
    pub send_email: bool,
    pub recipient_count: i32,
    pub sender_name: String,
    pub created_at: DateTime<Utc>,
}
