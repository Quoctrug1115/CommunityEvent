import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Calendar, MapPin, Bookmark, Users, Globe } from "lucide-react";
import { api } from "../api/axiosClient";
import type { EventCardItem, EventCategory } from "../types/event";

export const ExploreEventsPage: React.FC = () => {
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [events, setEvents] = useState<EventCardItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [format, setFormat] = useState<string>("");
  const [sort, setSort] = useState<string>("date_asc");

  useEffect(() => {
    api.get("/categories").then((res) => setCategories(res.data.categories || [])).catch(() => {});
  }, []);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/events", {
        params: {
          search: search || undefined,
          category_id: selectedCategory || undefined,
          format: format || undefined,
          sort,
        },
      });
      setEvents(data.events || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [selectedCategory, format, sort]);

  const toggleSave = async (e: React.MouseEvent, eventId: string) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/events/${eventId}/save`);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? { ...ev, is_saved: data.is_saved } : ev)));
    } catch {}
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Khám phá sự kiện</h1>
        <p className="text-sm text-[#64748B] mt-1">Tìm kiếm và đăng ký các hoạt động cộng đồng sắp diễn ra.</p>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchEvents();
            }}
            className="relative flex-1"
          >
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sự kiện, cộng đồng..."
              className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </form>

          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="">Tất cả hình thức</option>
            <option value="in_person">Trực tiếp (In-person)</option>
            <option value="online">Trực tuyến (Online)</option>
            <option value="hybrid">Kết hợp (Hybrid)</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="date_asc">Sắp diễn ra</option>
            <option value="popular">Phổ biến nhất</option>
            <option value="newest">Mới xuất bản</option>
          </select>
        </div>

        {/* Category Chips */}
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setSelectedCategory("")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
              selectedCategory === ""
                ? "bg-[#2563EB] text-white border-[#2563EB]"
                : "bg-[#F8FAFC] text-slate-600 border-[#E2E8F0] hover:bg-slate-100"
            }`}
          >
            Tất cả
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                selectedCategory === cat.id
                  ? "bg-[#2563EB] text-white border-[#2563EB]"
                  : "bg-[#F8FAFC] text-slate-600 border-[#E2E8F0] hover:bg-slate-100"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Events Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-12 text-center text-[#64748B]">
          Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => (
            <Link
              key={ev.id}
              to={`/events/${ev.id}`}
              className="group bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden hover:shadow-md transition flex flex-col"
            >
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                {ev.cover_image_url ? (
                  <img
                    src={ev.cover_image_url}
                    alt={ev.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#2563EB]/20 to-[#0EA5E9]/20 flex items-center justify-center text-[#2563EB] font-bold">
                    EventHub
                  </div>
                )}
                {ev.category_name && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/90 backdrop-blur text-xs font-semibold text-slate-800">
                    {ev.category_name}
                  </span>
                )}
                <button
                  onClick={(e) => toggleSave(e, ev.id)}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center hover:bg-white"
                >
                  <Bookmark
                    className={`w-4 h-4 ${ev.is_saved ? "fill-[#2563EB] text-[#2563EB]" : "text-slate-600"}`}
                  />
                </button>
              </div>

              <div className="p-4 flex-1 flex flex-col">
                <div className="text-xs font-medium text-[#2563EB]">{ev.community_name}</div>
                <h2 className="text-base font-bold text-slate-900 mt-1 line-clamp-2 group-hover:text-[#2563EB]">
                  {ev.title}
                </h2>
                <div className="mt-3 space-y-1.5 text-xs text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    {new Date(ev.start_time).toLocaleString("vi-VN")}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ev.format === "online" ? (
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{ev.venue_name || (ev.format === "online" ? "Sự kiện trực tuyến" : "Đang cập nhật")}</span>
                  </div>
                </div>

                <div className="mt-auto pt-4 flex items-center justify-between text-xs border-t border-[#E2E8F0] mt-4">
                  <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                    <Users className="w-3.5 h-3.5" />
                    {ev.registered_count}
                    {ev.capacity ? ` / ${ev.capacity}` : ""} đã đăng ký
                  </span>
                  <span className="text-[#2563EB] font-semibold">Xem chi tiết →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};