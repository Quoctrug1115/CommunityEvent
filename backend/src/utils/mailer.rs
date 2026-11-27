use lettre::{
    message::header::ContentType,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

#[derive(Clone)]
pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: String,
}

impl Mailer {
    pub fn from_env() -> Self {
        let host = std::env::var("SMTP_HOST").unwrap_or_else(|_| "smtp.gmail.com".into());
        let port: u16 = std::env::var("SMTP_PORT")
            .unwrap_or_else(|_| "587".into())
            .parse()
            .unwrap_or(587);
        let username = std::env::var("SMTP_USERNAME").expect("Thiếu SMTP_USERNAME trong .env");
        let password = std::env::var("SMTP_PASSWORD").expect("Thiếu SMTP_PASSWORD trong .env");
        let from = std::env::var("SMTP_FROM").unwrap_or_else(|_| username.clone());
        println!("[SMTP CHECK] user='{}', pass_len={}", username, password.len());
        let creds = Credentials::new(username, password);
        let transport = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)
            .expect("Không thể khởi tạo kết nối SMTP")
            .port(port)
            .credentials(creds)
            .build();

        Self { transport, from }
    }

    async fn send_html(&self, to_email: &str, subject: &str, html_body: String) -> Result<(), String> {
        let email = Message::builder()
            .from(self.from.parse().map_err(|e| format!("SMTP_FROM không hợp lệ: {}", e))?)
            .to(to_email.parse().map_err(|e| format!("Email người nhận không hợp lệ: {}", e))?)
            .subject(subject)
            .header(ContentType::TEXT_HTML)
            .body(html_body)
            .map_err(|e| e.to_string())?;

        self.transport
            .send(email)
            .await
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub async fn send_verification_email(&self, to_email: &str, full_name: &str, verify_url: &str) -> Result<(), String> {
        let html = format!(
            r#"
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E2E8F0;border-radius:16px;">
              <h2 style="color:#0F172A;margin-top:0;">Chào mừng {full_name} đến với EventHub!</h2>
              <p style="color:#475569;font-size:14px;line-height:1.6;">
                Vui lòng nhấn nút bên dưới để xác thực địa chỉ email và kích hoạt tài khoản của bạn. Liên kết có hiệu lực trong 24 giờ.
              </p>
              <a href="{verify_url}" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#2563EB;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">
                Xác thực Email
              </a>
              <p style="color:#64748B;font-size:12px;word-break:break-all;">
                Nếu nút không hoạt động, hãy dán liên kết sau vào trình duyệt:<br/>{verify_url}
              </p>
            </div>
            "#
        );
        self.send_html(to_email, "[EventHub] Xác thực tài khoản của bạn", html).await
    }

    pub async fn send_password_reset_email(&self, to_email: &str, reset_url: &str) -> Result<(), String> {
        let html = format!(
            r#"
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E2E8F0;border-radius:16px;">
              <h2 style="color:#0F172A;margin-top:0;">Yêu cầu đặt lại mật khẩu</h2>
              <p style="color:#475569;font-size:14px;line-height:1.6;">
                Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EventHub của bạn. Liên kết có hiệu lực trong 30 phút.
              </p>
              <a href="{reset_url}" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#2563EB;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">
                Đặt lại mật khẩu
              </a>
              <p style="color:#64748B;font-size:12px;">
                Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email này.
              </p>
            </div>
            "#
        );
        self.send_html(to_email, "[EventHub] Đặt lại mật khẩu", html).await
    }
}