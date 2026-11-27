import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { api } from "../../api/axiosClient";

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Đang xác thực email của bạn...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Liên kết xác thực thiếu mã token hoặc không hợp lệ.");
      return;
    }

    api
      .post("/auth/verify-email", { token })
      .then((res) => {
        setStatus("success");
        setMessage(res.data?.message || "Xác thực email thành công!");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err?.response?.data?.message || "Liên kết xác thực đã hết hạn hoặc không hợp lệ.");
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center shadow-sm">
        {status === "loading" && <Loader2 className="w-12 h-12 text-[#2563EB] animate-spin mx-auto" />}
        {status === "success" && <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto" />}
        {status === "error" && <XCircle className="w-12 h-12 text-[#E63946] mx-auto" />}

        <h1 className="text-xl font-bold text-slate-900 mt-4">
          {status === "loading" && "Đang xác thực..."}
          {status === "success" && "Xác thực thành công"}
          {status === "error" && "Xác thực thất bại"}
        </h1>
        <p className="text-sm text-[#64748B] mt-2">{message}</p>

        {status !== "loading" && (
          <Link
            to="/login"
            className="mt-6 inline-flex items-center justify-center w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition"
          >
            Đi tới trang Đăng nhập
          </Link>
        )}
      </div>
    </div>
  );
};