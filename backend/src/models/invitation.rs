use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct CreateInvitationReq {
    pub event_id: Option<Uuid>,
    pub recipient_email: Option<String>,
    pub role_code: String,       // community_admin, event_organizer, volunteer, member, guest
    pub delivery_method: String, // email, share_link, qr_code
    pub expires_in: String,      // 2h, 1d, 7d, never
    pub max_uses: Option<i32>,
    pub message: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ListInvitationsQuery {
    pub status: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct InvitationItem {
    pub id: Uuid,
    pub community_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub event_title: Option<String>,
    pub recipient_email: Option<String>,
    pub role_code: String,
    pub role_name: String,
    pub delivery_method: String,
    pub status: String,
    pub max_uses: i32,
    pub use_count: i32,
    pub message: Option<String>,
    pub expires_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct TokenQuery {
    pub token: String,
}

#[derive(Debug, Deserialize)]
pub struct AcceptInvitationReq {
    pub token: String,
}