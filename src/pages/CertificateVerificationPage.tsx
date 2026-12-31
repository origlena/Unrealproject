import React, { useState, useEffect } from 'react';
import { certificateService } from '../services/certificateService';
import { PublicCertificateVerification } from '../types';
import { Logo } from '../components/common/Logo';
import { loadCertificateFonts, loadMonoFont } from '../utils/lazyFonts';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  CheckCircle2,
  Calendar,
  User,
  Cpu,
  Award,
  ArrowRight,
  ExternalLink,
  Lock,
  RefreshCw,
  Eye,
  Layers,
  Sparkles,
} from 'lucide-react';

interface CertificateVerificationPageProps {
  certificateId?: string;
  navigate: (path: string) => void;
}

export const CertificateVerificationPage: React.FC<CertificateVerificationPageProps> = ({
  certificateId: initialId,
  navigate,
}) => {
  const [searchInput, setSearchInput] = useState(initialId || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicCertificateVerification | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    loadCertificateFonts();
    loadMonoFont();
  }, []);

  const performLookup = async (idToLookup: string) => {
    const cleanId = idToLookup.trim();
    if (!cleanId) return;

    try {
      setLoading(true);
      setHasSearched(true);
      const verification = await certificateService.verifyCertificate(cleanId);
      setResult(verification);
    } catch (err) {
      console.error('Error during certificate verification:', err);
      setResult({
        isValid: false,
        status: 'ERROR',
        verifiedAt: new Date().toISOString(),
        message: 'The credential registry is temporarily unavailable. Please try again shortly.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialId) {
      setSearchInput(initialId);
      performLookup(initialId);
    }
  }, [initialId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      navigate(`/verify-certificate/${searchInput.trim().toUpperCase()}`);
      performLookup(searchInput.trim());
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Compact Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#2563EB]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Credential Registry
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              Verify CraftoLearn Certificate
            </h1>

            <p className="text-[#334155] text-xs sm:text-sm max-w-xl leading-relaxed">
              Validate the authenticity of hardware mastery certificates issued to STEM students and builders.
            </p>
          </div>
          <Logo variant="full" size="sm" className="self-start sm:self-end shrink-0" />
        </div>

        {/* Verification Lookup Form */}
        <form
          onSubmit={handleSearchSubmit}
          className="p-2 bg-white border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row items-center gap-2"
        >
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-[#334155] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value.toUpperCase())}
              placeholder="CL-CERT-2026-XXXXXX"
              className="w-full h-10 pl-9 pr-3 bg-[#F7F8FA] sm:bg-transparent rounded-lg text-sm font-mono font-bold text-[#0F172A] uppercase placeholder:font-mono placeholder:text-[#334155]/60 focus:outline-hidden"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !searchInput.trim()}
            className="w-full sm:w-auto h-10 px-5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            {loading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-white" />
            )}
            <span>Verify Credential</span>
          </button>
        </form>

        {/* Loading State */}
        {loading && (
          <div className="p-10 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-2 skeleton-shimmer">
            <RefreshCw className="w-6 h-6 text-[#334155] animate-spin mx-auto" />
            <p className="text-xs font-mono font-semibold text-[#334155]">
              Querying credential registry...
            </p>
          </div>
        )}

        {!loading && hasSearched && result && (
          <div>
            {result.isValid ? (
              <div className="bg-white border-2 border-emerald-600/80 rounded-3xl p-6 sm:p-8 shadow-md space-y-6">
                {/* Verified Header Badge */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-100">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800 shrink-0">
                      <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700 block">
                        Official Status
                      </span>
                      <h3 className="text-lg font-black text-stone-950 flex items-center gap-2">
                        Authentic & Verified Credential
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span className="px-3.5 py-1.5 bg-stone-100 border border-stone-200 rounded-xl font-mono text-xs font-bold text-stone-800">
                      {result.certificateId}
                    </span>
                    {result.certificateId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/certificate/${result.certificateId}`)}
                        className="px-3.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Document</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Verified Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-stone-500" />
                      Recipient Name
                    </span>
                    <p className="text-base font-extrabold text-stone-900">
                      {result.studentName}
                    </p>
                  </div>

                  <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-stone-500" />
                      Date of Award
                    </span>
                    <p className="text-base font-extrabold text-stone-900">
                      {result.issuedAt
                        ? new Date(result.issuedAt).toLocaleDateString('en-US', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })
                        : 'Verified'}
                    </p>
                  </div>

                  {/* Rich Project Details Milestone Card */}
                  <div className="p-5 bg-gradient-to-br from-stone-50 to-stone-100/70 border border-stone-200 rounded-2xl space-y-3 sm:col-span-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                        STEM Project Milestone & Hardware Details
                      </span>

                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="px-2.5 py-0.5 bg-white border border-stone-300 text-stone-700 rounded-md font-bold">
                          Track: {result.projectCategory || 'Embedded Robotics & IoT'}
                        </span>
                        <span className="px-2.5 py-0.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-md font-bold">
                          Rigor: {result.projectDifficulty || 'Intermediate (Level 2)'}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-base sm:text-lg font-extrabold text-stone-950">
                      {result.projectName}
                    </h4>

                    {result.projectDescription && (
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {result.projectDescription}
                      </p>
                    )}

                    {/* Evaluated Competency Chips */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-stone-400 block">
                        Verified Technical Competencies:
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(result.projectSkills && result.projectSkills.length > 0
                          ? result.projectSkills
                          : [
                              'Circuit Schematics & Soldering',
                              'Microcontroller Programming',
                              'Sensor & Actuator Calibration',
                              'Hardware QA Validation',
                            ]
                        ).slice(0, 4).map((skill, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-1.5 p-2 bg-white border border-stone-200 rounded-xl text-[10px] font-bold text-stone-800 shadow-2xs"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate" title={skill}>{skill}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dual Signatories Snapshot */}
                {result.signatoriesSnapshot && result.signatoriesSnapshot.length > 0 && (
                  <div className="space-y-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                      Authorized Signatories
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {result.signatoriesSnapshot
                        .filter((sig) => sig && sig.enabled !== false && sig.name)
                        .slice(0, 2)
                        .map((sig, idx) => (
                          <div
                            key={sig.id || idx}
                            className="p-4 bg-[#F7F8FA] border border-[#E5E7EB] rounded-2xl flex flex-col items-start gap-1.5"
                          >
                            {sig.signatureUrl && (
                              <img
                                src={sig.signatureUrl}
                                alt={`${sig.name} signature`}
                                className="h-9 max-w-[160px] object-contain"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <p className="text-sm font-extrabold text-[#0F172A]">{sig.name}</p>
                            <p className="text-[11px] font-bold text-[#2563EB]">
                              {sig.title || sig.designation}
                            </p>
                            {sig.organization && (
                              <p className="text-[10px] text-[#334155]">{sig.organization}</p>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Issuing Authority Statement */}
                <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl flex items-start gap-3 text-xs text-emerald-950">
                  <Award className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold block">
                      Issuing Authority: {result.issuerName || 'CraftoLearn by Origlena'}
                    </span>
                    <p className="text-emerald-800/90 text-[11px] leading-relaxed">
                      This record matches the immutable credential snapshot registered in the CraftoLearn verification database.
                    </p>
                  </div>
                </div>

                {/* Privacy Protection Notice */}
                <div className="flex items-center gap-2 text-xs text-stone-400 pt-2 border-t border-stone-100">
                  <Lock className="w-3.5 h-3.5 text-stone-400" />
                  <span>
                    To protect student privacy, personal identifiers (email, phone, address, raw submissions) are withheld from public view.
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5 text-center">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 mx-auto">
                  <ShieldAlert className="w-7 h-7" />
                </div>

                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-stone-900">
                    {result.status === 'REVOKED'
                      ? 'Certificate Revoked'
                      : result.status === 'ERROR'
                      ? 'Verification Unavailable'
                      : 'Certificate Not Found'}
                  </h3>
                  <p className="text-xs text-stone-600 max-w-md mx-auto leading-relaxed">
                    {result.message}
                  </p>
                </div>

                <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl max-w-md mx-auto text-left text-xs text-stone-600 space-y-1.5">
                  <span className="font-bold text-stone-800 block">Verification Tips:</span>
                  <ul className="list-disc pl-4 space-y-1 text-stone-600 text-[11px]">
                    <li>Ensure the Certificate ID matches <strong className="font-mono text-stone-800">CL-CERT-YYYY-XXXXXX</strong> (or legacy <strong className="font-mono text-stone-800">ORI-CERT-YYYY-XXXXXX</strong>).</li>
                    <li>Check for typographical errors in the random alphanumeric suffix.</li>
                    <li>Contact CraftoLearn support if you believe this is in error.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Informational Guidance Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
          <div className="p-5 bg-white border border-stone-200 rounded-2xl space-y-2">
            <span className="text-xs font-bold text-stone-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              How Certificates are Issued
            </span>
            <p className="text-xs text-stone-600 leading-relaxed">
              Certificates are awarded exclusively after student build evidence (hardware photos, video demos, firmware) is individually evaluated and approved by a CraftoLearn technical mentor.
            </p>
          </div>

          <div className="p-5 bg-white border border-stone-200 rounded-2xl space-y-2">
            <span className="text-xs font-bold text-stone-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600" />
              STEM Skill Accreditations
            </span>
            <p className="text-xs text-stone-600 leading-relaxed">
              Every verified certificate represents real physical prototyping, embedded computing literacy, and hands-on robotics engineering problem solving.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

