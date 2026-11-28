import React, { useEffect, useState } from "react";
import { Megaphone, Send, X, Mail, Users, Clock } from "lucide-react";
import { api } from "../api/axiosClient";

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  target_audience: string;
  send_email: boolean;
  recipient_count: number;
  sender_name: string;
  created_at: string;
}

interface SendAnnouncementModalProps {
  eventId: string;
  eventTitle: string;
  onClose: () => void;
}

const AUDIENCE_LABELS: Record<string, string> = {
  confirmed: "Đã xác nhận",
  checked_in: "Đã check-in",
  all_active: "Tất cả đang đăng ký",
};

export const SendAnnouncementModal: React.FC<SendAnnouncementModalProps> = ({
  eventId,
  eventTitle,
  onClose,
}) => {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetAudience, setTargetAudience] = useState<"confirmed" | "checked_in" | "all_active">(
    "confirmed"
  );
  const [sendEmail, setSendEmail] = useState(true);

  const [history, setHistory] = useState<AnnouncementItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const { data } = await api.get(`/events/${eventId}/announcements`);
      setHistory(data.announcements || []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [eventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !message.trim()) {
      return setFeedback({ type: "err", text: "Vui lòng nhập tiêu đề và nội dung thông báo." });
    }

    setSending(true);
    try {
      const { data } = await api.post(`/events/${eventId}/announcements`, {
        title: title.trim(),
        message: message.trim(),
        target_audience: targetAudience,
        send_email: sendEmail,
      });
      setFeedback({ type: "ok", text: data.message });
      setTitle("");
      setMessage("");
      fetchHistory();
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.response?.data?.message || "Gửi thông báo thất bại.",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Gửi thông báo sự kiện</h2>
              <p className="text-xs text-[#64748B] truncate max-w-md">{eventTitle}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {feedback && (
            <div
              className={`p-3 rounded-xl text-sm border ${
                feedback.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-red-50 border-red-200 text-[#E63946]"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tiêu đề thông báo *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Nhắc lịch check-in & cập nhật phòng hội thảo"
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nội dung chi tiết *
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Nhập thông tin đổi phòng, giờ mở cổng check-in hoặc đường dẫn tài liệu/slide..."
                className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Đối tượng nhận
                </label>
                <select
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                >
                  <option value="confirmed">Người đã xác nhận (Confirmed)</option>
                  <option value="checked_in">Người đã check-in</option>
                  <option value="all_active">Tất cả đang đăng ký (gồm chờ duyệt / waitlist)</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 sm:pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                />
                <Mail className="w-4 h-4 text-[#2563EB]" />
                Gửi kèm Email SMTP
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sending}
                className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {sending ? "Đang phát thông báo..." : "Gửi thông báo ngay"}
              </button>
            </div>
          </form>

          {/* Lịch sử thông báo đã gửi */}
          <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Lịch sử đã gửi ({history.length})</h3>
            {loadingHistory ? (
              <p className="text-xs text-[#64748B]">Đang tải lịch sử...</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-[#64748B]">Chưa có thông báo nào được gửi cho sự kiện này.</p>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                      <span className="text-[11px] text-[#64748B] inline-flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {new Date(item.created_at).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line">{item.message}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#64748B]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> {item.recipient_count} người nhận (
                        {AUDIENCE_LABELS[item.target_audience] || item.target_audience})
                      </span>
                      {item.send_email && (
                        <span className="text-[#2563EB] font-medium inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Đã gửi Email
                        </span>
                      )}
                      <span>Người gửi: {item.sender_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};