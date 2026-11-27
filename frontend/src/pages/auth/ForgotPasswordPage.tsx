import React, { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck, ArrowLeft } from "lucide-react";
import { api } from "../../api/axiosClient";

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSubmitted(true);
    } catch {
      setError("Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
        {submitted ? (
          <div className="text-center">
            <MailCheck className="w-12 h-12 text-[#10B981] mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 mt-4">Đã gửi hướng dẫn</h1>
            <p className="text-sm text-[#64748B] mt-2">
              Nếu email <strong>{email}</strong> tồn tại trong hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu (có hiệu lực trong 30 phút).
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex items-center justify-center w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition"
            >
              Quay lại Đăng nhập
            </Link>
          </div>
        ) : (
          <>
            <Link to="/login" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-slate-900 mb-4">
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">Quên mật khẩu</h1>
            <p className="text-sm text-[#64748B] mt-1">Nhập email đăng ký để nhận liên kết đặt lại mật khẩu.</p>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                  placeholder="name@example.com"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold transition"
              >
                {submitting ? "Đang gửi..." : "Gửi liên kết đặt lại"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};