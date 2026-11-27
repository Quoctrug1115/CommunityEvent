import React, { useEffect, useState } from "react";
import { Plus, Copy, Check, Ban, Link2, Mail, QrCode, X } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";
import type { RoleCode } from "../../types/auth";
import type { InvitationDelivery, InvitationItem } from "../../types/invitation";

const ROLE_OPTIONS: { code: RoleCode; label: string }[] = [
  { code: "community_admin", label: "Community Admin" },
  { code: "event_organizer", label: "Event Organizer" },
  { code: "volunteer", label: "Volunteer" },
  { code: "member", label: "Member" },
  { code: "guest", label: "Guest" },
];

export const InvitationsPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState<string>(memberships[0]?.community_id || "");

  const [items, setItems] = useState<InvitationItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);

  // Modal tạo lời mời
  const [openCreate, setOpenCreate] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState<InvitationDelivery>("email");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [roleCode, setRoleCode] = useState<RoleCode>("member");
  const [expiresIn, setExpiresIn] = useState("7d");
  const [maxUses, setMaxUses] = useState(1);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchInvitations = async () => {
    if (!communityId) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/communities/${communityId}/invitations`, {
        params: { status: statusFilter || undefined },
      });
      setItems(data.invitations || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvitations();
  }, [communityId, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post(`/communities/${communityId}/invitations`, {
        delivery_method: deliveryMethod,
        recipient_email: deliveryMethod === "email" ? recipientEmail.trim() : null,
        role_code: roleCode,
        expires_in: expiresIn,
        max_uses: deliveryMethod === "email" ? 1 : maxUses,
        message: message.trim() || null,
      });
      setCreatedUrl(data.invite_url);
      fetchInvitations();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Không thể tạo lời mời");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm("Bạn chắc chắn muốn thu hồi lời mời này?")) return;
    try {
      await api.patch(`/communities/${communityId}/invitations/${id}/revoke`);
      fetchInvitations();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Thu hồi thất bại");
    }
  };

  const copyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const resetModal = () => {
    setOpenCreate(false);
    setCreatedUrl(null);
    setRecipientEmail("");
    setMessage("");
    setMaxUses(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Lời mời</h1>
          <p className="text-sm text-[#64748B] mt-1">Tạo lời mời qua Email, Link chia sẻ hoặc QR Code có giới hạn vai trò và thời hạn.</p>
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
            onClick={() => setOpenCreate(true)}
            className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Mời thành viên
          </button>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex gap-2 flex-wrap">
        {[
          { val: "", label: "Tất cả" },
          { val: "pending", label: "Đang chờ" },
          { val: "accepted", label: "Đã chấp nhận" },
          { val: "expired", label: "Hết hạn" },
          { val: "revoked", label: "Đã thu hồi" },
        ].map((tab) => (
          <button
            key={tab.val}
            onClick={() => setStatusFilter(tab.val)}
            className={`px-3.5 py-1.5 rounded-xl text-sm font-medium border transition ${
              statusFilter === tab.val
                ? "bg-[#2563EB] text-white border-[#2563EB]"
                : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                <th className="py-3.5 px-4">Người nhận / Hình thức</th>
                <th className="py-3.5 px-4">Vai trò</th>
                <th className="py-3.5 px-4">Lượt dùng</th>
                <th className="py-3.5 px-4">Hết hạn</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#64748B]">Đang tải...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#64748B]">Chưa có lời mời nào.</td>
                </tr>
              ) : (
                items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 flex items-center gap-2">
                        {inv.delivery_method === "email" && <Mail className="w-4 h-4 text-[#2563EB]" />}
                        {inv.delivery_method === "share_link" && <Link2 className="w-4 h-4 text-[#0EA5E9]" />}
                        {inv.delivery_method === "qr_code" && <QrCode className="w-4 h-4 text-[#10B981]" />}
                        {inv.recipient_email || (inv.delivery_method === "qr_code" ? "Mã QR công khai" : "Link chia sẻ")}
                      </div>
                      {inv.event_title && <div className="text-xs text-[#64748B]">Sự kiện: {inv.event_title}</div>}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">{inv.role_name}</td>
                    <td className="py-3.5 px-4 text-[#64748B]">
                      {inv.use_count} / {inv.max_uses}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#64748B]">
                      {inv.expires_at ? new Date(inv.expires_at).toLocaleString("vi-VN") : "Không giới hạn"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          inv.status === "pending"
                            ? "bg-amber-50 text-[#F59E0B]"
                            : inv.status === "accepted"
                            ? "bg-emerald-50 text-[#10B981]"
                            : "bg-red-50 text-[#E63946]"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {inv.status === "pending" && (
                        <button
                          onClick={() => handleRevoke(inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-[#E63946] hover:bg-red-50"
                        >
                          <Ban className="w-3.5 h-3.5" /> Thu hồi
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

      {/* Modal Tạo lời mời */}
      {openCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Tạo lời mời mới</h2>
              <button onClick={resetModal} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {createdUrl ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  Lời mời đã được tạo thành công! Hãy sao chép đường dẫn bên dưới gửi cho người nhận (đường dẫn chỉ hiển thị 1 lần để bảo mật).
                </div>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={createdUrl}
                    className="flex-1 h-11 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-mono"
                  />
                  <button
                    onClick={() => copyUrl(createdUrl)}
                    className="h-11 px-4 rounded-xl bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? "Đã chép" : "Sao chép"}
                  </button>
                </div>
                <button
                  onClick={resetModal}
                  className="w-full h-11 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "email", label: "Email" },
                      { id: "share_link", label: "Link chia sẻ" },
                      { id: "qr_code", label: "QR Code" },
                    ] as const
                  ).map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => setDeliveryMethod(m.id)}
                      className={`h-10 rounded-xl border text-xs font-semibold transition ${
                        deliveryMethod === m.id
                          ? "bg-[#2563EB]/10 border-[#2563EB] text-[#2563EB]"
                          : "border-[#E2E8F0] text-slate-600"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {deliveryMethod === "email" && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Email người nhận</label>
                    <input
                      type="email"
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="member@example.com"
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Vai trò gán</label>
                    <select
                      value={roleCode}
                      onChange={(e) => setRoleCode(e.target.value as RoleCode)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm bg-white"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Thời hạn</label>
                    <select
                      value={expiresIn}
                      onChange={(e) => setExpiresIn(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm bg-white"
                    >
                      <option value="2h">2 giờ</option>
                      <option value="1d">1 ngày</option>
                      <option value="7d">7 ngày</option>
                      <option value="never">Không hết hạn</option>
                    </select>
                  </div>
                </div>

                {deliveryMethod !== "email" && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Số lượt sử dụng tối đa</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={maxUses}
                      onChange={(e) => setMaxUses(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Lời nhắn (tùy chọn)</label>
                  <textarea
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
                    placeholder="Chào mừng bạn tham gia cộng đồng..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {submitting ? "Đang tạo..." : "Tạo lời mời"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};