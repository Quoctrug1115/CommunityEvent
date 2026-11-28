import React, { useEffect, useState } from "react";
import { Search, CheckCircle2, XCircle, ArrowUpCircle, Download } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";

interface ManagedEventOption {
  id: string;
  title: string;
}

interface ParticipantItem {
  registration_id: string;
  registration_reference: string;
  event_id: string;
  event_title: string;
  community_id: string;
  community_name: string;
  attendee_full_name: string;
  attendee_email: string;
  attendee_phone?: string | null;
  status: "pending_approval" | "confirmed" | "waitlisted" | "rejected" | "cancelled";
  waitlist_position?: number | null;
  ticket_reference?: string | null;
  ticket_status?: string | null;
  checked_in_at?: string | null;
  created_at: string;
}

const STATUS_TABS = [
  { id: "", label: "Tất cả" },
  { id: "pending_approval", label: "Chờ duyệt" },
  { id: "confirmed", label: "Đã xác nhận" },
  { id: "waitlisted", label: "Danh sách chờ" },
  { id: "rejected", label: "Đã từ chối" },
  { id: "cancelled", label: "Đã hủy" },
];

export const ParticipantsPage: React.FC = () => {
  const { memberships } = useAuth();

  // Mặc định rỗng = hiển thị tất cả
  const [communityId, setCommunityId] = useState("");
  const [events, setEvents] = useState<ManagedEventOption[]>([]);
  const [eventId, setEventId] = useState("");

  const [participants, setParticipants] = useState<ParticipantItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  // Khi chọn 1 cộng đồng cụ thể thì tải danh sách sự kiện của cộng đồng đó
  useEffect(() => {
    setEventId("");
    if (!communityId) {
      setEvents([]);
      return;
    }
    api
      .get(`/communities/${communityId}/events/manage`)
      .then((res) => setEvents(res.data.events || []))
      .catch(() => setEvents([]));
  }, [communityId]);

  const fetchParticipants = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/manage/participants", {
        params: {
          community_id: communityId || undefined,
          event_id: eventId || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
        },
      });
      setParticipants(data.participants || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParticipants();
  }, [communityId, eventId, statusFilter]);

  const handleDecision = async (
    targetEventId: string,
    regId: string,
    action: "approve" | "reject" | "promote_waitlist"
  ) => {
    let reason: string | undefined;
    if (action === "reject") {
      const input = window.prompt("Nhập lý do từ chối (tùy chọn):");
      if (input === null) return;
      reason = input;
    }

    try {
      const { data } = await api.post(`/events/${targetEventId}/registrations/${regId}/decision`, {
        action,
        reason,
      });
      alert(data.message);
      fetchParticipants();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Thao tác thất bại");
    }
  };

  const exportCsv = () => {
    const header = "Cong dong,Su kien,Ma dang ky,Ho ten,Email,Trang thai,Ma ve,Check-in\n";
    const rows = participants
      .map(
        (p) =>
          `"${p.community_name}","${p.event_title}",${p.registration_reference},"${p.attendee_full_name}",${p.attendee_email},${p.status},${p.ticket_reference || ""},${p.checked_in_at ? "Da check-in" : "Chua"}`
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `participants-${eventId ? eventId.slice(0, 8) : "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Người tham gia</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Phê duyệt đăng ký, quản lý danh sách chờ và theo dõi trạng thái vé QR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={communityId}
            onChange={(e) => setCommunityId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="">Tất cả cộng đồng</option>
            {memberships.map((m) => (
              <option key={m.community_id} value={m.community_id}>
                {m.community_name}
              </option>
            ))}
          </select>

          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            disabled={!communityId}
            className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium max-w-xs disabled:opacity-60"
          >
            <option value="">
              {communityId ? "Tất cả sự kiện trong cộng đồng" : "Tất cả sự kiện"}
            </option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          <button
            onClick={exportCsv}
            disabled={participants.length === 0}
            className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Xuất CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchParticipants();
          }}
          className="relative"
        >
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo họ tên, email, tên sự kiện, mã đăng ký hoặc mã vé..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm"
          />
        </form>

        <div className="flex gap-2 flex-wrap">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                statusFilter === t.id
                  ? "bg-[#2563EB] text-white border-[#2563EB]"
                  : "bg-[#F8FAFC] text-slate-600 border-[#E2E8F0] hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                <th className="py-3.5 px-4">Người tham gia</th>
                <th className="py-3.5 px-4">Sự kiện / Cộng đồng</th>
                <th className="py-3.5 px-4">Mã đăng ký / Vé</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">
                    Đang tải danh sách...
                  </td>
                </tr>
              ) : participants.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">
                    Không có người tham gia nào.
                  </td>
                </tr>
              ) : (
                participants.map((p) => (
                  <tr key={p.registration_id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{p.attendee_full_name}</div>
                      <div className="text-xs text-[#64748B]">{p.attendee_email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-800">{p.event_title}</div>
                      <div className="text-xs text-[#64748B]">{p.community_name}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs">
                      <div className="text-slate-700">{p.registration_reference}</div>
                      {p.ticket_reference && (
                        <div className="text-[#2563EB] font-semibold">{p.ticket_reference}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          p.ticket_status === "checked_in"
                            ? "bg-blue-50 text-[#2563EB]"
                            : p.status === "confirmed"
                            ? "bg-emerald-50 text-[#10B981]"
                            : p.status === "pending_approval" || p.status === "waitlisted"
                            ? "bg-amber-50 text-[#F59E0B]"
                            : "bg-red-50 text-[#E63946]"
                        }`}
                      >
                        {p.ticket_status === "checked_in"
                          ? "Đã check-in"
                          : p.status === "waitlisted" && p.waitlist_position
                          ? `Waitlist #${p.waitlist_position}`
                          : p.status === "confirmed"
                          ? "Đã xác nhận"
                          : p.status === "pending_approval"
                          ? "Chờ duyệt"
                          : p.status === "rejected"
                          ? "Đã từ chối"
                          : "Đã hủy"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      {p.status === "pending_approval" && (
                        <>
                          <button
                            onClick={() => handleDecision(p.event_id, p.registration_id, "approve")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-medium"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Duyệt
                          </button>
                          <button
                            onClick={() => handleDecision(p.event_id, p.registration_id, "reject")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-[#E63946] hover:bg-red-50 text-xs font-medium"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Từ chối
                          </button>
                        </>
                      )}
                      {p.status === "waitlisted" && (
                        <button
                          onClick={() =>
                            handleDecision(p.event_id, p.registration_id, "promote_waitlist")
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" /> Đẩy lên chính thức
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
    </div>
  );
};