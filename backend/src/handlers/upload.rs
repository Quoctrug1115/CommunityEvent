use axum::{
    extract::Multipart,
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use std::path::Path;
use tokio::fs;
use uuid::Uuid;

use crate::middleware::rbac::AuthUser;

type ApiRes = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err(status: StatusCode, code: &str, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": code, "message": msg })))
}

const MAX_FILE_SIZE: usize = 5 * 1024 * 1024; // 5 MB

pub async fn upload_image(
    _auth_user: AuthUser,
    mut multipart: Multipart,
) -> ApiRes {
    // Đảm bảo thư mục uploads/ tồn tại
    fs::create_dir_all("uploads")
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "fs_error", "Không thể tạo thư mục uploads"))?;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| err(StatusCode::BAD_REQUEST, "invalid_multipart", "Dữ liệu upload không hợp lệ"))?
    {
        if field.name() != Some("file") {
            continue;
        }

        let content_type = field.content_type().unwrap_or("").to_string();
        let ext = match content_type.as_str() {
            "image/jpeg" | "image/jpg" => "jpg",
            "image/png" => "png",
            "image/webp" => "webp",
            "image/gif" => "gif",
            _ => {
                return Err(err(
                    StatusCode::BAD_REQUEST,
                    "invalid_file_type",
                    "Chỉ hỗ trợ định dạng ảnh JPG, PNG, WEBP hoặc GIF",
                ));
            }
        };

        let bytes = field
            .bytes()
            .await
            .map_err(|_| err(StatusCode::BAD_REQUEST, "read_error", "Không thể đọc dữ liệu ảnh"))?;

        if bytes.len() > MAX_FILE_SIZE {
            return Err(err(
                StatusCode::PAYLOAD_TOO_LARGE,
                "file_too_large",
                "Kích thước ảnh tối đa là 5MB",
            ));
        }

        let filename = format!("{}.{}", Uuid::new_v4(), ext);
        let filepath = Path::new("uploads").join(&filename);

        fs::write(&filepath, &bytes)
            .await
            .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "write_error", "Lưu file ảnh thất bại"))?;

        let api_base = std::env::var("API_PUBLIC_URL")
            .unwrap_or_else(|_| "http://localhost:8080".to_string());
        let url = format!("{}/uploads/{}", api_base.trim_end_matches('/'), filename);

        return Ok((StatusCode::CREATED, Json(json!({ "url": url, "filename": filename }))));
    }

    Err(err(StatusCode::BAD_REQUEST, "missing_file", "Không tìm thấy trường 'file' trong yêu cầu"))
}