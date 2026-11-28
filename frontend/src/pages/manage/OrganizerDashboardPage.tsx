import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, CheckCircle2, Ban, ExternalLink, Pencil, Megaphone } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import { SendAnnouncementModal } from "../../components/SendAnnouncementModal";

interface ManagedEvent {
  id: string;
  title: string;
  status: string;
  start_time: string;
  capacity?: number | null;
  total_registrations: number;
  confirmed_registrations: number;
  pending_approvals: number;
  checked_in_count: number;
}

export const OrganizerDashboardPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState(memberships[0]?.community_id || "");
  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announceEvent, setAnnounceEvent] = useState<{ id: string; title: string } | null>(null);

  const fetchManaged = async () => {
    if (!communityId) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get(`/communities/${communityId}/events/manage`);
      setEvents(data.events || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || `Lỗi API (${err?.response?.status || "Network"})`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!communityId && memberships.length > 0) {
      setCommunityId(memberships[0].community_id);
    }
  }, [memberships, communityId]);

  useEffect(() => {
    if (communityId) {
      fetchManaged();
    }
  }, [communityId]);

  const changeStatus = async (eventId: string, status: "published" | "cancelled") => {
    const label = status === "published" ? "xuất bản" : "hủy";
    if (!window.confirm(`Bạn chắc chắn muốn ${label} sự kiện này?`)) return;
    try {
      await api.patch(`/events/${eventId}/status`, { status });
      fetchManaged();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Cập nhật trạng thái thất bại");
    }
  };

  const totalRegs = events.reduce((sum, e) => sum + e.confirmed_registrations, 0);
  const totalPending = events.reduce((sum, e) => sum + e.pending_approvals, 0);
  const totalCheckins = events.reduce((sum, e) => sum + e.checked_in_count, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bảng điều khiển Tổ chức</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Theo dõi sự kiện nháp, đang mở, lượt đăng ký và tiến độ check-in.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {memberships.length > 0 && (
            <select
              value={communityId}
              onChange={(e) => setCommunityId(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              {memberships.map((m) => (
                <option key={m.community_id} value={m.community_id}>
                  {m.community_name}
                </option>
              ))}
            </select>
          )}
          <Link
            to="/manage/events/create"
            className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tạo sự kiện
          </Link>
        </div>
      </div>

      {/* Quick KPIs */}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#E63946] text-sm">
          {error}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
          <div className="text-xs text-[#64748B]">Tổng sự kiện</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{events.length}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
          <div className="text-xs text-[#64748B]">Đăng ký xác nhận</div>
          <div className="text-2xl font-bold text-[#2563EB] mt-1">{totalRegs}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
          <div className="text-xs text-[#64748B]">Đang chờ duyệt</div>
          <div className="text-2xl font-bold text-[#F59E0B] mt-1">{totalPending}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
          <div className="text-xs text-[#64748B]">Đã check-in</div>
          <div className="text-2xl font-bold text-[#10B981] mt-1">{totalCheckins}</div>
        </div>
      </div>

      {/* Events Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                <th className="py-3.5 px-4">Sự kiện</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4">Đăng ký / Check-in</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[#64748B]">
                    Đang tải...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[#64748B]">
                    Chưa có sự kiện nào trong cộng đồng này.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{ev.title}</div>
                      <div className="text-xs text-[#64748B]">
                        {new Date(ev.start_time).toLocaleString("vi-VN")}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          ev.status === "published"
                            ? "bg-emerald-50 text-[#10B981]"
                            : ev.status === "draft"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-red-50 text-[#E63946]"
                        }`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">
                      {ev.confirmed_registrations} / {ev.capacity ?? "∞"} đăng ký •{" "}
                      <span className="text-[#10B981] font-semibold">
                        {ev.checked_in_count} check-in
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <Link
                        to={`/events/${ev.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium hover:bg-slate-100"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Xem
                      </Link>
                      <Link
                        to={`/manage/events/${ev.id}/edit`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium hover:bg-slate-100"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Sửa
                      </Link>
                      <button
                        type="button"
                        onClick={() => setAnnounceEvent({ id: ev.id, title: ev.title })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 text-[#2563EB] hover:bg-blue-50 text-xs font-medium"
                      >
                        <Megaphone className="w-3.5 h-3.5" /> Thông báo
                      </button>
                      {ev.status === "draft" && (
                        <button
                          onClick={() => changeStatus(ev.id, "published")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-medium"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Xuất bản
                        </button>
                      )}
                      {ev.status === "published" && (
                        <button
                          onClick={() => changeStatus(ev.id, "cancelled")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-[#E63946] text-xs font-medium hover:bg-red-50"
                        >
                          <Ban className="w-3.5 h-3.5" /> Hủy
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Gửi thông báo sự kiện */}
      {announceEvent && (
        <SendAnnouncementModal
          eventId={announceEvent.id}
          eventTitle={announceEvent.title}
          onClose={() => setAnnounceEvent(null)}
        />
      )}
    </div>
  );
};