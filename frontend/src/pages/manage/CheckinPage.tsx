import React, { useEffect, useRef, useState } from "react";
import { QrCode, CheckCircle2, AlertTriangle, XCircle, Search } from "lucide-react";
import { api } from "../../api/axiosClient";
import type { EventCardItem } from "../../types/event";
import { QrCameraScanner } from "../../components/QrCameraScanner";

interface CheckinStats {
  event_title: string;
  total_registered: number;
  checked_in_count: number;
  not_checked_in_count: number;
  attendance_percentage: number;
}

interface ScanResult {
  result:
    | "success"
    | "already_checked_in"
    | "invalid_ticket"
    | "cancelled_ticket"
    | "wrong_event"
    | "expired_ticket";
  message: string;
  ticket_reference?: string;
  attendee_name?: string;
}

export const CheckinPage: React.FC = () => {
  const [events, setEvents] = useState<EventCardItem[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [stats, setStats] = useState<CheckinStats | null>(null);

  const [inputCode, setInputCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);

  // Giữ eventId mới nhất cho callback của camera QR
  const eventIdRef = useRef(eventId);
  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  useEffect(() => {
    api.get("/events").then((res) => {
      const list = res.data.events || [];
      setEvents(list);
      if (list.length > 0) setEventId(list[0].id);
    });
  }, []);

  const fetchStats = async (eid: string) => {
    if (!eid) return;
    try {
      const { data } = await api.get(`/events/${eid}/checkin/stats`);
      setStats(data);
    } catch {
      setStats(null);
    }
  };

  useEffect(() => {
    if (eventId) fetchStats(eventId);
  }, [eventId]);

  const submitCheckin = async (rawCode: string) => {
    const activeEventId = eventIdRef.current;
    const val = rawCode.trim();
    if (!activeEventId || !val) return;

    setSubmitting(true);
    try {
      const isQr = val.includes(".");
      const { data } = await api.post(`/events/${activeEventId}/checkin`, {
        qr_payload: isQr ? val : null,
        ticket_reference: !isQr ? val : null,
        method: isQr ? "qr_scan" : "manual_lookup",
      });
      setLastResult(data);
      setInputCode("");
      fetchStats(activeEventId);
    } catch (err: any) {
      setLastResult({
        result: "invalid_ticket",
        message: err?.response?.data?.message || "Lỗi xác thực vé",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCheckin(inputCode);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quét QR & Check-in</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Hỗ trợ quét trực tiếp bằng Camera, máy quét QR (USB/Bluetooth) hoặc nhập mã vé thủ công.
          </p>
        </div>

        <select
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      {/* Attendance Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Tổng đăng ký</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total_registered}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Đã check-in</div>
            <div className="text-2xl font-bold text-[#10B981] mt-1">{stats.checked_in_count}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Chưa đến</div>
            <div className="text-2xl font-bold text-[#F59E0B] mt-1">{stats.not_checked_in_count}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Tỷ lệ tham dự</div>
            <div className="text-2xl font-bold text-[#2563EB] mt-1">{stats.attendance_percentage}%</div>
          </div>
        </div>
      )}

      {/* Camera QR Scanner */}
      <QrCameraScanner
        onScanSuccess={(qrCode) => {
          setInputCode(qrCode);
          submitCheckin(qrCode);
        }}
      />

      {/* Scanner Input Box */}
      <form onSubmit={handleScan} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <QrCode className="w-5 h-5 text-[#2563EB]" /> Quét mã QR hoặc nhập mã vé (VD: EVT-A1B2C3)
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="Đặt con trỏ ở đây để quét QR hoặc gõ mã vé..."
              className="w-full h-12 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm font-mono focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !eventId}
            className="h-12 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
          >
            {submitting ? "Đang kiểm tra..." : "Check-in"}
          </button>
        </div>
      </form>

      {/* Validation Result Card */}
      {lastResult && (
        <div
          className={`rounded-2xl p-5 border flex items-start gap-4 ${
            lastResult.result === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : lastResult.result === "already_checked_in" || lastResult.result === "wrong_event"
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          {lastResult.result === "success" ? (
            <CheckCircle2 className="w-7 h-7 text-[#10B981] shrink-0" />
          ) : lastResult.result === "already_checked_in" || lastResult.result === "wrong_event" ? (
            <AlertTriangle className="w-7 h-7 text-[#F59E0B] shrink-0" />
          ) : (
            <XCircle className="w-7 h-7 text-[#E63946] shrink-0" />
          )}
          <div>
            <div className="font-bold text-base">{lastResult.message}</div>
            {lastResult.attendee_name && (
              <div className="text-sm mt-1">
                Người tham dự: <strong>{lastResult.attendee_name}</strong> ({lastResult.ticket_reference})
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};