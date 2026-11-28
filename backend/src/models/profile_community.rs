use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct UpdateProfileReq {
    pub full_name: String,
    pub phone_number: Option<String>,
    pub bio: Option<String>,
    pub location: Option<String>,
    pub theme: Option<String>,    // light, dark, system
    pub language: Option<String>, // vi, en
    pub privacy_show_profile: Option<bool>,
    pub privacy_show_attendance: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordReq {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCommunitySettingsReq {
    pub name: String,
    pub description: Option<String>,
    pub rules: Option<String>,
    pub location: Option<String>,
    pub is_public: bool,
    pub requires_join_approval: bool,
}