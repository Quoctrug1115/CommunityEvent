use lettre::{
    message::header::ContentType,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use std::env;

#[derive(Clone)]
pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: String,
    app_url: String,
}

impl Mailer {
    pub fn from_env() -> Result<Self, String> {
        let host = env::var("SMTP_HOST").unwrap_or_else(|_| "smtp.gmail.com".to_string());
        let port: u16 = env::var("SMTP_PORT")
            .unwrap_or_else(|_| "587".to_string())
            .parse()
            .unwrap_or(587);
        let username = env::var("SMTP_USERNAME").map_err(|_| "Thiếu SMTP_USERNAME".to_string())?;
        let password = env::var("SMTP_PASSWORD").map_err(|_| "Thiếu SMTP_PASSWORD".to_string())?;
        let from = env::var("SMTP_FROM").unwrap_or_else(|_| format!("EventHub <{}>", username));
        let app_url = env::var("APP_URL").unwrap_or_else(|_| "http://localhost:5173".to_string());

        let creds = Credentials::new(username, password);
        let transport = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)
            .map_err(|e| format!("SMTP relay error: {e}"))?
            .port(port)
            .credentials(creds)
            .build();

        Ok(Self {
            transport,
            from,
            app_url,
        })
    }

    /// Hàm dùng chung để gửi email HTML
    async fn send_html(&self, to_email: &str, subject: &str, html_body: String) -> Result<(), String> {
        let email = Message::builder()
            .from(self.from.parse().map_err(|e| format!("Invalid FROM: {e}"))?)
            .to(to_email.parse().map_err(|e| format!("Invalid TO: {e}"))?)
            .subject(subject)
            .header(ContentType::TEXT_HTML)
            .body(html_body)
            .map_err(|e| format!("Build email error: {e}"))?;

        self.transport
            .send(email)
            .await
            .map_err(|e| format!("SMTP error: {e}"))?;
        Ok(())
    }

    /// Xác thực email khi đăng ký
    pub async fn send_verification_email(&self, to_email: &str, token: &str) -> Result<(), String> {
        let link = format!("{}/verify-email?token={}", self.app_url, token);
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #0F172A; margin-top: 0;">Xác thực tài khoản EventHub</h2>
                <p style="color: #334155;">Cảm ơn bạn đã đăng ký. Nhấn nút bên dưới để kích hoạt tài khoản của bạn:</p>
                <div style="margin: 20px 0;">
                    <a href="{link}" style="display: inline-block; background: #2563EB; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: 600;">Xác thực email</a>
                </div>
                <p style="color: #64748B; font-size: 12px;">Liên kết có hiệu lực trong 24 giờ.</p>
            </div>
            "#
        );
        self.send_html(to_email, "[EventHub] Xác thực địa chỉ email", html).await
    }

    /// Đặt lại mật khẩu
    pub async fn send_password_reset_email(&self, to_email: &str, token: &str) -> Result<(), String> {
        let link = format!("{}/reset-password?token={}", self.app_url, token);
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #0F172A; margin-top: 0;">Yêu cầu đặt lại mật khẩu</h2>
                <p style="color: #334155;">Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EventHub của bạn. Liên kết có hiệu lực trong 30 phút.</p>
                <div style="margin: 20px 0;">
                    <a href="{link}" style="display: inline-block; background: #2563EB; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: 600;">Đặt lại mật khẩu</a>
                </div>
                <p style="color: #64748B; font-size: 12px;">Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email này.</p>
            </div>
            "#
        );
        self.send_html(to_email, "[EventHub] Đặt lại mật khẩu", html).await
    }

    /// 1. Xác nhận đăng ký / Phê duyệt thành công kèm mã vé
    pub async fn send_ticket_confirmation(
        &self,
        to_email: &str,
        attendee_name: &str,
        event_title: &str,
        ticket_ref: &str,
        start_time_str: &str,
    ) -> Result<(), String> {
        let link = format!("{}/my-events", self.app_url);
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #0F172A; margin-top: 0;">Vé điện tử của bạn đã sẵn sàng!</h2>
                <p style="color: #334155;">Chào <b>{attendee_name}</b>,</p>
                <p style="color: #334155;">Đăng ký tham gia sự kiện <b>{event_title}</b> của bạn đã được xác nhận.</p>
                <div style="background: #F8FAFC; border: 1px dashed #2563EB; border-radius: 12px; padding: 16px; margin: 16px 0; text-align: center;">
                    <div style="font-size: 12px; color: #64748B;">MÃ VÉ CHECK-IN</div>
                    <div style="font-size: 24px; font-weight: bold; color: #2563EB; letter-spacing: 2px; margin-top: 4px;">{ticket_ref}</div>
                    <div style="font-size: 13px; color: #475569; margin-top: 8px;">Thời gian: {start_time_str}</div>
                </div>
                <a href="{link}" style="display: inline-block; background: #2563EB; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: 600;">Xem mã QR trong Sự kiện của tôi</a>
            </div>
            "#
        );
        self.send_html(to_email, &format!("[EventHub] Vé tham dự: {event_title}"), html).await
    }

    /// 2. Thông báo từ chối đăng ký (Module 7)
    pub async fn send_registration_rejected(
        &self,
        to_email: &str,
        attendee_name: &str,
        event_title: &str,
        reason: &str,
    ) -> Result<(), String> {
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #E63946; margin-top: 0;">Thông báo kết quả đăng ký</h2>
                <p style="color: #334155;">Chào <b>{attendee_name}</b>,</p>
                <p style="color: #334155;">Rất tiếc, đơn đăng ký tham gia sự kiện <b>{event_title}</b> của bạn chưa được phê duyệt.</p>
                <p style="background: #FEF2F2; color: #991B1B; padding: 12px; border-radius: 10px; font-size: 14px;"><b>Lý do:</b> {reason}</p>
                <p style="color: #64748B; font-size: 13px;">Hẹn gặp lại bạn ở các sự kiện khác trên EventHub.</p>
            </div>
            "#
        );
        self.send_html(to_email, &format!("[EventHub] Cập nhật đăng ký: {event_title}"), html).await
    }

    /// 3. Gửi lời mời tham gia cộng đồng (Module 10)
    pub async fn send_community_invitation(
        &self,
        to_email: &str,
        community_name: &str,
        role_name: &str,
        invite_token: &str,
    ) -> Result<(), String> {
        let link = format!("{}/invitations/accept?token={}", self.app_url, invite_token);
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #0F172A; margin-top: 0;">Lời mời tham gia cộng đồng</h2>
                <p style="color: #334155;">Bạn được mời tham gia cộng đồng <b>{community_name}</b> trên EventHub với vai trò <b>{role_name}</b>.</p>
                <div style="margin: 20px 0;">
                    <a href="{link}" style="display: inline-block; background: #2563EB; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: 600;">Chấp nhận lời mời</a>
                </div>
                <p style="color: #64748B; font-size: 12px;">Nếu không bấm được nút, hãy mở liên kết: {link}</p>
            </div>
            "#
        );
        self.send_html(to_email, &format!("[EventHub] Lời mời tham gia {community_name}"), html).await
    }

    /// 4. Thông báo sự kiện bị hủy hoặc hoãn
    pub async fn send_event_status_changed(
        &self,
        to_email: &str,
        attendee_name: &str,
        event_title: &str,
        new_status: &str,
    ) -> Result<(), String> {
        let status_label = match new_status {
            "cancelled" => "đã bị HỦY",
            "postponed" => "đã bị HOÃN",
            _ => "có thay đổi trạng thái",
        };
        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <h2 style="color: #D97706; margin-top: 0;">Thông báo thay đổi lịch sự kiện</h2>
                <p style="color: #334155;">Chào <b>{attendee_name}</b>,</p>
                <p style="color: #334155;">Ban tổ chức thông báo sự kiện <b>{event_title}</b> mà bạn đã đăng ký hiện <b>{status_label}</b>.</p>
                <p style="color: #64748B; font-size: 13px;">Vui lòng kiểm tra mục Thông báo trên EventHub để cập nhật thông tin mới nhất.</p>
            </div>
            "#
        );
        self.send_html(to_email, &format!("[EventHub] Thông báo: {event_title} {status_label}"), html).await
    }
    /// 5. Thông báo hàng loạt từ Ban tổ chức sự kiện
    pub async fn send_event_announcement(
        &self,
        to_email: &str,
        attendee_name: &str,
        event_title: &str,
        announcement_title: &str,
        announcement_message: &str,
        event_id: &str,
    ) -> Result<(), String> {
        let link = format!("{}/events/{}", self.app_url, event_id);
        let safe_body = announcement_message
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('\n', "<br/>");

        let html = format!(
            r#"
            <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px;">
                <div style="font-size: 12px; font-weight: 600; color: #2563EB; text-transform: uppercase; letter-spacing: 0.5px;">
                    Thông báo từ Ban tổ chức
                </div>
                <h2 style="color: #0F172A; margin: 8px 0 4px;">{announcement_title}</h2>
                <p style="color: #64748B; font-size: 13px; margin-top: 0;">Sự kiện: <b>{event_title}</b></p>
                <p style="color: #334155;">Chào <b>{attendee_name}</b>,</p>
                <div style="background: #F8FAFC; border-left: 4px solid #2563EB; padding: 14px 16px; border-radius: 8px; color: #1E293B; line-height: 1.6; margin: 16px 0;">
                    {safe_body}
                </div>
                <div style="margin-top: 20px;">
                    <a href="{link}" style="display: inline-block; background: #2563EB; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 10px; font-weight: 600; font-size: 14px;">
                        Xem chi tiết sự kiện
                    </a>
                </div>
            </div>
            "#
        );

        self.send_html(
            to_email,
            &format!("[EventHub] {}: {}", event_title, announcement_title),
            html,
        )
        .await
    }
}