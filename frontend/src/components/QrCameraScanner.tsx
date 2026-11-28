import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff } from "lucide-react";

interface QrCameraScannerProps {
  onScanSuccess: (decodedText: string) => void;
}

export const QrCameraScanner: React.FC<QrCameraScannerProps> = ({ onScanSuccess }) => {
  const [active, setActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const containerId = "eventhub-qr-reader";

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Bỏ qua lỗi khi camera đã dừng
      }
      scannerRef.current = null;
    }
    setActive(false);
  };

  const startCamera = async () => {
    setCamError(null);
    setActive(true);
    // Chờ DOM render div#eventhub-qr-reader
    setTimeout(async () => {
      try {
        const html5QrCode = new Html5Qrcode(containerId);
        scannerRef.current = html5QrCode;
        await html5QrCode.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            const now = Date.now();
            // Chống quét trùng cùng 1 mã trong 2.5 giây
            if (
              lastScannedRef.current.code === decodedText &&
              now - lastScannedRef.current.time < 2500
            ) {
              return;
            }
            lastScannedRef.current = { code: decodedText, time: now };
            onScanSuccess(decodedText.trim());
          },
          () => {}
        );
      } catch (err: any) {
        setCamError(
          err?.message || "Không thể truy cập Camera. Vui lòng cấp quyền Camera cho trình duyệt."
        );
        setActive(false);
      }
    }, 100);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Quét QR bằng Camera</h3>
          <p className="text-xs text-[#64748B]">Đưa mã QR trên vé điện tử vào khung hình.</p>
        </div>
        {!active ? (
          <button
            type="button"
            onClick={startCamera}
            className="h-9 px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4" /> Bật Camera
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="h-9 px-3.5 rounded-xl border border-red-200 text-[#E63946] hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <CameraOff className="w-4 h-4" /> Tắt Camera
          </button>
        )}
      </div>

      {camError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[#E63946] text-xs">
          {camError}
        </div>
      )}

      {active && (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-black">
          <div id={containerId} className="w-full max-w-sm mx-auto" />
        </div>
      )}
    </div>
  );
};