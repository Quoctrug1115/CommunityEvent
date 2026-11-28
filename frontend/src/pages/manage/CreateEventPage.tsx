import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import type { EventCategory, EventFormat, EventVisibility } from "../../types/event";

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getDefaultEventTimes(): { start: string; end: string } {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);

  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return {
    start: toLocalDateTimeInput(start),
    end: toLocalDateTimeInput(end),
  };
}

export const CreateEventPage: React.FC = () => {
  const { memberships } = useAuth();
  const navigate = useNavigate();

  const [communityId, setCommunityId] = useState(memberships[0]?.community_id || "");
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [step, setStep] = useState(1);

  // Form fields
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [fullDesc, setFullDesc] = useState("");
  const [coverUrl, setCoverUrl] = useState("");

  const [format, setFormat] = useState<EventFormat>("in_person");
  const [startTime, setStartTime] = useState(() => getDefaultEventTimes().start);
  const [endTime, setEndTime] = useState(() => getDefaultEventTimes().end);
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [onlineUrl, setOnlineUrl] = useState("");

  const [capacity, setCapacity] = useState<string>("100");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [visibility, setVisibility] = useState<EventVisibility>("public");

  const [speakers, setSpeakers] = useState<{ name: string; role_title: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/categories")
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!communityId && memberships.length > 0) {
      setCommunityId(memberships[0].community_id);
    }
  }, [memberships, communityId]);

  const handleSubmit = async (publishNow: boolean) => {
    setError(null);
    if (!communityId) return setError("Vui lòng chọn cộng đồng.");
    if (!title.trim() || !startTime || !endTime) {
      return setError("Vui lòng nhập đầy đủ tên sự kiện và thời gian.");
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return setError("Định dạng thời gian không hợp lệ.");
    }
    if (endDate <= startDate) {
      return setError("Thời gian kết thúc phải sau thời gian bắt đầu.");
    }

    setSubmitting(true);
    try {
      const { data } = await api.post(`/communities/${communityId}/events`, {
        category_id: categoryId || null,
        title: title.trim(),
        short_description: shortDesc.trim() || null,
        full_description: fullDesc.trim() || null,
        cover_image_url: coverUrl.trim() || null,
        format,
        venue_name: venueName.trim() || null,
        venue_address: venueAddress.trim() || null,
        online_meeting_url: onlineUrl.trim() || null,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        capacity: capacity ? Number(capacity) : null,
        requires_approval: requiresApproval,
        waitlist_enabled: waitlistEnabled,
        visibility,
        publish_now: publishNow,
        speakers: speakers.filter((s) => s.name.trim()),
      });
      navigate(`/events/${data.id}`);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể tạo sự kiện.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tạo sự kiện mới</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Thiết lập thông tin, lịch trình và xuất bản sự kiện cho cộng đồng.
        </p>
      </div>

      {/* Progress Steps */}
      <div className="grid grid-cols-3 gap-2">
        {["1. Thông tin cơ bản", "2. Thời gian & Địa điểm", "3. Đăng ký & Xuất bản"].map(
          (label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(i + 1)}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                step === i + 1
                  ? "bg-[#2563EB] text-white border-[#2563EB]"
                  : "bg-white text-slate-600 border-[#E2E8F0]"
              }`}
            >
              {label}
            </button>
          )
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        {step === 1 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cộng đồng</label>
                <select
                  value={communityId}
                  onChange={(e) => setCommunityId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                >
                  {memberships.map((m) => (
                    <option key={m.community_id} value={m.community_id}>
                      {m.community_name}
                    </option>
                  ))}
                </select>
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
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tên sự kiện *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Community Tech Meetup 2026"
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả ngắn</label>
              <input
                type="text"
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả chi tiết</label>
              <textarea
                rows={4}
                value={fullDesc}
                onChange={(e) => setFullDesc(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Link ảnh bìa (Cover URL)
              </label>
              <input
                type="url"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            {format !== "online" && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Tên địa điểm
                  </label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    placeholder="Hội trường A - Khu Công nghệ cao"
                    className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Địa chỉ chi tiết
                  </label>
                  <input
                    type="text"
                    value={venueAddress}
                    onChange={(e) => setVenueAddress(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>
              </>
            )}

            {format !== "in_person" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Link họp trực tuyến
                </label>
                <input
                  type="url"
                  value={onlineUrl}
                  onChange={(e) => setOnlineUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Sức chứa tối đa (để trống = không giới hạn)
                </label>
                <input
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Phạm vi hiển thị
                </label>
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

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                />
                Yêu cầu ban tổ chức duyệt đăng ký
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={waitlistEnabled}
                  onChange={(e) => setWaitlistEnabled(e.target.checked)}
                />
                Bật danh sách chờ (Waitlist) khi hết chỗ
              </label>
            </div>

            {/* Thêm diễn giả nhanh */}
            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">Diễn giả (tùy chọn)</span>
                <button
                  type="button"
                  onClick={() => setSpeakers((prev) => [...prev, { name: "", role_title: "" }])}
                  className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1"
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
          </>
        )}

        {/* Footer Actions */}
        <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700"
            >
              Quay lại
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              Tiếp tục
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Lưu nháp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(true)}
                className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? "Đang xuất bản..." : "Xuất bản sự kiện"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};