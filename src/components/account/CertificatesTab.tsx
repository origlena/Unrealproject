import React, { Suspense, lazy, useState } from 'react';
import { Certificate } from '../../types';
import { Award, ShieldCheck, ExternalLink, RefreshCw, Calendar, User, ArrowRight } from 'lucide-react';

const CertificateModal = lazy(() =>
  import('../certificate/CertificateModal').then((m) => ({ default: m.CertificateModal }))
);

interface CertificatesTabProps {
  certificates: Certificate[];
  loading: boolean;
  navigate: (path: string) => void;
}

export const CertificatesTab: React.FC<CertificatesTabProps> = ({
  certificates,
  loading,
  navigate,
}) => {
  const [selectedCertForModal, setSelectedCertForModal] = useState<Certificate | null>(null);

  return (
    <div className="space-y-6">
      {/* Header with Public Verification Link */}
      <div className="p-6 bg-white rounded-xl border border-[#E1EAE1] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#111C15]" />
            <h2 className="text-lg font-bold text-[#111C15]">
              Earned STEM Build Certificates
            </h2>
          </div>
          <p className="text-xs text-[#5B6B60] mt-1">
            Official verifiable credentials awarded by CraftoLearn mentors after successful project build review.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/verify-certificate')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-[#0D5C23]" />
          <span>Public Verification Registry</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 bg-white rounded-xl border border-[#E1EAE1] flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-6 h-6 animate-spin text-[#111C15]" />
          <span className="text-xs text-[#5B6B60] font-medium">Loading credentials...</span>
        </div>
      ) : certificates.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((cert) => (
            <div
              key={cert.certificateId}
              className="p-5 bg-white border border-[#E1EAE1] rounded-xl flex flex-col justify-between gap-4 hover:border-[#C8C8C0] hover:shadow-md transition-all shadow-2xs group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  {cert.status === 'revoked' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#EEF4EE] text-[#111C15] text-[10px] font-bold uppercase tracking-wider rounded-md border border-[#E1EAE1]">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                      Revoked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#EEF4EE] text-[#111C15] text-[10px] font-bold uppercase tracking-wider rounded-md border border-[#E1EAE1]">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      Verified &amp; Issued
                    </span>
                  )}
                  <span className="text-[11px] font-mono font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded">
                    {cert.certificateId}
                  </span>
                </div>

                <h4 className="text-base font-bold text-[#111C15] group-hover:text-[#111C15] transition-colors leading-snug">
                  {cert.projectNameSnapshot}
                </h4>

                <div className="space-y-1 text-xs text-[#5B6B60]">
                  <p className="flex items-center gap-1.5 text-[11px]">
                    <User className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-semibold text-stone-700">{cert.studentNameSnapshot}</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-[11px]">
                    <Calendar className="w-3.5 h-3.5 text-stone-400" />
                    <span>
                      Issued on {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString('en-IN', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      }) : 'N/A'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCertForModal(cert)}
                  className="px-4 py-2 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>View Certificate</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate(`/verify-certificate/${encodeURIComponent(cert.certificateId)}`)}
                  className="px-3 py-2 bg-stone-50 border border-[#E1EAE1] hover:bg-stone-100 text-stone-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                  title="Verify on Registry"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-stone-500" />
                  <span>Verify</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 sm:p-12 bg-white rounded-xl border border-[#E1EAE1] text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-xl bg-[#EEF4EE] text-[#111C15] flex items-center justify-center mx-auto ring-4 ring-[#E3F4E0]">
            <Award className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-[#111C15]">No certificates earned yet</h3>
            <p className="text-xs text-[#5B6B60]">
              Complete your hardware project build, submit photos & code for instructor evaluation in the Learn Hub, and earn verified STEM credentials.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/learn')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <span>Explore Digital Labs</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Certificate Viewer Modal */}
      {selectedCertForModal && (
        <Suspense fallback={null}>
          <CertificateModal
            isOpen={!!selectedCertForModal}
            onClose={() => setSelectedCertForModal(null)}
            certificate={selectedCertForModal}
            navigate={navigate}
          />
        </Suspense>
      )}
    </div>
  );
};
