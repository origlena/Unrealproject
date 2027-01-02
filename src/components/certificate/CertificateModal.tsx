import React, { useState } from 'react';
import { Certificate } from '../../types';
import { CertificateTemplate, ScaledCertificatePreview } from './CertificateTemplate';
import { CertificatePrintInstructions } from './CertificatePrintInstructions';
import {
  buildCanonicalVerificationUrl,
  buildLinkedInAddToProfileUrl,
  buildLinkedInPostUrl,
} from '../../utils/certificateShare';
import {
  X,
  Printer,
  Download,
  Check,
  ExternalLink,
  ShieldCheck,
  Copy,
  RefreshCw,
  Image as ImageIcon,
  Share2,
  Award,
} from 'lucide-react';

interface CertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificate: Certificate | null;
  navigate?: (path: string) => void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  isOpen,
  onClose,
  certificate,
  navigate,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  if (!isOpen || !certificate) return null;

  const isRevoked = certificate.status === 'revoked';
  const verificationPath = `/verify-certificate/${certificate.certificateId}`;
  const verificationUrl =
    certificate.verificationUrl || buildCanonicalVerificationUrl(certificate.certificateId);
  const linkedInPostUrl = buildLinkedInPostUrl(certificate);
  const linkedInProfileUrl = buildLinkedInAddToProfileUrl(certificate);
  const certElementId = 'certificate-canvas';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(verificationUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      const filename = `CraftoLearn-Certificate-${certificate.certificateId}.pdf`;
      const { downloadCertificatePdf } = await import('../../utils/pdfExport');
      await downloadCertificatePdf(certElementId, filename);
    } catch (err) {
      console.error('Error downloading PDF:', err);
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    try {
      setDownloadingPng(true);
      const filename = `CraftoLearn-Certificate-${certificate.certificateId}.png`;
      const { downloadCertificatePng } = await import('../../utils/pdfExport');
      await downloadCertificatePng(certElementId, filename);
    } catch (err) {
      console.error('Error downloading PNG:', err);
    } finally {
      setDownloadingPng(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="certificate-modal-backdrop fixed inset-0 z-50 overflow-y-auto bg-stone-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-6 print:p-0 print:bg-white print:backdrop-blur-none print:static print:block">
      <div className="relative w-full max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col my-auto print:border-none print:shadow-none print:rounded-none print:w-full print:max-w-none">
        
        {/* Modal Top Action Bar (Hidden during print) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 md:p-5 border-b border-stone-200 bg-stone-50 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-stone-900">
                Official Completion Certificate
              </h3>
              <p className="text-[10px] sm:text-xs text-stone-500 font-mono">
                ID: {certificate.certificateId}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-[11px] sm:text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
              title="Copy public verification URL"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-stone-500" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            {navigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(verificationPath);
                }}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 text-[11px] sm:text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                <span>Verify Registry</span>
              </button>
            )}

            {!isRevoked && (
              <>
                {/* Direct PNG Download */}
                <button
                  type="button"
                  disabled={downloadingPng}
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-[11px] sm:text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  title="Download high-resolution PNG image"
                >
                  {downloadingPng ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-[#0D5C23]" />
                  )}
                  <span>PNG</span>
                </button>

                <a
                  href={linkedInPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] sm:text-xs font-bold rounded-xl transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-sky-700" />
                  <span className="hidden sm:inline">Post</span>
                </a>

                <a
                  href={linkedInProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 bg-[#0A66C2] hover:bg-[#004182] text-white text-[11px] sm:text-xs font-bold rounded-xl transition-colors"
                  title="Add credential to LinkedIn Profile"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Add to LinkedIn</span>
                  <span className="md:hidden">LinkedIn</span>
                </a>

                {/* Direct PDF Download */}
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-[11px] sm:text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                  title="Save high-resolution A4 landscape PDF for print shop"
                >
                  {downloadingPdf ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-stone-200" />
                      <span>Save PDF (Download PDF)</span>
                    </>
                  )}
                </button>

                {/* Primary Browser Print / Print Dialog */}
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] sm:text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                  title="Open print dialog for A4 landscape certificate"
                >
                  <Printer className="w-3.5 h-3.5 text-white" />
                  <span>Print Certificate</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
              title="Close viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Display Area (wrapped for print only when active/valid) */}
        <div
          className={`${
            isRevoked
              ? 'p-2 sm:p-5 md:p-6 bg-[#F7F7F5] print:hidden'
              : 'certificate-print-wrapper p-2 sm:p-5 md:p-6 bg-[#F7F7F5] print:p-0 print:bg-white'
          }`}
        >
          <ScaledCertificatePreview>
            <CertificateTemplate
              elementId={certElementId}
              certificate={certificate}
              verificationUrl={verificationUrl}
            />
          </ScaledCertificatePreview>
        </div>

        {/* Modal Footer Note & Offline Print Shop Instructions */}
        <div className="p-2.5 sm:p-3.5 bg-stone-50 border-t border-stone-100 space-y-2 print:hidden">
          {isRevoked ? (
            <p className="text-center text-[11px] sm:text-xs text-rose-700 font-semibold">
              This certificate has been revoked and cannot be printed or exported.
            </p>
          ) : (
            <>
              <CertificatePrintInstructions compact />
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-600">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Tamper-proof credential snapshot stored on CraftoLearn verified registry.</span>
              </div>
            </>
          )}
        </div>
        {isRevoked && (
          <div className="hidden print:block p-8 text-center text-sm font-semibold text-rose-800">
            This certificate has been revoked and cannot be printed.
          </div>
        )}
      </div>
    </div>
  );
};
