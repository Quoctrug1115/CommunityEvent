import React, { useEffect, useState } from "react";
import { Save, Lock } from "lucide-react";
import { api } from "../api/axiosClient";

export const ProfileSettingsPage: React.FC = () => {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [theme, setTheme] = useState("light");
  const [language, setLanguage] = useState("vi");
  const [showProfile, setShowProfile] = useState(true);
  const [showAttendance, setShowAttendance] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.get("/me/profile").then((res) => {
      const p = res.data.profile;
      setFullName(p.full_name || "");
      setEmail(p.email || "");
      setPhone(p.phone_number || "");
      setLocation(p.location || "");
      setBio(p.bio || "");
      setTheme(p.theme || "light");
      setLanguage(p.language || "vi");
      setShowProfile(p.privacy_show_profile ?? true);
      setShowAttendance(p.privacy_show_attendance ?? false);
    });
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const { data } = await api.put("/me/profile", {
        full_name: fullName,
        phone_number: phone || null,
        location: location || null,
        bio: bio || null,
        theme,
        language,
        privacy_show_profile: showProfile,
        privacy_show_attendance: showAttendance,
      });
      setMsg(data.message);
    } catch (err: any) {
      alert(err?.response?.data?.message || "Lưu hồ sơ thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/me/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      alert(data.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err: any) {
      alert(err?.response?.data?.message || "Đổi mật khẩu thất bại");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ & Cài đặt</h1>
        <p className="text-sm text-[#64748B] mt-1">Cập nhật thông tin cá nhân, giao diện và bảo mật tài khoản.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#10B981] text-sm">{msg}</div>}

      <form onSubmit={handleSaveProfile} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Thông tin cá nhân</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Họ và tên</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input value={email} disabled className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-slate-50 text-sm text-[#64748B]" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Số điện thoại</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Địa điểm</label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Giới thiệu ngắn (Bio)</label>
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Giao diện</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm">
              <option value="light">Sáng (Light Mode)</option>
              <option value="dark">Tối (Dark Mode)</option>
              <option value="system">Theo hệ thống</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Ngôn ngữ</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm">
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={showProfile} onChange={(e) => setShowProfile(e.target.checked)} />
            Hiển thị hồ sơ công khai với thành viên trong cộng đồng
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={showAttendance} onChange={(e) => setShowAttendance(e.target.checked)} />
            Hiển thị trạng thái tham gia sự kiện của tôi
          </label>
        </div>

        <button type="submit" disabled={saving} className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2">
          <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </form>

      {/* Đổi mật khẩu */}
      <form onSubmit={handleChangePassword} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#2563EB]" /> Đổi mật khẩu
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input type="password" required placeholder="Mật khẩu hiện tại" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
          <input type="password" required placeholder="Mật khẩu mới (tối thiểu 8 ký tự)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>
        <button type="submit" className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-slate-800 hover:bg-slate-50">
          Cập nhật mật khẩu
        </button>
      </form>
    </div>
  );
};