import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Plus, Trash2, Save, ArrowLeft, Clock } from "lucide-react";
import { api } from "../../api/axiosClient";
import { ImageUploadField } from "../../components/ImageUploadField";
import type { EventCategory, EventFormat, EventVisibility } from "../../types/event";

function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface AgendaDraft {
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  speaker_name: string;
}

export const EditEventPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [fullDesc, setFullDesc] = useState("");
  const [coverUrl, setCoverUrl] = useState("");

  const [format, setFormat] = useState<EventFormat>("in_person");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [onlineUrl, setOnlineUrl] = useState("");

  const [capacity, setCapacity] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [visibility, setVisibility] = useState<EventVisibility>("public");

  const [agendaItems, setAgendaItems] = useState<AgendaDraft[]>([]);
  const [speakers, setSpeakers] = useState<{ name: string; role_title: string }[]>([]);

  useEffect(() => {
    api.get("/categories").then((res) => setCategories(res.data.categories || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .get(`/events/${id}`)
      .then(({ data }) => {
        const ev = data.event || data;
        setTitle(ev.title || "");
        setCategoryId(ev.category_id || "");
        setShortDesc(ev.short_description || "");
        setFullDesc(ev.full_description || "");
        setCoverUrl(ev.cover_image_url || "");
        setFormat(ev.format || "in_person");
        setStartTime(toLocalInput(ev.start_time));
        setEndTime(toLocalInput(ev.end_time));
        setVenueName(ev.venue_name || "");
        setVenueAddress(ev.venue_address || "");
        setOnlineUrl(ev.online_meeting_url || "");
        setCapacity(ev.capacity != null ? String(ev.capacity) : "");
        setRequiresApproval(Boolean(ev.requires_approval));
        setWaitlistEnabled(Boolean(ev.waitlist_enabled));
        setVisibility(ev.visibility || "public");

        const rawAgenda = data.agenda || ev.agenda || [];
        setAgendaItems(
          rawAgenda.map((a: any) => ({
            title: a.title || "",
            description: a.description || "",
            start_time: toLocalInput(a.start_time),
            end_time: toLocalInput(a.end_time),
            speaker_name: a.speaker_name || "",
          }))
        );

        const rawSpeakers = data.speakers || ev.speakers || [];
        setSpeakers(
          rawSpeakers.map((s: any) => ({
            name: s.name || "",
            role_title: s.role_title || "",
          }))
        );
      })
      .catch(() => setError("Không thể tải thông tin sự kiện."))
      .finally(() => setLoading(false));
  }, [id]);

  const addAgendaRow = () => {
    setAgendaItems((prev) => [
      ...prev,
      {
        title: "",
        description: "",
        start_time: startTime,
        end_time: endTime,
        speaker_name: "",
      },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !startTime || !endTime) {
      return setError("Vui lòng nhập đầy đủ tên sự kiện và thời gian.");
    }
    const sDate = new Date(startTime);
    const eDate = new Date(endTime);
    if (eDate <= sDate) {
      return setError("Thời gian kết thúc phải sau thời gian bắt đầu.");
    }

    setSaving(true);
    try {
      await api.put(`/events/${id}`, {
        category_id: categoryId || null,
        title: title.trim(),
        short_description: shortDesc.trim() || null,
        full_description: fullDesc.trim() || null,
        cover_image_url: coverUrl.trim() || null,
        format,
        venue_name: venueName.trim() || null,
        venue_address: venueAddress.trim() || null,
        online_meeting_url: onlineUrl.trim() || null,
        start_time: sDate.toISOString(),
        end_time: eDate.toISOString(),
        capacity: capacity ? Number(capacity) : null,
        requires_approval: requiresApproval,
        waitlist_enabled: waitlistEnabled,
        visibility,
        agenda_items: agendaItems
          .filter((a) => a.title.trim() && a.start_time && a.end_time)
          .map((a) => ({
            title: a.title.trim(),
            description: a.description.trim() || null,
            start_time: new Date(a.start_time).toISOString(),
            end_time: new Date(a.end_time).toISOString(),
            speaker_name: a.speaker_name.trim() || null,
          })),
        speakers: speakers
          .filter((s) => s.name.trim())
          .map((s) => ({
            name: s.name.trim(),
            role_title: s.role_title.trim() || null,
          })),
      });
      navigate(`/events/${id}`);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Lưu thay đổi thất bại.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#64748B]">Đang tải dữ liệu sự kiện...</div>;
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4 text-slate-700" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Chỉnh sửa Sự kiện & Lịch trình</h1>
            <p className="text-sm text-[#64748B]">
              Cập nhật thông tin, ảnh bìa, thời gian, các phiên agenda và diễn giả.
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#E63946] text-sm">
          {error}
        </div>
      )}

      {/* 1. Thông tin cơ bản & Thời gian */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">1. Thông tin chung & Địa điểm</h2>

        <ImageUploadField
          label="Ảnh bìa sự kiện"
          value={coverUrl}
          onChange={setCoverUrl}
          variant="cover"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên sự kiện *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Danh mục</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              <option value="">-- Chọn danh mục --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Hình thức</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as EventFormat)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              <option value="in_person">Trực tiếp (In-person)</option>
              <option value="online">Trực tuyến (Online)</option>
              <option value="hybrid">Kết hợp (Hybrid)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bắt đầu *</label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Kết thúc *</label>
            <input
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          {format !== "online" && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tên địa điểm</label>
                <input
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Địa chỉ chi tiết</label>
                <input
                  value={venueAddress}
                  onChange={(e) => setVenueAddress(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
            </>
          )}
          {format !== "in_person" && (
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Link họp trực tuyến
              </label>
              <input
                value={onlineUrl}
                onChange={(e) => setOnlineUrl(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả ngắn</label>
            <input
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả chi tiết</label>
            <textarea
              rows={3}
              value={fullDesc}
              onChange={(e) => setFullDesc(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Sức chứa tối đa</label>
            <input
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phạm vi hiển thị</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as EventVisibility)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              <option value="public">Công khai (Public)</option>
              <option value="community_only">Chỉ thành viên cộng đồng</option>
              <option value="private_invite_only">Riêng tư / Chỉ qua lời mời</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-6 pt-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={requiresApproval}
              onChange={(e) => setRequiresApproval(e.target.checked)}
            />
            Yêu cầu duyệt đăng ký
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={waitlistEnabled}
              onChange={(e) => setWaitlistEnabled(e.target.checked)}
            />
            Bật danh sách chờ (Waitlist)
          </label>
        </div>
      </div>

      {/* 2. Lịch trình (Agenda) */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-slate-900">2. Lịch trình chi tiết (Agenda)</h2>
          </div>
          <button
            type="button"
            onClick={addAgendaRow}
            className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm phiên lịch trình
          </button>
        </div>

        {agendaItems.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            Chưa có phiên lịch trình nào. Bấm "Thêm phiên lịch trình" để tạo.
          </p>
        ) : (
          <div className="space-y-3">
            {agendaItems.map((item, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    placeholder="Tên phiên (VD: Khai mạc & Keynote)"
                    value={item.title}
                    onChange={(e) =>
                      setAgendaItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    className="flex-1 h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium"
                  />
                  <input
                    placeholder="Người trình bày (tùy chọn)"
                    value={item.speaker_name}
                    onChange={(e) =>
                      setAgendaItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, speaker_name: e.target.value } : x))
                      )
                    }
                    className="w-48 h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setAgendaItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-[#E63946] hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="datetime-local"
                    value={item.start_time}
                    onChange={(e) =>
                      setAgendaItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, start_time: e.target.value } : x))
                      )
                    }
                    className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                  />
                  <input
                    type="datetime-local"
                    value={item.end_time}
                    onChange={(e) =>
                      setAgendaItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, end_time: e.target.value } : x))
                      )
                    }
                    className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                  />
                </div>
                <input
                  placeholder="Mô tả ngắn nội dung phiên..."
                  value={item.description}
                  onChange={(e) =>
                    setAgendaItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Diễn giả */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">3. Diễn giả</h2>
          <button
            type="button"
            onClick={() => setSpeakers((prev) => [...prev, { name: "", role_title: "" }])}
            className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm diễn giả
          </button>
        </div>
        {speakers.map((sp, idx) => (
          <div key={idx} className="flex gap-2">
            <input
              placeholder="Tên diễn giả"
              value={sp.name}
              onChange={(e) =>
                setSpeakers((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                )
              }
              className="flex-1 h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
            <input
              placeholder="Chức danh"
              value={sp.role_title}
              onChange={(e) =>
                setSpeakers((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, role_title: e.target.value } : x))
                )
              }
              className="flex-1 h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm"
            />
            <button
              type="button"
              onClick={() => setSpeakers((prev) => prev.filter((_, i) => i !== idx))}
              className="p-2 text-[#E63946] hover:bg-red-50 rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </form>
  );
};