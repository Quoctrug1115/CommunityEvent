import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Ticket, CalendarPlus, QrCode, Calendar, MapPin, ArrowRight } from "lucide-react";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import type { EventCardItem } from "../types/event";
import type { MyEventItem } from "../types/registration";

export const HomeDashboardPage: React.FC = () => {
  const { user, memberships } = useAuth();
  const [featuredEvents, setFeaturedEvents] = useState<EventCardItem[]>([]);
  const [myUpcoming, setMyUpcoming] = useState<MyEventItem[]>([]);
  const [loading, setLoading] = useState(true);

  const canManage =
    user?.is_super_admin ||
    memberships.some((m) => ["community_admin", "event_organizer"].includes(m.role_code));
  const canCheckin =
    canManage || memberships.some((m) => m.role_code === "volunteer");

  useEffect(() => {
    Promise.all([api.get("/events", { params: { sort: "date_asc" } }), api.get("/me/events")])
      .then(([evRes, myRes]) => {
        setFeaturedEvents((evRes.data.events || []).slice(0, 6));
        const upcoming = (myRes.data.items || []).filter(
          (i: MyEventItem) => i.registration_status === "confirmed" && new Date(i.end_time) >= new Date()
        );
        setMyUpcoming(upcoming.slice(0, 3));
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-8">
      {/* Greeting Banner */}
      <div className="bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] rounded-2xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Xin chào, {user?.full_name}!</h1>
          <p className="text-sm text-blue-100 mt-1">
            Khám phá sự kiện cộng đồng mới nhất hoặc quản lý vé tham dự của bạn.
          </p>
        </div>
        <Link
          to="/explore"
          className="h-11 px-5 rounded-xl bg-white text-[#2563EB] text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          Khám phá ngay <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link to="/explore" className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:border-[#2563EB] transition flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center"><Compass className="w-5 h-5" /></div>
          <span className="text-sm font-semibold text-slate-800">Khám phá</span>
        </Link>
        <Link to="/my-events" className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:border-[#2563EB] transition flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center"><Ticket className="w-5 h-5" /></div>
          <span className="text-sm font-semibold text-slate-800">Vé của tôi</span>
        </Link>
        {canManage && (
          <Link to="/manage/events/create" className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:border-[#2563EB] transition flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#F59E0B] flex items-center justify-center"><CalendarPlus className="w-5 h-5" /></div>
            <span className="text-sm font-semibold text-slate-800">Tạo sự kiện</span>
          </Link>
        )}
        {canCheckin && (
          <Link to="/manage/checkin" className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:border-[#2563EB] transition flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0EA5E9] flex items-center justify-center"><QrCode className="w-5 h-5" /></div>
            <span className="text-sm font-semibold text-slate-800">Quét QR</span>
          </Link>
        )}
      </div>

      {/* Sự kiện sắp tới của tôi */}
      {myUpcoming.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Sự kiện sắp tới của bạn</h2>
            <Link to="/my-events" className="text-xs font-semibold text-[#2563EB] hover:underline">Xem tất cả</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {myUpcoming.map((item) => (
              <Link key={item.registration_id} to={`/events/${item.event_id}`} className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:shadow-sm transition">
                <div className="text-xs font-semibold text-[#10B981]">Đã xác nhận • {item.ticket_reference}</div>
                <div className="font-bold text-slate-900 mt-1 line-clamp-1">{item.event_title}</div>
                <div className="text-xs text-[#64748B] mt-2 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> {new Date(item.start_time).toLocaleString("vi-VN")}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Sự kiện nổi bật / Đề xuất */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Sự kiện sắp diễn ra</h2>
          <Link to="/explore" className="text-xs font-semibold text-[#2563EB] hover:underline">Xem thêm →</Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => <div key={i} className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />)}
          </div>
        ) : featuredEvents.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#64748B]">
            Chưa có sự kiện nào được xuất bản.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {featuredEvents.map((ev) => (
              <Link key={ev.id} to={`/events/${ev.id}`} className="bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:shadow-md transition flex flex-col">
                <span className="text-xs font-semibold text-[#2563EB]">{ev.community_name}</span>
                <h3 className="font-bold text-slate-900 mt-1 line-clamp-2">{ev.title}</h3>
                <div className="mt-3 space-y-1 text-xs text-[#64748B]">
                  <div className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> {new Date(ev.start_time).toLocaleString("vi-VN")}</div>
                  <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {ev.venue_name || "Trực tuyến"}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};