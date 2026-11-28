import React, { useState } from "react";
import { X, Building2 } from "lucide-react";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated?: (communityId: string) => void;
}

export const CreateCommunityModal: React.FC<Props> = ({ open, onClose, onCreated }) => {
  const { refreshAuth } = useAuth();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 3) {
      return setError("Tên cộng đồng phải có ít nhất 3 ký tự.");
    }

    setSubmitting(true);
    try {
      const { data } = await api.post("/communities", {
        name: name.trim(),
        location: location.trim() || null,
        description: description.trim() || null,
        is_public: isPublic,
        requires_join_approval: requiresApproval,
      });
      await refreshAuth();
      setName("");
      setLocation("");
      setDescription("");
      onCreated?.(data.id);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể tạo cộng đồng.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Tạo cộng đồng mới</h2>
              <p className="text-xs text-[#64748B]">Bạn sẽ trở thành Community Admin và có thể tạo sự kiện ngay.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-[#E63946]/30 text-[#E63946] text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên cộng đồng *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Câu lạc bộ Lập trình Rust VN"
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Khu vực / Địa điểm</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="VD: TP. Hồ Chí Minh"
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả ngắn</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Giới thiệu mục đích và hoạt động của cộng đồng..."
              className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
              Hiển thị công khai cho mọi người khám phá
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} />
              Yêu cầu duyệt khi có người xin gia nhập
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Đang tạo..." : "Tạo cộng đồng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};