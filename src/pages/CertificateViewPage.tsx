import React, { useState, useEffect } from 'react';
import { certificateService } from '../services/certificateService';
import { Certificate } from '../types';
import { CertificateTemplate, ScaledCertificatePreview } from '../components/certificate/CertificateTemplate';
import { OrderPrintedCertificateButton } from '../components/certificate/OrderPrintedCertificate';
import { canOrderPrintedCertificate } from '../utils/printedCertificateOrder';
import { useAuth } from '../context/AuthContext';
import {
  buildCanonicalVerificationUrl,
  buildLinkedInAddToProfileUrl,
  buildLinkedInPostUrl,
} from '../utils/certificateShare';
import { loadCertificateFonts, loadMonoFont } from '../utils/lazyFonts';
import {
  ShieldCheck,
  Download,
  Copy,
  Check,
  ArrowLeft,
  RefreshCw,
  ExternalLink,
  Lock,
  Image as ImageIcon,
  Share2,
  Award,
} from 'lucide-react';

interface CertificateViewPageProps {
  certificateId: string;
  navigate: (path: string) => void;
}

export const CertificateViewPage: React.FC<CertificateViewPageProps> = ({
  certificateId,
  navigate,
}) => {
  const { currentUser } = useAuth();
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    loadCertificateFonts();
    loadMonoFont();
    const fetchCert = async () => {
      if (!certificateId) {
        setError('No certificate ID specified.');
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const cert = await certificateService.getCertificateByCertificateId(certificateId);
        if (!cert) {
          setError('Certificate not found in registry.');
        } else {
          setCertificate(cert);
        }
      } catch (err: any) {
        console.error('Error fetching certificate:', err);
        setError('Failed to load certificate record.');
      } finally {
        setLoading(false);
      }
    };

    fetchCert();
  }, [certificateId]);

  const certElementId = 'certificate-canvas';

  const handleDownloadPdf = async () => {
    if (!certificate) return;
    try {
      setDownloadingPdf(true);
      const filename = `CraftoLearn-Certificate-${certificate.certificateId}.pdf`;
      const { downloadCertificatePdf } = await import('../utils/pdfExport');
      await downloadCertificatePdf(certElementId, filename);
    } catch (err) {
      console.error('Error downloading PDF:', err);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!certificate) return;
    try {
      setDownloadingPng(true);
      const filename = `CraftoLearn-Certificate-${certificate.certificateId}.png`;
      const { downloadCertificatePng } = await import('../utils/pdfExport');
      await downloadCertificatePng(certElementId, filename);
    } catch (err) {
      console.error('Error downloading PNG:', err);
    } finally {
      setDownloadingPng(false);
    }
  };

  const verificationUrl =
    certificate?.verificationUrl ||
    buildCanonicalVerificationUrl(certificate?.certificateId || certificateId);
  const linkedInPostUrl = certificate ? buildLinkedInPostUrl(certificate) : '#';
  const linkedInProfileUrl = certificate ? buildLinkedInAddToProfileUrl(certificate) : '#';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(verificationUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-stone-400 animate-spin mx-auto" />
          <p className="text-sm font-bold text-stone-700">Loading Certificate...</p>
        </div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-stone-900">Certificate Not Found</h2>
          <p className="text-xs text-stone-600">
            {error || 'The requested certificate could not be located in our registry.'}
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate(`/verify-certificate/${certificateId}`)}
              className="w-full py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors"
            >
              Verify in Public Registry
            </button>
            <button
              type="button"
              onClick={() => navigate('/learn')}
              className="w-full py-2.5 border border-stone-200 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-100 transition-colors"
            >
              Return to Learn Hub
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isRevoked = certificate.status === 'revoked';
  const canOrderPrinted = canOrderPrintedCertificate(certificate);

  return (
    <div className="min-h-screen bg-[#F7F8FA] py-5 sm:py-8 px-3 sm:px-6 lg:px-8 print:p-0 print:bg-white print:min-h-0">
      <div className="max-w-[1160px] mx-auto space-y-5 print:max-w-none print:space-y-0">
        {/* Top Navigation & Primary Action (Hidden in Print) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 bg-white border border-[#E5E7EB] rounded-xl print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/account')}
              aria-label="Back"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-[#E5E7EB] hover:border-[#C8C8C0] hover:bg-[#F7F8FA] rounded-lg text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer shrink-0"
              title="Back to Account"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F172A] flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${isRevoked ? 'bg-rose-600' : 'bg-[#059669]'}`} />
                <ShieldCheck className={`w-3.5 h-3.5 ${isRevoked ? 'text-rose-600' : 'text-[#059669]'}`} />
                {isRevoked ? 'Revoked Credential' : 'Verified STEM Credential'}
              </span>
              <h2 className="text-sm font-bold text-[#0F172A] truncate">
                {certificate.projectNameSnapshot}
              </h2>
              <p className="text-[11px] font-mono text-[#334155]">
                {certificate.certificateId}
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {canOrderPrinted && (
              <OrderPrintedCertificateButton
                certificate={certificate}
                defaultName={currentUser?.displayName || undefined}
                defaultPhone={currentUser?.phone || undefined}
                className="w-full sm:w-auto"
              />
            )}
          </div>
        </div>

        {/* Revoked Notice (Hidden in Print) */}
        {isRevoked && (
          <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold print:hidden">
            This certificate has been revoked and cannot be ordered or downloaded. Check the public verification page for current status.
          </div>
        )}

        {/* Responsive Scaled A4 Landscape Certificate Display (only wrapped for print when active/valid) */}
        <div
          className={`${
            isRevoked
              ? 'bg-white border border-[#E5E7EB] rounded-xl p-2 sm:p-5 print:hidden'
              : 'certificate-print-wrapper bg-white border border-[#E5E7EB] rounded-xl p-2 sm:p-5 print:border-none print:rounded-none print:p-0 print:bg-white'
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

        {/* Quiet Secondary Links Row (Hidden in Print) */}
        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 px-2 text-xs text-[#475569] print:hidden">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 font-medium hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                  <span className="text-[#059669]">Link copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy verify link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/verify-certificate/${certificate.certificateId}`)}
              className="inline-flex items-center gap-1.5 font-medium hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Public verification</span>
            </button>

            {canOrderPrinted && (
              <>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 font-medium text-[#475569] hover:text-[#0F172A] underline underline-offset-4 decoration-[#CBD5E1] transition-colors cursor-pointer disabled:opacity-50"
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
                  className="inline-flex items-center gap-1.5 font-medium hover:text-[#0F172A] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {downloadingPng ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>PNG...</span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Download PNG</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {canOrderPrinted && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <a
                href={linkedInPostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#475569] hover:text-[#0F172A] transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Post on LinkedIn</span>
              </a>
              <a
                href={linkedInProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#0A66C2] hover:text-[#004182] transition-colors"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Add to LinkedIn</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
