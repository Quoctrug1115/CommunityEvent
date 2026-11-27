use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ExploreEventsQuery {
    pub search: Option<String>,
    pub category_id: Option<Uuid>,
    pub format: Option<String>, // in_person, online, hybrid
    pub sort: Option<String>,   // date_asc, popular, newest
}

#[derive(Debug, Deserialize)]
pub struct AgendaItemInput {
    pub title: String,
    pub description: Option<String>,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub location_or_room: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SpeakerInput {
    pub name: String,
    pub role_title: Option<String>,
    pub bio: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateEventReq {
    pub category_id: Option<Uuid>,
    pub title: String,
    pub short_description: Option<String>,
    pub full_description: Option<String>,
    pub cover_image_url: Option<String>,
    pub format: String, // in_person, online, hybrid
    pub venue_name: Option<String>,
    pub venue_address: Option<String>,
    pub online_meeting_url: Option<String>,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub timezone: Option<String>,
    pub capacity: Option<i32>,
    pub requires_approval: Option<bool>,
    pub waitlist_enabled: Option<bool>,
    pub cancellation_policy: Option<String>,
    pub visibility: String, // public, community_only, private_invite_only
    pub publish_now: Option<bool>,
    pub agenda: Option<Vec<AgendaItemInput>>,
    pub speakers: Option<Vec<SpeakerInput>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEventStatusReq {
    pub status: String, // draft, published, postponed, in_progress, completed, cancelled
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct EventCardItem {
    pub id: Uuid,
    pub community_id: Uuid,
    pub community_name: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub title: String,
    pub short_description: Option<String>,
    pub cover_image_url: Option<String>,
    pub format: String,
    pub venue_name: Option<String>,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub capacity: Option<i32>,
    pub registered_count: i64,
    pub status: String,
    pub is_featured: bool,
    pub is_saved: bool,
}