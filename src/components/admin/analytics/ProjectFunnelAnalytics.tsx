import React, { useState } from 'react';
import {
  ProjectAnalyticsSummary,
  FunnelStageData,
} from '../../../services/adminAnalyticsService';
import {
  Boxes,
  Filter,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Award,
  BookOpen,
  ArrowDown,
  Heart,
  FileCheck,
} from 'lucide-react';

interface ProjectFunnelAnalyticsProps {
  summaries: ProjectAnalyticsSummary[];
  funnelStages: FunnelStageData[];
  onSelectProjectForFunnel: (projectId: string | undefined) => void;
  selectedProjectId?: string;
}

export const ProjectFunnelAnalytics: React.FC<ProjectFunnelAnalyticsProps> = ({
  summaries,
  funnelStages,
  onSelectProjectForFunnel,
  selectedProjectId,
}) => {
  const [sortBy, setSortBy] = useState<
    'revenue' | 'purchases' | 'starts' | 'completions' | 'rate'
  >('revenue');

  const sortedSummaries = [...summaries].sort((a, b) => {
    if (sortBy === 'revenue') return b.verifiedRevenue - a.verifiedRevenue;
    if (sortBy === 'purchases') return b.verifiedPurchasesCount - a.verifiedPurchasesCount;
    if (sortBy === 'starts') return b.learningStartsCount - a.learningStartsCount;
    if (sortBy === 'completions') return b.learningCompletedCount - a.learningCompletedCount;
    if (sortBy === 'rate') return b.completionRate - a.completionRate;
    return 0;
  });

  const bottlenecks = summaries.filter((s) => s.hasBottleneck);

  return (
    <div className="space-y-6">
      {/* Funnel Visualizer Section */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
          <div>
            <div className="flex items-center gap-2">
              <Boxes className="w-4 h-4 text-orange-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                End-to-End Project Learning Funnel
              </h3>
            </div>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Tracking student journey from physical kit purchase to accredited certificate
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-stone-500 font-bold">Scope:</span>
            <select
              value={selectedProjectId || ''}
              onChange={(e) => onSelectProjectForFunnel(e.target.value || undefined)}
              className="px-3 py-1.5 bg-stone-50 border border-stone-200 text-stone-800 text-xs font-bold rounded-xl focus:outline-none cursor-pointer"
            >
              <option value="">All Projects Combined</option>
              {summaries.map((s) => (
                <option key={s.project.id} value={s.project.id}>
                  {s.project.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Funnel Steps Horizontal Stack */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {funnelStages.map((stage, idx) => {
            const isLast = idx === funnelStages.length - 1;
            return (
              <div
                key={stage.stage}
                className="p-3 bg-stone-50/90 border border-stone-200/80 rounded-xl flex flex-col justify-between space-y-2 relative"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-stone-400">
                      Step {idx + 1}
                    </span>
                    <span className="text-[11px] font-mono font-black text-orange-600">
                      {stage.percentageOfInitial}%
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-stone-900 mt-1 line-clamp-1">
                    {stage.stage}
                  </h4>
                  <p className="text-[10px] text-stone-400 mt-0.5 line-clamp-2">
                    {stage.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-stone-200/60">
                  <span className="text-xl font-black font-mono text-stone-900">
                    {stage.count}
                  </span>
                  {idx > 0 && stage.dropOffRate !== undefined && stage.dropOffRate > 0 && (
                    <span className="block text-[10px] text-rose-600 font-bold mt-0.5">
                      ↓ {stage.dropOffRate}% drop-off
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottlenecks Alert if any */}
      {bottlenecks.length > 0 && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-extrabold text-rose-950">
              Curriculum Bottleneck Detected ({bottlenecks.length} Projects)
            </h4>
            <p className="text-rose-800 mt-0.5">
              The following projects have multiple verified purchases but under 20% completion:{' '}
              <strong>{bottlenecks.map((b) => b.project.title).join(', ')}</strong>. Consider
              reviewing step instructions or adding extra schematic hints.
            </p>
          </div>
        </div>
      )}

      {/* Full Project Performance Table */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
              Project Performance & Completion Intelligence ({summaries.length})
            </h3>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Cross-referencing orders, user progress, submissions, and credentials
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-stone-400 font-bold">Sort:</span>
            {(
              [
                { id: 'revenue', label: 'Revenue' },
                { id: 'purchases', label: 'Purchases' },
                { id: 'starts', label: 'Starts' },
                { id: 'completions', label: 'Completions' },
                { id: 'rate', label: 'Completion %' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-100 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                <th className="py-2.5 px-3">Project Title</th>
                <th className="py-2.5 px-3">Difficulty</th>
                <th className="py-2.5 px-3">Verified Sales</th>
                <th className="py-2.5 px-3">Revenue</th>
                <th className="py-2.5 px-3">Wishlists</th>
                <th className="py-2.5 px-3">Starts</th>
                <th className="py-2.5 px-3">Completed</th>
                <th className="py-2.5 px-3">Submissions</th>
                <th className="py-2.5 px-3">Certs</th>
                <th className="py-2.5 px-3 text-right">Completion %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {sortedSummaries.map((s) => (
                <tr key={s.project.id} className="hover:bg-stone-50/70 transition-colors">
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-stone-900 truncate max-w-[220px]">
                        {s.project.title}
                      </p>
                      {s.hasBottleneck && (
                        <span
                          title="High purchase, low completion"
                          className="px-1.5 py-0.5 bg-rose-100 text-rose-700 text-[9px] font-extrabold uppercase rounded"
                        >
                          Bottleneck
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-stone-400">
                      {s.project.category || 'STEM Curriculum'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 bg-stone-100 text-stone-700 text-[10px] font-bold rounded-md">
                      {s.project.difficulty || 'Beginner'}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-stone-900">
                    {s.verifiedPurchasesCount}
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-emerald-800">
                    ₹{s.verifiedRevenue.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 font-mono text-stone-600">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3 text-rose-400" />
                      {s.wishlistCount}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-stone-700">{s.learningStartsCount}</td>
                  <td className="py-3 px-3 font-mono font-bold text-stone-900">
                    {s.learningCompletedCount}
                  </td>
                  <td className="py-3 px-3 font-mono text-stone-700">{s.submissionsCount}</td>
                  <td className="py-3 px-3 font-mono font-bold text-purple-700">
                    {s.certificatesIssuedCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-black">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs ${
                        s.completionRate >= 50
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.completionRate > 0
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-stone-100 text-stone-500'
                      }`}
                    >
                      {s.completionRate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
