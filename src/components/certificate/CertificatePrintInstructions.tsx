import React from 'react';
import { Printer, Store } from 'lucide-react';

interface CertificatePrintInstructionsProps {
  compact?: boolean;
}

export const CertificatePrintInstructions: React.FC<CertificatePrintInstructionsProps> = ({
  compact = false,
}) => {
  return (
    <div
      className={`print:hidden bg-white border border-[#E5E7EB] rounded-xl text-[#334155] ${
        compact ? 'px-3.5 py-2.5 space-y-2 text-[11px]' : 'px-4 py-3.5 space-y-2.5 text-xs'
      }`}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            <span>Home Print / Save PDF</span>
          </p>
          <p className="leading-relaxed">
            Click <strong>Print Certificate</strong> → choose <strong>Save as PDF</strong> or your printer → print on <strong>A4 paper sideways (landscape)</strong>, use <strong>thick paper/card</strong> if printing at home, set <strong>Margins: None</strong>, <strong>Background graphics ON</strong>, and <strong>Scale 100% / Actual size</strong>.
          </p>
        </div>

        <div className="space-y-1">
          <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span>Print Shop Instructions</span>
          </p>
          <p className="leading-relaxed">
            Save the PDF on your <strong>phone or USB drive</strong> and take it to a print shop. Ask for an <strong>A4 sideways (landscape) colour print on thick paper/card (250–300 GSM matte/glossy recommended)</strong> at <strong>Actual size 100%</strong> (do not shrink/fit). Check your <strong>name, date, kit/project name, and QR code</strong> before printing.
          </p>
        </div>
      </div>

      <p className="text-[11px] text-[#475569] border-t border-[#F1F5F9] pt-2 leading-relaxed">
        <strong className="text-[#334155]">Hinglish note:</strong> PDF save karke phone/USB se print shop le jaayein — A4 sideways (landscape) colour print, thick paper/card (250–300 GSM), Actual size 100% (shrink/fit nahi), aur print se pehle naam, date, kit/project name aur QR code check kar lein.
      </p>
    </div>
  );
};
