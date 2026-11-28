import React, { useEffect, useState } from "react";
import { Star, MessageSquare, Send } from "lucide-react";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";

interface FeedbackItem {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string | null;
  rating: number;
  comment?: string | null;
  created_at: string;
  updated_at: string;
}

interface EventFeedbackSectionProps {
  eventId: string;
  endTime: string;
}

export const EventFeedbackSection: React.FC<EventFeedbackSectionProps> = ({
  eventId,
  endTime,
}) => {
  const { user } = useAuth();
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalFeedbacks, setTotalFeedbacks] = useState(0);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const isEnded = new Date(endTime) <= new Date();

  const fetchFeedbacks = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/events/${eventId}/feedbacks`);
      setFeedbacks(data.feedbacks || []);
      setAverageRating(data.average_rating || 0);
      setTotalFeedbacks(data.total_feedbacks || 0);

      if (user) {
        const mine = (data.feedbacks || []).find((f: FeedbackItem) => f.user_id === user.id);
        if (mine) {
          setRating(mine.rating);
          setComment(mine.comment || "");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeedbacks();
  }, [eventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const { data } = await api.post(`/events/${eventId}/feedbacks`, {
        rating,
        comment: comment.trim() || null,
      });
      setNotice({ type: "ok", text: data.message });
      fetchFeedbacks();
    } catch (err: any) {
      setNotice({
        type: "err",
        text: err?.response?.data?.message || "Không thể gửi đánh giá.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-slate-900">Đánh giá & Phản hồi</h2>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200">
          <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
          <span className="text-sm font-bold text-slate-900">
            {totalFeedbacks > 0 ? averageRating.toFixed(1) : "—"} / 5
          </span>
          <span className="text-xs text-[#64748B]">({totalFeedbacks} đánh giá)</span>
        </div>
      </div>

      {/* Form gửi đánh giá */}
      {isEnded ? (
        user ? (
          <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
            <div className="text-sm font-semibold text-slate-800">
              Chia sẻ trải nghiệm của bạn (dành cho người đã check-in)
            </div>

            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 focus:outline-none"
                >
                  <Star
                    className={`w-6 h-6 transition ${
                      star <= (hoverRating || rating)
                        ? "fill-[#F59E0B] text-[#F59E0B]"
                        : "text-slate-300"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-medium text-[#64748B]">{rating} / 5 sao</span>
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Nhận xét về nội dung, diễn giả hoặc khâu tổ chức (tùy chọn)..."
              className="w-full p-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            />

            {notice && (
              <div
                className={`p-2.5 rounded-xl text-xs border ${
                  notice.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-red-50 border-red-200 text-[#E63946]"
                }`}
              >
                {notice.text}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? "Đang gửi..." : "Gửi đánh giá"}
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-[#64748B]">Đăng nhập để gửi đánh giá nếu bạn đã tham dự sự kiện này.</p>
        )
      ) : (
        <p className="text-xs text-[#64748B]">
          Mục đánh giá sẽ mở sau khi sự kiện kết thúc dành cho người tham dự đã check-in.
        </p>
      )}

      {/* Danh sách đánh giá */}
      {loading ? (
        <p className="text-sm text-[#64748B]">Đang tải đánh giá...</p>
      ) : feedbacks.length === 0 ? (
        <p className="text-sm text-[#64748B]">Chưa có đánh giá nào cho sự kiện này.</p>
      ) : (
        <div className="space-y-3">
          {feedbacks.map((fb) => (
            <div key={fb.id} className="p-4 rounded-xl border border-[#E2E8F0] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-sm text-slate-900">{fb.user_name}</div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= fb.rating ? "fill-[#F59E0B] text-[#F59E0B]" : "text-slate-200"
                      }`}
                    />
                  ))}
                </div>
              </div>
              {fb.comment && <p className="text-sm text-slate-700 whitespace-pre-line">{fb.comment}</p>}
              <div className="text-[11px] text-[#64748B]">
                {new Date(fb.updated_at).toLocaleString("vi-VN")}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};