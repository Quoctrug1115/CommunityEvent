use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct RegisterEventReq {
    pub attendee_full_name: Option<String>,
    pub attendee_email: Option<String>,
    pub attendee_phone: Option<String>,
    pub agreed_to_terms: bool,
}

#[derive(Debug, Deserialize)]
pub struct CancelRegistrationReq {
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct MyEventItem {
    pub registration_id: Uuid,
    pub registration_reference: String,
    pub registration_status: String,
    pub waitlist_position: Option<i32>,
    pub event_id: Uuid,
    pub event_title: String,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub venue_name: Option<String>,
    pub format: String,
    pub ticket_id: Option<Uuid>,
    pub ticket_reference: Option<String>,
    pub ticket_status: Option<String>,
    pub qr_payload: Option<String>,
    pub checked_in_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct CheckinScanReq {
    pub qr_payload: Option<String>,       // Quét từ mã QR
    pub ticket_reference: Option<String>, // Nhập tay mã vé (VD: EVT-482910)
    pub method: Option<String>,           // qr_scan | manual_lookup
}