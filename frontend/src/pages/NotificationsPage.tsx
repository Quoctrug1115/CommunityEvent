import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Calendar,
  Ticket,
  Users,
  ClipboardList,
  ShieldAlert,
  CheckCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { api } from "../api/axiosClient";
import type { NotificationItem, NotificationPreferences } from "../types/notification";

const CATEGORIES = [
  { id: "", label: "Tất cả" },
  { id: "events", label: "Sự kiện" },
  { id: "registrations", label: "Đăng ký & Vé" },
  { id: "team_invitations", label: "Nhóm & Lời mời" },
  { id: "tasks", label: "Nhiệm vụ" },
  { id: "security", label: "Bảo mật" },
];

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [category, setCategory] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  // Modal Cài đặt thông báo
  const [openPrefs, setOpenPrefs] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/notifications", {
        params: { category: category || undefined, unread_only: unreadOnly || undefined },
      });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [category, unreadOnly]);

  const handleOpenNotification = async (item: NotificationItem) => {
    if (!item.is_read) {
      await api.patch(`/notifications/${item.id}/read`).catch(() => {});
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (item.action_route) {
      navigate(item.action_route);
    }
  };

  const handleMarkAllRead = async () => {
    await api.patch("/notifications/read-all");
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const openPreferencesModal = async () => {
    setOpenPrefs(true);
    try {
      const { data } = await api.get("/notifications/preferences");
      setPrefs(data.preferences);
    } catch {}
  };

  const savePreferences = async () => {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      await api.put("/notifications/preferences", prefs);
      setOpenPrefs(false);
    } finally {
      setSavingPrefs(false);
    }
  };

  const renderIcon = (cat: string) => {
    switch (cat) {
      case "events":
        return <Calendar className="w-5 h-5 text-[#2563EB]" />;
      case "registrations":
        return <Ticket className="w-5 h-5 text-[#10B981]" />;
      case "team_invitations":
        return <Users className="w-5 h-5 text-[#0EA5E9]" />;
      case "tasks":
        return <ClipboardList className="w-5 h-5 text-[#F59E0B]" />;
      case "security":
        return <ShieldAlert className="w-5 h-5 text-[#E63946]" />;
      default:
        return <Bell className="w-5 h-5 text-[#64748B]" />;
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            Trung tâm thông báo
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#2563EB] text-white text-xs font-semibold">
                {unreadCount} mới
              </span>
            )}
          </h1>
          <p className="text-sm text-[#64748B] mt-1">Cập nhật sự kiện, trạng thái đăng ký, lời mời và cảnh báo bảo mật.</p>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4 text-[#2563EB]" /> Đọc tất cả
            </button>
          )}
          <button
            onClick={openPreferencesModal}
            className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-4 h-4" /> Cài đặt
          </button>
        </div>
      </div>

      {/* Category Filter + Unread Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 flex-wrap">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                category === c.id
                  ? "bg-[#2563EB] text-white border-[#2563EB]"
                  : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
            className="rounded border-[#E2E8F0]"
          />
          Chỉ hiện chưa đọc
        </label>
      </div>

      {/* Notification List */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0] overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-[#64748B]">Đang tải thông báo...</div>
        ) : notifications.length === 0 ? (
          <div className="py-14 text-center">
            <Bell className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm text-[#64748B] mt-3">Không có thông báo nào trong mục này.</p>
          </div>
        ) : (
          notifications.map((item) => (
            <div
              key={item.id}
              onClick={() => handleOpenNotification(item)}
              className={`p-4 flex items-start gap-4 cursor-pointer transition hover:bg-slate-50 ${
                !item.is_read ? "bg-blue-50/40" : "bg-white"
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                {renderIcon(item.category)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`text-sm ${!item.is_read ? "font-bold text-slate-900" : "font-semibold text-slate-700"}`}>
                    {item.title}
                  </h3>
                  <span className="text-xs text-[#64748B] whitespace-nowrap">
                    {new Date(item.created_at).toLocaleString("vi-VN")}
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-0.5">{item.description}</p>
              </div>
              {!item.is_read && <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] mt-1.5 shrink-0" />}
            </div>
          ))
        )}
      </div>

      {/* Modal Notification Preferences */}
      {openPrefs && prefs && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Cài đặt thông báo</h2>
              <button onClick={() => setOpenPrefs(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase text-[#64748B]">Kênh nhận thông báo</div>
              {(
                [
                  { key: "channel_in_app", label: "Thông báo trong ứng dụng (In-app)" },
                  { key: "channel_push", label: "Thông báo đẩy (Push)" },
                  { key: "channel_email", label: "Email" },
                ] as const
              ).map((c) => (
                <label key={c.key} className="flex items-center justify-between text-sm text-slate-700">
                  <span>{c.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[c.key]}
                    onChange={(e) => setPrefs({ ...prefs, [c.key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>

            <div className="space-y-3 pt-3 border-t border-[#E2E8F0]">
              <div className="text-xs font-semibold uppercase text-[#64748B]">Loại thông báo</div>
              {(
                [
                  { key: "pref_event_reminders", label: "Nhắc lịch sự kiện" },
                  { key: "pref_registration_updates", label: "Cập nhật đăng ký & phê duyệt" },
                  { key: "pref_invitations", label: "Lời mời tham gia cộng đồng/sự kiện" },
                  { key: "pref_volunteer_tasks", label: "Nhiệm vụ tình nguyện viên" },
                  { key: "pref_announcements", label: "Thông báo chung từ cộng đồng" },
                ] as const
              ).map((p) => (
                <label key={p.key} className="flex items-center justify-between text-sm text-slate-700">
                  <span>{p.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[p.key]}
                    onChange={(e) => setPrefs({ ...prefs, [p.key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
              <button
                onClick={() => setOpenPrefs(false)}
                className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                onClick={savePreferences}
                disabled={savingPrefs}
                className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
              >
                {savingPrefs ? "Đang lưu..." : "Lưu cài đặt"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};