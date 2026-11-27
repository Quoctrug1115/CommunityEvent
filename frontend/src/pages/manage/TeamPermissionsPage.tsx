import React, { useEffect, useState } from "react";
import { Search, Shield, UserCheck, UserX, SlidersHorizontal, X, Check, RotateCcw } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import type { RoleCode } from "../../types/auth";
import type { MemberItem, PermissionStateItem } from "../../types/team";

const ROLE_OPTIONS: { code: RoleCode; label: string }[] = [
  { code: "community_admin", label: "Community Admin" },
  { code: "event_organizer", label: "Event Organizer" },
  { code: "volunteer", label: "Volunteer" },
  { code: "member", label: "Member" },
  { code: "guest", label: "Guest" },
];

const CATEGORY_LABELS: Record<string, string> = {
  event: "Quản lý Sự kiện",
  participant: "Người tham gia",
  checkin: "Quét QR & Check-in",
  community: "Quản trị Cộng đồng",
  analytics: "Thống kê & Báo cáo",
};

export const TeamPermissionsPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState<string>(memberships[0]?.community_id || "");

  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modal cấu hình quyền chi tiết
  const [selectedMember, setSelectedMember] = useState<MemberItem | null>(null);
  const [permissions, setPermissions] = useState<PermissionStateItem[]>([]);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const fetchMembers = async () => {
    if (!communityId) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get(`/communities/${communityId}/members`, {
        params: { search: search || undefined, role: roleFilter || undefined, status: statusFilter || undefined },
      });
      setMembers(data.members || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể tải danh sách thành viên.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, [communityId, roleFilter, statusFilter]);

  const openPermissionModal = async (member: MemberItem) => {
    setSelectedMember(member);
    setLoadingPerms(true);
    try {
      const { data } = await api.get(`/communities/${communityId}/members/${member.membership_id}/permissions`);
      setPermissions(data.permissions || []);
    } catch {
      setPermissions([]);
    } finally {
      setLoadingPerms(false);
    }
  };

  const handleRoleChange = async (member: MemberItem, newRole: string) => {
    if (!window.confirm(`Xác nhận đổi vai trò của ${member.full_name} sang ${newRole}?`)) return;
    try {
      await api.patch(`/communities/${communityId}/members/${member.membership_id}/role`, { role_code: newRole });
      fetchMembers();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Lỗi cập nhật vai trò");
    }
  };

  const handleStatusChange = async (member: MemberItem, newStatus: "active" | "suspended" | "removed") => {
    const label = newStatus === "suspended" ? "tạm khóa" : newStatus === "removed" ? "xóa khỏi cộng đồng" : "kích hoạt lại";
    if (!window.confirm(`Bạn chắc chắn muốn ${label} thành viên ${member.full_name}?`)) return;
    try {
      await api.patch(`/communities/${communityId}/members/${member.membership_id}/status`, { status: newStatus });
      fetchMembers();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Lỗi cập nhật trạng thái");
    }
  };

  const togglePermission = (code: string) => {
    setPermissions((prev) =>
      prev.map((p) => {
        if (p.code !== code) return p;
        const nextEffective = !p.effective;
        const nextOverride = nextEffective === p.role_inherited ? null : nextEffective;
        return { ...p, effective: nextEffective, custom_override: nextOverride };
      })
    );
  };

  const savePermissions = async () => {
    if (!selectedMember) return;
    setSavingPerms(true);
    try {
      await api.put(`/communities/${communityId}/members/${selectedMember.membership_id}/permissions`, {
        overrides: permissions.map((p) => ({
          permission_code: p.code,
          is_granted: p.custom_override,
        })),
      });
      setSelectedMember(null);
      fetchMembers();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Lưu phân quyền thất bại");
    } finally {
      setSavingPerms(false);
    }
  };

  const groupedPermissions = permissions.reduce<Record<string, PermissionStateItem[]>>((acc, item) => {
    (acc[item.category] ||= []).push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Thành viên & Phân quyền</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Quản lý vai trò RBAC, ghi đè quyền chi tiết và trạng thái truy cập theo cộng đồng.
          </p>
        </div>

        {memberships.length > 0 && (
          <select
            value={communityId}
            onChange={(e) => setCommunityId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-slate-800"
          >
            {memberships.map((m) => (
              <option key={m.community_id} value={m.community_id}>
                {m.community_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchMembers();
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hoặc email..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </form>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm bg-white"
        >
          <option value="">Tất cả vai trò</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E2E8F0] text-sm bg-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="suspended">Tạm khóa</option>
          <option value="removed">Đã xóa</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">{error}</div>
      )}

      {/* Members Data Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                <th className="py-3.5 px-4">Thành viên</th>
                <th className="py-3.5 px-4">Vai trò (Role)</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4">Sự kiện / Quyền riêng</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">
                    Đang tải danh sách thành viên...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">
                    Không có thành viên nào khớp với bộ lọc.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.membership_id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{m.full_name}</div>
                      <div className="text-xs text-[#64748B]">{m.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={m.role_code}
                        onChange={(e) => handleRoleChange(m, e.target.value)}
                        className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          m.status === "active"
                            ? "bg-emerald-50 text-[#10B981]"
                            : m.status === "suspended"
                            ? "bg-amber-50 text-[#F59E0B]"
                            : "bg-red-50 text-[#E63946]"
                        }`}
                      >
                        {m.status === "active" ? "Hoạt động" : m.status === "suspended" ? "Tạm khóa" : "Đã xóa"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#64748B]">
                      <div>{m.assigned_events_count} sự kiện được gán</div>
                      {m.custom_overrides_count > 0 && (
                        <div className="text-[#2563EB] font-medium">{m.custom_overrides_count} quyền tùy chỉnh</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => openPermissionModal(m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" /> Quyền
                      </button>
                      {m.status === "active" ? (
                        <button
                          onClick={() => handleStatusChange(m, "suspended")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 text-xs font-medium text-[#F59E0B] hover:bg-amber-50"
                        >
                          <UserX className="w-3.5 h-3.5" /> Khóa
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStatusChange(m, "active")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 text-xs font-medium text-[#10B981] hover:bg-emerald-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Mở khóa
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Permission Configuration Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[#2563EB]" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">Phân quyền: {selectedMember.full_name}</h2>
                  <p className="text-xs text-[#64748B]">Vai trò hiện tại: {selectedMember.role_name}</p>
                </div>
              </div>
              <button onClick={() => setSelectedMember(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {loadingPerms ? (
                <p className="text-center text-sm text-[#64748B] py-8">Đang tải cấu hình quyền...</p>
              ) : (
                Object.entries(groupedPermissions).map(([category, items]) => (
                  <div key={category}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2.5">
                      {CATEGORY_LABELS[category] || category}
                    </h3>
                    <div className="space-y-2">
                      {items.map((perm) => (
                        <div
                          key={perm.code}
                          className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0]"
                        >
                          <div>
                            <div className="text-sm font-medium text-slate-900 flex items-center gap-2">
                              {perm.name}
                              {perm.custom_override !== null && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] font-semibold">
                                  Tùy chỉnh
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#64748B]">{perm.description}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePermission(perm.code)}
                            className={`w-11 h-6 rounded-full transition relative ${
                              perm.effective ? "bg-[#2563EB]" : "bg-slate-200"
                            }`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transition transform ${
                                perm.effective ? "translate-x-6" : "translate-x-1"
                              }`}
                            />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() =>
                  setPermissions((prev) =>
                    prev.map((p) => ({ ...p, custom_override: null, effective: p.role_inherited }))
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-slate-900"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Khôi phục mặc định theo Role
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingPerms}
                  onClick={savePermissions}
                  className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Check className="w-4 h-4" /> {savingPerms ? "Đang lưu..." : "Lưu phân quyền"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};