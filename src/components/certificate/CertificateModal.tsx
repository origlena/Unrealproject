import React, { useState } from 'react';
import { Certificate } from '../../types';
import { CertificateTemplate, ScaledCertificatePreview } from './CertificateTemplate';
import { OrderPrintedCertificateButton } from './OrderPrintedCertificate';
import { canOrderPrintedCertificate } from '../../utils/printedCertificateOrder';
import { useAuth } from '../../context/AuthContext';
import {
  buildCanonicalVerificationUrl,
  buildLinkedInAddToProfileUrl,
  buildLinkedInPostUrl,
} from '../../utils/certificateShare';
import {
  X,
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
  const { currentUser } = useAuth();
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  if (!isOpen || !certificate) return null;

  const isRevoked = certificate.status === 'revoked';
  const canOrderPrinted = canOrderPrintedCertificate(certificate);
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
                Certificate of Achievement
              </h3>
              <p className="text-[10px] sm:text-xs text-stone-500 font-mono">
                ID: {certificate.certificateId}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canOrderPrinted && (
              <OrderPrintedCertificateButton
                certificate={certificate}
                defaultName={currentUser?.displayName || undefined}
                defaultPhone={currentUser?.phone || undefined}
                className="flex-1 sm:flex-initial"
              />
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="p-1.5 sm:p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer shrink-0"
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

        {/* Modal Footer Note & Secondary Links */}
        <div className="p-3 sm:p-4 bg-stone-50 border-t border-stone-100 space-y-2.5 print:hidden">
          {isRevoked ? (
            <p className="text-center text-[11px] sm:text-xs text-rose-700 font-semibold">
              This certificate has been revoked and cannot be ordered or downloaded.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-2 text-[11px] sm:text-xs text-[#475569]">
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 font-medium hover:text-[#0F172A] transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy verify link</span>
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
                    className="inline-flex items-center gap-1 font-medium hover:text-[#0F172A] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Verify registry</span>
                  </button>
                )}

                {canOrderPrinted && (
                  <>
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#0F172A] underline underline-offset-4 decoration-[#CBD5E1] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdf ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Preparing PDF...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={downloadingPng}
                      onClick={handleDownloadPng}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#0F172A] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPng ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      <span>PNG</span>
                    </button>
                  </>
                )}
              </div>

              {canOrderPrinted && (
                <div className="flex items-center gap-x-3.5">
                  <a
                    href={linkedInPostUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium hover:text-[#0F172A] transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Post</span>
                  </a>
                  <a
                    href={linkedInProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0A66C2] hover:text-[#004182] transition-colors"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Add to LinkedIn</span>
                  </a>
                </div>
              )}
            </div>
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
