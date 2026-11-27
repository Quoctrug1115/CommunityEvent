import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import { api } from "../../api/axiosClient";

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!token) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center shadow-sm">
          <XCircle className="w-12 h-12 text-[#E63946] mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 mt-4">Liên kết không hợp lệ</h1>
          <p className="text-sm text-[#64748B] mt-2">Liên kết đặt lại mật khẩu bị thiếu hoặc đã hỏng.</p>
          <Link to="/forgot-password" className="mt-6 inline-block text-sm font-semibold text-[#2563EB] hover:underline">
            Yêu cầu liên kết mới
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) return setError("Mật khẩu mới phải có ít nhất 8 ký tự.");
    if (newPassword !== confirmPassword) return setError("Mật khẩu xác nhận không khớp.");

    setSubmitting(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: newPassword });
      setDone(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Liên kết đã hết hạn hoặc không hợp lệ.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
        {done ? (
          <div className="text-center">
            <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 mt-4">Đặt lại mật khẩu thành công</h1>
            <p className="text-sm text-[#64748B] mt-2">Toàn bộ phiên đăng nhập cũ đã được thu hồi để bảo mật.</p>
            <Link
              to="/login"
              className="mt-6 inline-flex items-center justify-center w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition"
            >
              Đăng nhập ngay
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Đặt lại mật khẩu</h1>
            <p className="text-sm text-[#64748B] mt-1">Nhập mật khẩu mới cho tài khoản của bạn.</p>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                  placeholder="Tối thiểu 8 ký tự"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold transition"
              >
                {submitting ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};