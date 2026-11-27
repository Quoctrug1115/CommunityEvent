use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AccessClaims {
    pub sub: Uuid,            // user_id
    pub email: String,
    pub is_super_admin: bool,
    pub exp: usize,
    pub iat: usize,
}

#[derive(Debug, Deserialize)]
pub struct RegisterReq {
    pub full_name: String,
    pub email: String,
    pub password: String,
    pub agree_terms: bool,
}

#[derive(Debug, Deserialize)]
pub struct LoginReq {
    pub identifier: String, // email hoặc username
    pub password: String,
    pub remember_me: Option<bool>,
    pub device_name: Option<String>,
    pub platform: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct RefreshReq {
    pub refresh_token: String,
}

#[derive(Debug, Deserialize)]
pub struct VerifyEmailReq {
    pub token: String,
}

#[derive(Debug, Deserialize)]
pub struct ForgotPasswordReq {
    pub email: String,
}

#[derive(Debug, Deserialize)]
pub struct ResetPasswordReq {
    pub token: String,
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct UserPublic {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub status: String,
    pub is_super_admin: bool,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub token_type: &'static str,
    pub user: UserPublic,
}