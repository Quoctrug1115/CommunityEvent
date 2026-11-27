use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ListNotificationsQuery {
    pub category: Option<String>, // events, registrations, team_invitations, tasks, security
    pub unread_only: Option<bool>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct NotificationItem {
    pub id: Uuid,
    pub category: String,
    pub notification_type: String,
    pub title: String,
    pub description: String,
    pub related_entity_type: Option<String>,
    pub related_entity_id: Option<Uuid>,
    pub action_route: Option<String>,
    pub is_read: bool,
    pub read_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct NotificationPreferencesDto {
    pub channel_in_app: bool,
    pub channel_push: bool,
    pub channel_email: bool,
    pub pref_event_reminders: bool,
    pub pref_registration_updates: bool,
    pub pref_invitations: bool,
    pub pref_volunteer_tasks: bool,
    pub pref_announcements: bool,
}