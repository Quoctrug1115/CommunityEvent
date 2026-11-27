use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ListMembersQuery {
    pub search: Option<String>,
    pub role: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct MemberItem {
    pub membership_id: Uuid,
    pub user_id: Uuid,
    pub full_name: String,
    pub email: String,
    pub avatar_url: Option<String>,
    pub role_code: String,
    pub role_name: String,
    pub status: String,
    pub assigned_events_count: i64,
    pub custom_overrides_count: i64,
    pub joined_at: DateTime<Utc>,
    pub last_active_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize)]
pub struct PermissionStateItem {
    pub permission_id: Uuid,
    pub code: String,
    pub category: String,
    pub name: String,
    pub description: Option<String>,
    pub role_inherited: bool,
    pub custom_override: Option<bool>, // None = kế thừa role, Some(true/false) = ghi đè
    pub effective: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpdateRoleReq {
    pub role_code: String, // community_admin, event_organizer, volunteer, member, guest
}

#[derive(Debug, Deserialize)]
pub struct PermissionOverrideInput {
    pub permission_code: String,
    pub is_granted: Option<bool>, // None = xóa override (quay về mặc định của role)
}

#[derive(Debug, Deserialize)]
pub struct UpdatePermissionsReq {
    pub overrides: Vec<PermissionOverrideInput>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateMemberStatusReq {
    pub status: String, // active, suspended, removed
    pub reason: Option<String>,
}