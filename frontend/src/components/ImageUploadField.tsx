import React, { useRef, useState } from "react";
import { Upload, X, Loader2, Image as ImageIcon } from "lucide-react";
import { api } from "../api/axiosClient";

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  variant?: "cover" | "avatar";
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  value,
  onChange,
  variant = "cover",
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("Ảnh vượt quá giới hạn 5MB.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await api.post("/upload/image", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onChange(data.url);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Tải ảnh lên thất bại.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700">{label}</label>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        {/* Preview */}
        <div
          className={`relative border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden flex items-center justify-center shrink-0 ${
            variant === "avatar" ? "w-20 h-20 rounded-full" : "w-44 h-24 rounded-xl"
          }`}
        >
          {value ? (
            <>
              <img src={value} alt="Preview" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onChange("")}
                title="Xóa ảnh"
                className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <ImageIcon className="w-6 h-6 text-[#94A3B8]" />
          )}
        </div>

        {/* Controls */}
        <div className="flex-1 w-full space-y-2">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="h-9 px-3.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải lên...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" /> Chọn ảnh từ máy
                </>
              )}
            </button>
            <span className="text-xs text-[#64748B]">JPG, PNG, WEBP (tối đa 5MB)</span>
          </div>

          <input
            type="url"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Hoặc dán đường dẫn ảnh (https://...)"
            className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] text-xs"
          />
          {error && <p className="text-xs text-[#E63946]">{error}</p>}
        </div>
      </div>
    </div>
  );
};