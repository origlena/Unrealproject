import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ExternalLink,
  Eye,
  Trash2,
  Lock,
  Search,
  RefreshCw,
  MessageSquare,
  ShieldCheck,
  Filter,
} from 'lucide-react';
import { ProjectShowcase, ShowcaseModerationStatus } from '../../types';
import { showcaseService } from '../../services/showcaseService';

interface AdminCommunityModerationViewProps {
  navigate: (path: string) => void;
}

export const AdminCommunityModerationView: React.FC<AdminCommunityModerationViewProps> = ({
  navigate,
}) => {
  const [showcases, setShowcases] = useState<ProjectShowcase[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<string>('pending_review');
  const [searchQuery, setSearchQuery] = useState('');

  // Rejection Dialog
  const [rejectingShowcase, setRejectingShowcase] = useState<ProjectShowcase | null>(null);
  const [rejectionFeedback, setRejectionFeedback] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchShowcases = async () => {
    try {
      setLoading(true);
      const list = await showcaseService.getAllShowcasesForAdmin();
      setShowcases(list);
    } catch (err) {
      console.error('Error fetching admin showcases:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShowcases();
  }, []);

  const handleApprove = async (showcase: ProjectShowcase) => {
    try {
      setIsProcessing(true);
      await showcaseService.moderateShowcase(showcase.id, 'approved');
      setShowcases((prev) =>
        prev.map((s) =>
          s.id === showcase.id
            ? { ...s, moderationStatus: 'approved', visibility: 'published', rejectionReason: '' }
            : s
        )
      );
    } catch (err) {
      console.error('Error approving showcase:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenReject = (showcase: ProjectShowcase) => {
    setRejectingShowcase(showcase);
    setRejectionFeedback(
      showcase.rejectionReason ||
        'Please clarify your circuit connection explanation and ensure build photos clearly display your wiring.'
    );
  };

  const handleConfirmReject = async () => {
    if (!rejectingShowcase) return;
    try {
      setIsProcessing(true);
      await showcaseService.moderateShowcase(
        rejectingShowcase.id,
        'rejected',
        rejectionFeedback.trim()
      );
      setShowcases((prev) =>
        prev.map((s) =>
          s.id === rejectingShowcase.id
            ? { ...s, moderationStatus: 'rejected', rejectionReason: rejectionFeedback.trim() }
            : s
        )
      );
      setRejectingShowcase(null);
    } catch (err) {
      console.error('Error rejecting showcase:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleFeatured = async (showcase: ProjectShowcase) => {
    try {
      const nextFeatured = !showcase.isFeatured;
      await showcaseService.toggleFeatured(showcase.id, nextFeatured);
      setShowcases((prev) =>
        prev.map((s) => (s.id === showcase.id ? { ...s, isFeatured: nextFeatured } : s))
      );
    } catch (err) {
      console.error('Error toggling featured showcase:', err);
    }
  };

  const handleHide = async (showcase: ProjectShowcase) => {
    try {
      await showcaseService.moderateShowcase(showcase.id, 'hidden');
      setShowcases((prev) =>
        prev.map((s) => (s.id === showcase.id ? { ...s, moderationStatus: 'hidden' } : s))
      );
    } catch (err) {
      console.error('Error hiding showcase:', err);
    }
  };

  const handleDelete = async (showcaseId: string) => {
    if (!window.confirm('Are you sure you want to permanently delete this showcase?')) return;
    try {
      await showcaseService.deleteShowcase(showcaseId, '', true);
      setShowcases((prev) => prev.filter((s) => s.id !== showcaseId));
    } catch (err) {
      console.error('Error deleting showcase:', err);
    }
  };

  // Filtered List
  const filteredShowcases = showcases.filter((s) => {
    if (filterTab !== 'all') {
      if (filterTab === 'pending_review' && s.moderationStatus !== 'pending_review') return false;
      if (filterTab === 'approved' && s.moderationStatus !== 'approved') return false;
      if (filterTab === 'rejected' && s.moderationStatus !== 'rejected') return false;
      if (filterTab === 'featured' && !s.isFeatured) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        s.title.toLowerCase().includes(q) ||
        s.makerDisplayName.toLowerCase().includes(q) ||
        s.projectTitle.toLowerCase().includes(q) ||
        (s.makerUsername && s.makerUsername.toLowerCase().includes(q))
      );
    }

    return true;
  });

  const pendingCount = showcases.filter((s) => s.moderationStatus === 'pending_review').length;
  const approvedCount = showcases.filter((s) => s.moderationStatus === 'approved').length;
  const featuredCount = showcases.filter((s) => s.isFeatured).length;

  return (
    <div className="space-y-6 text-left">
      {/* 1. Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-stone-900 tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-orange-600" />
            <span>Community Showcase Moderation</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Review student build portfolios, verify privacy safety, and spotlight outstanding STEM projects.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchShowcases}
            className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/community')}
            className="px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Public Showcase
          </button>
        </div>
      </div>

      {/* 2. Metric Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">
            Needs Review
          </span>
          <span className="text-2xl font-extrabold text-stone-900 mt-1 block">
            {pendingCount}
          </span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
            Approved & Live
          </span>
          <span className="text-2xl font-extrabold text-stone-900 mt-1 block">
            {approvedCount}
          </span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
          <span className="text-[11px] font-bold text-orange-700 uppercase tracking-wider block">
            Featured Spotlights
          </span>
          <span className="text-2xl font-extrabold text-stone-900 mt-1 block">
            {featuredCount}
          </span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
          <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">
            Total Submissions
          </span>
          <span className="text-2xl font-extrabold text-stone-900 mt-1 block">
            {showcases.length}
          </span>
        </div>
      </div>

      {/* 3. Controls & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setFilterTab('pending_review')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === 'pending_review'
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Pending Review ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('approved')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === 'approved'
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Approved ({approvedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('featured')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === 'featured'
                  ? 'bg-orange-100 text-orange-900'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Featured ({featuredCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('rejected')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === 'rejected'
                  ? 'bg-rose-100 text-rose-900'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Revisions Requested
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterTab === 'all'
                  ? 'bg-stone-800 text-white'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              All
            </button>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search author, title..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:border-orange-600 focus:outline-hidden"
            />
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 4. Moderation List */}
      {loading ? (
        <div className="py-16 text-center space-y-2">
          <div className="w-8 h-8 border-3 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-stone-500">Loading showcase queue...</p>
        </div>
      ) : filteredShowcases.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-12 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <h4 className="text-sm font-bold text-stone-900">Queue is clear</h4>
          <p className="text-xs text-stone-500">
            No showcases matching the selected filter currently require attention.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredShowcases.map((showcase) => {
            const coverImg =
              showcase.media?.[0] ||
              'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80';

            return (
              <div
                key={showcase.id}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                {/* Visual and Content Info */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-24 aspect-video rounded-xl overflow-hidden bg-stone-100 shrink-0 border border-stone-200">
                    <img
                      src={coverImg}
                      alt={showcase.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-2 py-0.2 rounded border border-orange-200">
                        {showcase.projectTitle}
                      </span>
                      {showcase.moderationStatus === 'pending_review' && (
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.2 rounded border border-amber-200">
                          Pending Review
                        </span>
                      )}
                      {showcase.moderationStatus === 'approved' && (
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.2 rounded border border-emerald-200">
                          Approved
                        </span>
                      )}
                      {showcase.moderationStatus === 'rejected' && (
                        <span className="text-[10px] font-bold text-rose-800 bg-rose-50 px-2 py-0.2 rounded border border-rose-200">
                          Revisions Requested
                        </span>
                      )}
                      {showcase.isFeatured && (
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.2 rounded">
                          Featured Spotlight
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-stone-900 truncate">
                      {showcase.title}
                    </h4>

                    <p className="text-xs text-stone-500 truncate">
                      Maker: <strong className="text-stone-700">{showcase.makerDisplayName}</strong> (
                      {showcase.makerUsername ? `@${showcase.makerUsername}` : showcase.userId.slice(0, 8)}
                      ) · Submitted {new Date(showcase.createdAt).toLocaleDateString()}
                    </p>

                    {showcase.rejectionReason && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 p-2 rounded-lg mt-1 border border-rose-200">
                        <strong>Feedback given:</strong> {showcase.rejectionReason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-end pt-2 md:pt-0 border-t md:border-t-0 border-stone-100">
                  <button
                    type="button"
                    onClick={() => navigate(`/community/project/${showcase.id}`)}
                    className="p-2 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                    title="Preview Public Showcase"
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(showcase)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                      showcase.isFeatured
                        ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {showcase.isFeatured ? '★ Featured' : '☆ Spotlight'}
                  </button>

                  {showcase.moderationStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleApprove(showcase)}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Publish
                    </button>
                  )}

                  {showcase.moderationStatus !== 'rejected' && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleOpenReject(showcase)}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-rose-200"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Request Revision
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(showcase.id)}
                    className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Delete Showcase"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Revision Feedback Dialog */}
      {rejectingShowcase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-stone-200 text-left">
            <div className="flex items-center gap-2.5 text-rose-700">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-bold text-stone-900">
                Request Revisions for Showcase
              </h3>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Provide constructive educational feedback to <strong>{rejectingShowcase.makerDisplayName}</strong> explaining what they need to clarify, fix, or expand before this showcase can be published to the community.
            </p>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Educator Feedback & Instructions *
              </label>
              <textarea
                rows={4}
                value={rejectionFeedback}
                onChange={(e) => setRejectionFeedback(e.target.value)}
                placeholder="Explain what needs revision (e.g. Please add clearer photos of your wiring and explain how your firmware calculates ultrasonic distance)..."
                className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:border-orange-600 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingShowcase(null)}
                className="px-4 py-2 text-xs font-bold text-stone-600 hover:text-stone-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessing || !rejectionFeedback.trim()}
                onClick={handleConfirmReject}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Send Feedback & Set Revisions Needed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
