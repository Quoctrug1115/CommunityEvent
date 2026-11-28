import React, { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import { Download, FileText, Calendar, MapPin, Ticket } from "lucide-react";

export interface TicketDownloadData {
  ticket_reference: string;
  event_title: string;
  start_time: string;
  venue_name?: string | null;
  attendee_name: string;
  status: string;
  /** Render sẵn phần mã QR (VD: <QRCodeSVG value={...} size={180} />) */
  qrElement: React.ReactNode;
}

export const TicketDownloadCard: React.FC<TicketDownloadData> = ({
  ticket_reference,
  event_title,
  start_time,
  venue_name,
  attendee_name,
  status,
  qrElement,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState<"png" | "pdf" | null>(null);

  const capturePng = async () => {
    if (!cardRef.current) throw new Error("Không tìm thấy thẻ vé");
    return await toPng(cardRef.current, {
      cacheBust: true,
      pixelRatio: 2,
      backgroundColor: "#ffffff",
    });
  };

  const handleDownloadPng = async () => {
    setExporting("png");
    try {
      const dataUrl = await capturePng();
      const link = document.createElement("a");
      link.download = `EventHub-Ticket-${ticket_reference}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      alert("Không thể xuất ảnh vé PNG. Vui lòng thử lại.");
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExporting("pdf");
    try {
      const dataUrl = await capturePng();
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const imgProps = pdf.getImageProperties(dataUrl);
      const margin = 12;
      const pdfWidth = pageWidth - margin * 2;
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

      pdf.addImage(dataUrl, "PNG", margin, 15, pdfWidth, pdfHeight);
      pdf.save(`EventHub-Ticket-${ticket_reference}.pdf`);
    } catch {
      alert("Không thể xuất vé PDF. Vui lòng thử lại.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Vùng thẻ vé sẽ được chụp để xuất PNG / PDF */}
      <div
        ref={cardRef}
        className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm max-w-sm mx-auto"
      >
        <div className="bg-[#2563EB] px-5 py-4 text-white">
          <div className="flex items-center justify-between text-xs opacity-90">
            <span className="font-semibold tracking-wide uppercase">EventHub E-Ticket</span>
            <Ticket className="w-4 h-4" />
          </div>
          <h3 className="text-base font-bold mt-1 leading-snug">{event_title}</h3>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex justify-center py-2 bg-[#F8FAFC] rounded-xl border border-dashed border-[#CBD5E1]">
            {qrElement}
          </div>

          <div className="text-center">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Mã vé Check-in</div>
            <div className="text-xl font-mono font-bold text-[#2563EB] tracking-widest mt-0.5">
              {ticket_reference}
            </div>
          </div>

          <div className="border-t border-dashed border-[#E2E8F0] pt-3 space-y-2 text-xs text-slate-700">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Người tham dự:</span>
              <span className="font-semibold text-slate-900">{attendee_name}</span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="text-[#64748B] inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Thời gian:
              </span>
              <span className="font-medium text-right">
                {new Date(start_time).toLocaleString("vi-VN")}
              </span>
            </div>
            {venue_name && (
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#64748B] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> Địa điểm:
                </span>
                <span className="font-medium text-right truncate max-w-[180px]">{venue_name}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#64748B]">Trạng thái:</span>
              <span className="font-semibold text-[#10B981] uppercase">{status}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Nút tải PNG & PDF */}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          disabled={exporting !== null}
          onClick={handleDownloadPng}
          className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          {exporting === "png" ? "Đang tạo PNG..." : "Tải vé PNG"}
        </button>

        <button
          type="button"
          disabled={exporting !== null}
          onClick={handleDownloadPdf}
          className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <FileText className="w-4 h-4 text-[#E63946]" />
          {exporting === "pdf" ? "Đang tạo PDF..." : "Tải vé PDF"}
        </button>
      </div>
    </div>
  );
};