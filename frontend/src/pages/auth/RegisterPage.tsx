import React, { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      return setError("Họ và tên phải có ít nhất 2 ký tự.");
    }
    if (password.length < 8) {
      return setError("Mật khẩu phải có ít nhất 8 ký tự.");
    }
    if (password !== confirmPassword) {
      return setError("Mật khẩu xác nhận không khớp.");
    }
    if (!agreeTerms) {
      return setError("Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật.");
    }

    setSubmitting(true);
    try {
      const msg = await register(fullName.trim(), email.trim(), password, agreeTerms);
      setSuccessMsg(msg);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Đăng ký thất bại. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  if (successMsg) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center shadow-sm">
          <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto" />
          <h2 className="text-xl font-bold text-slate-900 mt-4">Kiểm tra email của bạn</h2>
          <p className="text-sm text-[#64748B] mt-2">{successMsg}</p>
          <Link
            to="/login"
            className="mt-6 inline-flex items-center justify-center w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition"
          >
            Quay lại Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Tạo tài khoản EventHub</h1>
        <p className="text-sm text-[#64748B] mt-1">Tham gia cộng đồng và khám phá sự kiện</p>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Họ và tên</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-12 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
              placeholder="Nguyễn Văn A"
            />
          </div>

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

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu</label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-12 px-3 pr-11 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                placeholder="Tối thiểu 8 ký tự"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-slate-800"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Xác nhận mật khẩu</label>
            <input
              type={showPass ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-12 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
              placeholder="Nhập lại mật khẩu"
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="mt-1 rounded border-[#E2E8F0]"
            />
            <span>
              Tôi đồng ý với <span className="text-[#2563EB] font-medium">Điều khoản dịch vụ</span> và{" "}
              <span className="text-[#2563EB] font-medium">Chính sách bảo mật</span>.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold transition"
          >
            {submitting ? "Đang tạo tài khoản..." : "Đăng ký"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#64748B]">
          Đã có tài khoản?{" "}
          <Link to="/login" className="text-[#2563EB] font-semibold hover:underline">
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
};