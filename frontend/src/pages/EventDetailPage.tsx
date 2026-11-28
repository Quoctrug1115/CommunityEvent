import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Calendar, MapPin, Users, Bookmark, Share2, ArrowLeft, Clock, Globe } from "lucide-react";
import { api } from "../api/axiosClient";
import type { EventAgendaItem, EventSpeaker } from "../types/event";
import { EventFeedbackSection } from "../components/EventFeedbackSection";

export const EventDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<any>(null);
  const [agenda, setAgenda] = useState<EventAgendaItem[]>([]);
  const [speakers, setSpeakers] = useState<EventSpeaker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!eventId) return;
    api
      .get(`/events/${eventId}`)
      .then((res) => {
        setEvent(res.data.event);
        setAgenda(res.data.agenda || []);
        setSpeakers(res.data.speakers || []);
      })
      .catch((err) => setError(err?.response?.data?.message || "Không thể tải thông tin sự kiện"))
      .finally(() => setLoading(false));
  }, [eventId]);

  const toggleSave = async () => {
    if (!eventId) return;
    const { data } = await api.post(`/events/${eventId}/save`);
    setEvent((prev: any) => ({ ...prev, is_saved: data.is_saved }));
  };

  const handleRegister = async () => {
  if (!eventId) return;
  try {
    const { data } = await api.post(`/events/${eventId}/register`, { agreed_to_terms: true });
    alert(data.message);
    setEvent((prev: any) => ({ ...prev, my_registration_status: data.status }));
  } catch (err: any) {
    alert(err?.response?.data?.message || "Đăng ký thất bại");
  }
};

  if (loading) return <div className="py-12 text-center text-[#64748B]">Đang tải chi tiết sự kiện...</div>;
  if (error || !event) return <div className="p-6 bg-red-50 text-[#E63946] rounded-2xl">{error || "Không tìm thấy sự kiện"}</div>;

  const isFull = event.capacity !== null && event.remaining_seats === 0;

  return (
    <div className="space-y-6">
      <Link to="/explore" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" /> Quay lại Khám phá
      </Link>

      {/* Hero Cover */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="h-64 sm:h-80 bg-slate-100 relative">
          {event.cover_image_url ? (
            <img src={event.cover_image_url} alt={event.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] flex items-center justify-center text-white text-2xl font-bold">
              {event.title}
            </div>
          )}
        </div>

        <div className="p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {event.category_name && (
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB]">{event.category_name}</span>
              )}
              <span className="text-[#64748B]">Tổ chức bởi {event.community_name}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{event.title}</h1>
            {event.short_description && <p className="text-slate-600 text-sm">{event.short_description}</p>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={toggleSave}
              className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50"
            >
              <Bookmark className={`w-4 h-4 ${event.is_saved ? "fill-[#2563EB] text-[#2563EB]" : ""}`} />
              {event.is_saved ? "Đã lưu" : "Lưu"}
            </button>
            <button
              onClick={() => navigator.clipboard.writeText(window.location.href)}
              className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50"
            >
              <Share2 className="w-4 h-4" /> Chia sẻ
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Mô tả chi tiết */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Giới thiệu sự kiện</h2>
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {event.full_description || "Chưa có mô tả chi tiết."}
            </p>
          </div>

          {/* Lịch trình (Agenda) */}
          {agenda.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Lịch trình (Agenda)</h2>
              <EventFeedbackSection eventId={event.id} endTime={event.end_time} />
              <div className="space-y-4">
                {agenda.map((item) => (
                  <div key={item.id} className="flex gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-xs font-semibold text-[#2563EB] whitespace-nowrap flex items-center gap-1 self-start">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(item.start_time).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{item.title}</div>
                      {item.location_or_room && <div className="text-xs text-[#64748B] mt-0.5">Phòng: {item.location_or_room}</div>}
                      {item.description && <p className="text-xs text-slate-600 mt-1">{item.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Diễn giả */}
          {speakers.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Diễn giả & Khách mời</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {speakers.map((sp) => (
                  <div key={sp.id} className="p-4 rounded-xl border border-[#E2E8F0] flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#2563EB]/10 text-[#2563EB] font-bold flex items-center justify-center shrink-0">
                      {sp.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{sp.name}</div>
                      {sp.role_title && <div className="text-xs text-[#2563EB]">{sp.role_title}</div>}
                      {sp.bio && <p className="text-xs text-[#64748B] mt-1">{sp.bio}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Đăng ký */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4 sticky top-24">
            <div className="space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">Thời gian</div>
                  <div className="text-xs text-[#64748B]">
                    {new Date(event.start_time).toLocaleString("vi-VN")} —{" "}
                    {new Date(event.end_time).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                {event.format === "online" ? (
                  <Globe className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                ) : (
                  <MapPin className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="font-semibold">{event.venue_name || "Trực tuyến"}</div>
                  {event.venue_address && <div className="text-xs text-[#64748B]">{event.venue_address}</div>}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">Sức chứa</div>
                  <div className="text-xs text-[#64748B]">
                    {event.registered_count} đã đăng ký
                    {event.capacity ? ` • Còn ${event.remaining_seats} chỗ` : " • Không giới hạn"}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E2E8F0]">
              {event.my_registration_status ? (
                <div className="w-full h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-[#10B981] text-sm font-semibold flex items-center justify-center">
                  Trạng thái: {event.my_registration_status}
                </div>
              ) : isFull && !event.waitlist_enabled ? (
                <button disabled className="w-full h-12 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold">
                  Đã hết chỗ
                </button>
              ) : (
                <button
                    onClick={handleRegister}
                    className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition"
                >
                    {isFull ? "Tham gia danh sách chờ" : "Đăng ký tham gia"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};