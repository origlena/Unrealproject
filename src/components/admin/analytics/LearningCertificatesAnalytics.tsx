import React from 'react';
import { ProjectSubmission, Certificate, UserProjectProgress } from '../../../types';
import { DateRangeFilter, isDateInRange } from '../../../services/adminAnalyticsService';
import {
  BookOpen,
  Award,
  MessageSquare,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  User,
} from 'lucide-react';

interface LearningCertificatesAnalyticsProps {
  progressList: UserProjectProgress[];
  submissions: ProjectSubmission[];
  certificates: Certificate[];
  filter: DateRangeFilter;
  onNavigateTab: (tab: string) => void;
}

export const LearningCertificatesAnalytics: React.FC<LearningCertificatesAnalyticsProps> = ({
  progressList,
  submissions,
  certificates,
  filter,
  onNavigateTab,
}) => {
  // Period data
  const periodProgress = progressList.filter((p) =>
    isDateInRange(p.updatedAt || p.lastAccessedAt, filter)
  );
  const periodSubmissions = submissions.filter((s) => isDateInRange(s.createdAt, filter));
  const periodCerts = certificates.filter(
    (c) => c.status !== 'revoked' && isDateInRange(c.issuedAt || c.createdAt, filter)
  );

  const inProgressCount = periodProgress.filter((p) => !p.isCompleted).length;
  const completedCount = periodProgress.filter((p) => p.isCompleted).length;

  const pendingSubmissions = submissions.filter((s) => s.status === 'pending');
  const approvedSubmissions = submissions.filter((s) => s.status === 'approved');
  const changesRequested = submissions.filter((s) => s.status === 'changes_requested');

  return (
    <div className="space-y-6">
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              In-Progress Labs
            </span>
            <BookOpen className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            {inProgressCount}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">Active build guides being read</p>
        </div>

        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Completed Projects
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            {completedCount}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">All modules finished</p>
        </div>

        <div
          onClick={() => onNavigateTab('feedback')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-amber-300 transition-all cursor-pointer space-y-1 group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              Pending Submissions
            </span>
            <Clock className="w-4 h-4 text-amber-600 group-hover:animate-spin" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            {pendingSubmissions.length}
          </p>
          <p className="text-[11px] text-amber-700 font-bold">Awaiting instructor review →</p>
        </div>

        <div
          onClick={() => onNavigateTab('certificates')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-purple-300 transition-all cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-800">
              Official Certificates
            </span>
            <Award className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            {periodCerts.length}
          </p>
          <p className="text-[11px] text-purple-700 font-bold">
            {certificates.filter((c) => c.status !== 'revoked').length} total verified credentials →
          </p>
        </div>
      </div>

      {/* Two Column Layout: Recent Submissions & Recent Certificates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Submissions */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-orange-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                Recent Student Project Submissions
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('feedback')}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
            >
              <span>Review Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {submissions.length === 0 ? (
            <div className="py-12 text-center text-stone-400 text-xs">
              No project submissions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {submissions.slice(0, 5).map((sub) => (
                <div
                  key={sub.id}
                  onClick={() => onNavigateTab('feedback')}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-stone-50/70 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 truncate">
                      {sub.userName || 'Student Maker'} •{' '}
                      <span className="text-stone-600 font-medium">{sub.projectTitle}</span>
                    </p>
                    <p className="text-[11px] text-stone-400 truncate mt-0.5">
                      {sub.userEmail} • {new Date(sub.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase shrink-0 ${
                      sub.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : sub.status === 'changes_requested'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {sub.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Issued Certificates */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-purple-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                Issued Credential Registry
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('certificates')}
              className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center gap-1 cursor-pointer"
            >
              <span>Certificate Settings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {certificates.length === 0 ? (
            <div className="py-12 text-center text-stone-400 text-xs">
              No certificates issued yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {certificates.slice(0, 5).map((cert) => (
                <div
                  key={cert.id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-stone-50/70 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-purple-950">
                        {cert.certificateId}
                      </span>
                      {cert.status === 'revoked' && (
                        <span className="px-1.5 py-0.2 bg-rose-100 text-rose-700 text-[9px] font-black uppercase rounded">
                          Revoked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-700 font-medium truncate mt-0.5">
                      {cert.studentNameSnapshot} •{' '}
                      <span className="text-stone-500">{cert.projectNameSnapshot}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-stone-400 font-mono block">
                      {new Date(cert.issuedAt).toLocaleDateString('en-IN')}
                    </span>
                    <a
                      href={`/verify-certificate/${cert.certificateId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] font-bold text-purple-700 hover:underline flex items-center gap-0.5 justify-end"
                    >
                      <span>Public Verify</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
