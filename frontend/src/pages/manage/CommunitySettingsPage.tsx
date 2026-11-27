import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";

export const CommunitySettingsPage: React.FC = () => {
  const { memberships } = useAuth();
  const [communityId, setCommunityId] = useState(memberships[0]?.community_id || "");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [location, setLocation] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [requiresApproval, setRequiresApproval] = useState(false);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!communityId) return;
    api.get(`/communities/${communityId}/settings`).then((res) => {
      const c = res.data.community;
      setName(c.name || "");
      setDescription(c.description || "");
      setRules(c.rules || "");
      setLocation(c.location || "");
      setIsPublic(c.is_public ?? true);
      setRequiresApproval(c.requires_join_approval ?? false);
    });
  }, [communityId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const { data } = await api.put(`/communities/${communityId}/settings`, {
        name,
        description: description || null,
        rules: rules || null,
        location: location || null,
        is_public: isPublic,
        requires_join_approval: requiresApproval,
      });
      setMsg(data.message);
    } catch (err: any) {
      alert(err?.response?.data?.message || "Lưu cài đặt thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cài đặt cộng đồng</h1>
          <p className="text-sm text-[#64748B] mt-1">Cấu hình thông tin hiển thị, nội quy và quyền tham gia cộng đồng.</p>
        </div>
        {memberships.length > 0 && (
          <select value={communityId} onChange={(e) => setCommunityId(e.target.value)} className="h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm">
            {memberships.map((m) => (
              <option key={m.community_id} value={m.community_id}>{m.community_name}</option>
            ))}
          </select>
        )}
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#10B981] text-sm">{msg}</div>}

      <form onSubmit={handleSave} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Tên cộng đồng *</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Địa điểm hoạt động</label>
          <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả cộng đồng</label>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nội quy cộng đồng</label>
          <textarea rows={3} value={rules} onChange={(e) => setRules(e.target.value)} className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm" />
        </div>

        <div className="space-y-2 pt-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            Hiển thị cộng đồng công khai trong danh mục khám phá
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} />
            Yêu cầu quản trị viên phê duyệt khi có thành viên xin gia nhập
          </label>
        </div>

        <button type="submit" disabled={saving} className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2">
          <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu cài đặt cộng đồng"}
        </button>
      </form>
    </div>
  );
};