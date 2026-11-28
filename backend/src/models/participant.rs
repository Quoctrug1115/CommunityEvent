use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ParticipantQuery {
    pub status: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct RegistrationDecisionReq {
    pub action: String, // "approve" | "reject" | "promote_waitlist"
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ParticipantItem {
    pub registration_id: Uuid,
    pub registration_reference: String,
    pub user_id: Uuid,
    pub attendee_full_name: String,
    pub attendee_email: String,
    pub attendee_phone: Option<String>,
    pub status: String,
    pub waitlist_position: Option<i32>,
    pub ticket_reference: Option<String>,
    pub ticket_status: Option<String>,
    pub checked_in_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct GlobalParticipantQuery {
    pub community_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub status: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct GlobalParticipantItem {
    pub registration_id: Uuid,
    pub registration_reference: String,
    pub event_id: Uuid,
    pub event_title: String,
    pub community_id: Uuid,
    pub community_name: String,
    pub user_id: Uuid,
    pub attendee_full_name: String,
    pub attendee_email: String,
    pub attendee_phone: Option<String>,
    pub status: String,
    pub waitlist_position: Option<i32>,
    pub ticket_reference: Option<String>,
    pub ticket_status: Option<String>,
    pub checked_in_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}
