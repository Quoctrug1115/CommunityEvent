import React, { useEffect, useState } from "react";
import { Search, ShieldAlert, CheckCircle2, XCircle, Eye, X } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import type { AuditLogItem } from "../../types/admin";

export const AuditLogPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState(memberships[0]?.community_id || "");

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [resultStatus, setResultStatus] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const fetchLogs = async () => {
    if (!communityId) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/communities/${communityId}/audit-logs`, {
        params: {
          search: search || undefined,
          category: category || undefined,
          result_status: resultStatus || undefined,
        },
      });
      setLogs(data.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [communityId, category, resultStatus]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Nhật ký hoạt động (Audit Log)</h1>
          <p className="text-sm text-[#64748B] mt-1">Theo dõi toàn bộ thay đổi quản trị, phân quyền và sự kiện bảo mật.</p>
        </div>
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
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchLogs();
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo người thực hiện, mô tả hành động..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm"
          />
        </form>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
        >
          <option value="">Tất cả danh mục</option>
          <option value="event">Sự kiện</option>
          <option value="permission">Phân quyền</option>
          <option value="team">Thành viên</option>
          <option value="invitation">Lời mời</option>
          <option value="checkin">Check-in</option>
          <option value="security">Bảo mật</option>
        </select>

        <select
          value={resultStatus}
          onChange={(e) => setResultStatus(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm"
        >
          <option value="">Tất cả kết quả</option>
          <option value="success">Thành công</option>
          <option value="failure">Thất bại</option>
          <option value="access_denied">Từ chối truy cập</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                <th className="py-3.5 px-4">Thời gian</th>
                <th className="py-3.5 px-4">Người thực hiện</th>
                <th className="py-3.5 px-4">Hành động</th>
                <th className="py-3.5 px-4">Kết quả</th>
                <th className="py-3.5 px-4 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">Đang tải nhật ký...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">Chưa có bản ghi nhật ký nào.</td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 text-xs text-[#64748B] whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{log.actor_name}</td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-800">{log.description}</div>
                      <div className="text-xs font-mono text-[#64748B]">
                        {log.action_type} {log.event_title ? `• ${log.event_title}` : ""}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {log.result_status === "success" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#10B981]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Thành công
                        </span>
                      ) : log.result_status === "access_denied" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#E63946]">
                          <ShieldAlert className="w-3.5 h-3.5" /> Từ chối
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F59E0B]">
                          <XCircle className="w-3.5 h-3.5" /> Thất bại
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium hover:bg-slate-100"
                      >
                        <Eye className="w-3.5 h-3.5" /> Xem
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Chi tiết Audit Log */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Chi tiết bản ghi Audit</h2>
              <button onClick={() => setSelectedLog(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="text-sm space-y-2">
              <div><strong>Người thực hiện:</strong> {selectedLog.actor_name}</div>
              <div><strong>Mã hành động:</strong> <span className="font-mono">{selectedLog.action_type}</span></div>
              <div><strong>Mô tả:</strong> {selectedLog.description}</div>
              <div><strong>Thời gian:</strong> {new Date(selectedLog.created_at).toLocaleString("vi-VN")}</div>
            </div>
            {selectedLog.previous_values && (
              <div>
                <div className="text-xs font-semibold text-[#64748B] mb-1">Giá trị trước thay đổi:</div>
                <pre className="p-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs overflow-x-auto">
                  {JSON.stringify(selectedLog.previous_values, null, 2)}
                </pre>
              </div>
            )}
            {selectedLog.new_values && (
              <div>
                <div className="text-xs font-semibold text-[#64748B] mb-1">Giá trị sau thay đổi:</div>
                <pre className="p-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs overflow-x-auto">
                  {JSON.stringify(selectedLog.new_values, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};