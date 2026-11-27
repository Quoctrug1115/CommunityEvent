import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, MailOpen, Loader2 } from "lucide-react";
import { api } from "../../api/axiosClient";
import { useAuth } from "../../context/AuthContext";

interface PreviewData {
  community_name?: string | null;
  event_title?: string | null;
  role_name: string;
  invited_by_name: string;
  message?: string | null;
}

export const AcceptInvitationPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get("token");
  const { user } = useAuth();
  const navigate = useNavigate();

  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Đường dẫn lời mời không hợp lệ.");
      setLoading(false);
      return;
    }
    api
      .get("/invitations/preview", { params: { token } })
      .then((res) => setPreview(res.data))
      .catch((err) => setError(err?.response?.data?.message || "Lời mời không khả dụng."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setAccepting(true);
    setError(null);
    try {
      await api.post("/invitations/accept", { token });
      setAccepted(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể chấp nhận lời mời.");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center shadow-sm">
        {loading ? (
          <Loader2 className="w-10 h-10 text-[#2563EB] animate-spin mx-auto" />
        ) : accepted ? (
          <>
            <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 mt-4">Tham gia thành công!</h1>
            <p className="text-sm text-[#64748B] mt-2">
              Bạn đã được cấp vai trò <strong>{preview?.role_name}</strong> tại <strong>{preview?.community_name}</strong>.
            </p>
            <button
              onClick={() => navigate("/")}
              className="mt-6 w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              Về Trang chủ
            </button>
          </>
        ) : error ? (
          <>
            <XCircle className="w-12 h-12 text-[#E63946] mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 mt-4">Không thể sử dụng lời mời</h1>
            <p className="text-sm text-[#64748B] mt-2">{error}</p>
            <Link to="/" className="mt-6 inline-block text-sm font-semibold text-[#2563EB] hover:underline">
              Quay về trang chủ
            </Link>
          </>
        ) : (
          <>
            <MailOpen className="w-12 h-12 text-[#2563EB] mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 mt-4">Lời mời tham gia</h1>
            <p className="text-sm text-[#64748B] mt-2">
              <strong>{preview?.invited_by_name}</strong> mời bạn tham gia <strong>{preview?.community_name}</strong> với vai trò{" "}
              <span className="text-[#2563EB] font-semibold">{preview?.role_name}</span>.
            </p>
            {preview?.message && (
              <div className="mt-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-slate-700 italic">
                "{preview.message}"
              </div>
            )}

            {user ? (
              <button
                onClick={handleAccept}
                disabled={accepting}
                className="mt-6 w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
              >
                {accepting ? "Đang xử lý..." : "Chấp nhận lời mời"}
              </button>
            ) : (
              <Link
                to={`/login`}
                className="mt-6 inline-flex items-center justify-center w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
              >
                Đăng nhập để chấp nhận lời mời
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
};