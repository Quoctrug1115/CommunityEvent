import React, { useEffect, useState } from "react";
import { Save, Shield, User as UserIcon } from "lucide-react";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import { ImageUploadField } from "../components/ImageUploadField";

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth() as any;

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [theme, setTheme] = useState("light");
  const [emailNotifications, setEmailNotifications] = useState(true);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/profile")
      .then(({ data }) => {
        const p = data.profile || data.user || data;
        setFullName(p.full_name || user?.full_name || "");
        setPhone(p.phone || "");
        setBio(p.bio || "");
        setAvatarUrl(p.avatar_url || "");
        setTheme(p.theme || "light");
        setEmailNotifications(p.email_notifications ?? true);
      })
      .catch(() => {
        if (user) {
          setFullName(user.full_name || "");
          setAvatarUrl(user.avatar_url || "");
        }
      });
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    if (!fullName.trim()) {
      return setError("Họ tên không được để trống.");
    }

    setSaving(true);
    try {
      await api.put("/profile", {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl.trim() || null,
        theme,
        email_notifications: emailNotifications,
      });
      if (typeof refreshProfile === "function") {
        await refreshProfile();
      }
      setMessage("Đã cập nhật hồ sơ thành công.");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Cập nhật hồ sơ thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ & Cài đặt cá nhân</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Quản lý thông tin hiển thị, ảnh đại diện và tùy chọn thông báo.
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#E63946] text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <UserIcon className="w-4 h-4 text-[#2563EB]" /> Thông tin cá nhân
        </div>

        <ImageUploadField
          label="Ảnh đại diện (Avatar)"
          value={avatarUrl}
          onChange={setAvatarUrl}
          variant="avatar"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Họ và tên *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={user?.email || ""}
              disabled
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#64748B]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Số điện thoại</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09xx xxx xxx"
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Giao diện</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              <option value="light">Sáng (Light)</option>
              <option value="dark">Tối (Dark)</option>
              <option value="system">Theo hệ thống</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Giới thiệu ngắn (Bio)</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Chia sẻ một chút về bạn..."
            className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
          />
        </div>

        <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Shield className="w-4 h-4 text-[#2563EB]" /> Tùy chọn thông báo
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
            />
            Nhận email thông báo về vé sự kiện, phê duyệt đăng ký và lời mời cộng đồng
          </label>
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </form>
    </div>
  );
};