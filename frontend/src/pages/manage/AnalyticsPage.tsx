import React, { useEffect, useState } from "react";
import { Download, Calendar, Users, CheckSquare, TrendingUp, Star } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import type {
  AnalyticsSummary,
  CategoryDistributionItem,
  EventPerformanceItem,
} from "../../types/admin";
import { AnalyticsCharts } from "../../components/AnalyticsCharts";

export const AnalyticsPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState(memberships[0]?.community_id || "");

  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [events, setEvents] = useState<EventPerformanceItem[]>([]);
  const [categories, setCategories] = useState<CategoryDistributionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!communityId && memberships.length > 0) {
      setCommunityId(memberships[0].community_id);
    }
  }, [memberships, communityId]);

  useEffect(() => {
    if (!communityId) return;
    setLoading(true);
    api
      .get(`/communities/${communityId}/analytics`)
      .then((res) => {
        setSummary(res.data.summary);
        setEvents(res.data.events || []);
        setCategories(res.data.category_distribution || []);
      })
      .finally(() => setLoading(false));
  }, [communityId]);

  const exportCsv = () => {
    const header =
      "Ten su kien,Trang thai,Ngay bat dau,Dang ky xac nhan,Da check-in,Ty le tham du (%),Diem danh gia TB,So luot danh gia\n";
    const rows = events
      .map(
        (e) =>
          `"${e.title.replace(/"/g, '""')}",${e.status},${new Date(e.start_time).toISOString()},${e.confirmed_registrations},${e.checked_in_count},${e.attendance_rate_pct},${e.average_rating ?? 0},${e.feedback_count ?? 0}`
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eventhub-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Thống kê & Báo cáo</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Hiệu suất đăng ký, tỷ lệ check-in, phân bổ sự kiện và mức độ hài lòng của cộng đồng.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {memberships.length > 0 && (
            <select
              value={communityId}
              onChange={(e) => setCommunityId(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
            >
              {memberships.map((m) => (
                <option key={m.community_id} value={m.community_id}>
                  {m.community_name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={exportCsv}
            disabled={events.length === 0}
            className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Xuất CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-[#64748B]">Đang tổng hợp dữ liệu báo cáo...</div>
      ) : (
        <>
          {/* Summary Metric Cards */}
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  Tổng sự kiện <Calendar className="w-4 h-4 text-[#2563EB]" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">{summary.total_events}</div>
                <div className="text-xs text-[#10B981] mt-1">
                  {summary.published_events} đang xuất bản
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  Lượt đăng ký <Users className="w-4 h-4 text-[#0EA5E9]" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">
                  {summary.total_registrations}
                </div>
                <div className="text-xs text-[#64748B] mt-1">
                  {summary.confirmed_registrations} đã xác nhận
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  Tổng lượt Check-in <CheckSquare className="w-4 h-4 text-[#10B981]" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">
                  {summary.total_checkins}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  Tỷ lệ tham dự <TrendingUp className="w-4 h-4 text-[#F59E0B]" />
                </div>
                <div className="text-2xl font-bold text-[#2563EB] mt-2">
                  {summary.overall_attendance_rate_pct}%
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  Điểm hài lòng <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">
                  {summary.total_feedbacks ? `${Number(summary.average_rating).toFixed(1)} / 5` : "—"}
                </div>
                <div className="text-xs text-[#64748B] mt-1">
                  {summary.total_feedbacks || 0} lượt đánh giá
                </div>
              </div>
            </div>
          )}

          {/* Visual Charts (Bar + Donut) */}
          <AnalyticsCharts
            categories={categories}
            events={events.map((ev) => ({
              event_id: ev.event_id,
              title: ev.title,
              confirmed_count: ev.confirmed_registrations,
              checked_in_count: ev.checked_in_count,
              capacity: ev.capacity,
            }))}
          />

          {/* Event Performance Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-bold text-slate-900">Hiệu suất từng sự kiện</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                    <th className="py-3.5 px-4">Sự kiện</th>
                    <th className="py-3.5 px-4">Xác nhận / Sức chứa</th>
                    <th className="py-3.5 px-4">Check-in</th>
                    <th className="py-3.5 px-4">Tỷ lệ tham dự</th>
                    <th className="py-3.5 px-4">Đánh giá</th>
                    <th className="py-3.5 px-4">Chờ duyệt / Waitlist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#64748B]">
                        Chưa có dữ liệu sự kiện.
                      </td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.event_id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{ev.title}</div>
                          <div className="text-xs text-[#64748B]">
                            {new Date(ev.start_time).toLocaleDateString("vi-VN")}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          {ev.confirmed_registrations} / {ev.capacity ?? "∞"}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#10B981]">
                          {ev.checked_in_count}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#2563EB]"
                                style={{ width: `${Math.min(ev.attendance_rate_pct, 100)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-700">
                              {ev.attendance_rate_pct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {ev.feedback_count ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                              <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                              {Number(ev.average_rating).toFixed(1)}
                              <span className="text-[#64748B] font-normal">
                                ({ev.feedback_count})
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#64748B]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#64748B]">
                          {ev.pending_approvals} chờ duyệt • {ev.waitlist_count} waitlist
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};