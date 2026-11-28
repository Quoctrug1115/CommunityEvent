import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Calendar, MapPin, QrCode, X, XCircle } from "lucide-react";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import { TicketDownloadCard } from "../components/TicketDownloadCard";
import type { MyEventItem } from "../types/registration";

export const MyEventsPage: React.FC = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<MyEventItem[]>([]);
  const [tab, setTab] = useState<"upcoming" | "pending" | "completed" | "cancelled">("upcoming");
  const [loading, setLoading] = useState(true);
  const [activeTicket, setActiveTicket] = useState<MyEventItem | null>(null);

  const fetchMyEvents = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/me/events");
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyEvents();
  }, []);

  const handleCancel = async (regId: string) => {
    if (!window.confirm("Bạn chắc chắn muốn hủy đăng ký sự kiện này? Vé QR sẽ bị vô hiệu hóa.")) return;
    try {
      await api.post(`/registrations/${regId}/cancel`, { reason: "Người dùng tự hủy" });
      fetchMyEvents();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Hủy đăng ký thất bại");
    }
  };

  const now = new Date();
  const filtered = items.filter((item) => {
    if (tab === "cancelled") return item.registration_status === "cancelled" || item.registration_status === "rejected";
    if (tab === "pending") return item.registration_status === "pending_approval" || item.registration_status === "waitlisted";
    if (tab === "completed") return item.registration_status === "confirmed" && new Date(item.end_time) < now;
    return item.registration_status === "confirmed" && new Date(item.end_time) >= now;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sự kiện & Vé của tôi</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Quản lý các sự kiện đã đăng ký và xuất trình mã QR khi check-in.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        {(
          [
            { id: "upcoming", label: "Sắp tới" },
            { id: "pending", label: "Chờ duyệt / Waitlist" },
            { id: "completed", label: "Đã kết thúc" },
            { id: "cancelled", label: "Đã hủy" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${
              tab === t.id
                ? "bg-[#2563EB] text-white border-[#2563EB]"
                : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="py-12 text-center text-[#64748B]">Đang tải danh sách...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center text-[#64748B]">
          Không có sự kiện nào trong mục này.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div
              key={item.registration_id}
              className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#64748B]">{item.registration_reference}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      item.ticket_status === "checked_in"
                        ? "bg-blue-50 text-[#2563EB]"
                        : item.registration_status === "confirmed"
                        ? "bg-emerald-50 text-[#10B981]"
                        : item.registration_status === "cancelled"
                        ? "bg-red-50 text-[#E63946]"
                        : "bg-amber-50 text-[#F59E0B]"
                    }`}
                  >
                    {item.ticket_status === "checked_in" ? "Đã check-in" : item.registration_status}
                  </span>
                </div>

                <Link
                  to={`/events/${item.event_id}`}
                  className="block text-base font-bold text-slate-900 mt-2 hover:text-[#2563EB]"
                >
                  {item.event_title}
                </Link>

                <div className="mt-2 space-y-1 text-xs text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(item.start_time).toLocaleString("vi-VN")}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {item.venue_name || "Trực tuyến"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#E2E8F0]">
                {item.qr_payload && item.registration_status === "confirmed" && (
                  <button
                    onClick={() => setActiveTicket(item)}
                    className="flex-1 h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <QrCode className="w-4 h-4" /> Xem vé QR
                  </button>
                )}
                {item.registration_status !== "cancelled" && item.ticket_status !== "checked_in" && (
                  <button
                    onClick={() => handleCancel(item.registration_id)}
                    className="h-10 px-3 rounded-xl border border-red-200 text-[#E63946] hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <XCircle className="w-4 h-4" /> Hủy
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Vé Điện Tử QR + Tải PNG / PDF */}
      {activeTicket && activeTicket.qr_payload && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl relative">
            <button
              onClick={() => setActiveTicket(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-slate-100 z-10"
            >
              <X className="w-5 h-5 text-slate-500" />
            </button>

            <div className="pt-2">
              <TicketDownloadCard
                ticket_reference={activeTicket.ticket_reference || activeTicket.registration_reference}
                event_title={activeTicket.event_title}
                start_time={activeTicket.start_time}
                venue_name={activeTicket.venue_name}
                attendee_name={user?.full_name || ""}
                status={activeTicket.ticket_status === "checked_in" ? "ĐÃ CHECK-IN" : "VÉ HỢP LỆ"}
                qrElement={<QRCodeSVG value={activeTicket.qr_payload} size={180} level="M" />}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};