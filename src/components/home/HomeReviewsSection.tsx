import React, { useState, useEffect } from 'react';
import { Star, MessageSquare, CheckCircle2, Plus, Quote, Sparkles, User } from 'lucide-react';
import { FeedbackItem, SiteStats } from '../../types';
import { feedbackService } from '../../services/feedbackService';
import { FeedbackModal } from '../feedback/FeedbackModal';
import { FEATURES } from '../../config/features';

interface HomeReviewsSectionProps {
  navigate?: (path: string) => void;
}

export const HomeReviewsSection: React.FC<HomeReviewsSectionProps> = ({ navigate }) => {
  const [reviews, setReviews] = useState<FeedbackItem[]>([]);
  const [stats, setStats] = useState<SiteStats>({
    averageRating: 0,
    totalReviews: 0,
    happyCustomers: 0,
    projectsBuilt: 0,
    projectCategories: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadReviewsData = async () => {
    try {
      setLoading(true);
      const [fetchedReviews, realStats] = await Promise.all([
        feedbackService.getFeaturedReviews(),
        feedbackService.getRealStats(),
      ]);
      setReviews(fetchedReviews);
      setStats(realStats);
    } catch (err) {
      console.warn('Error loading reviews:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviewsData();
  }, []);

  return (
    <section className="py-8 md:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#FF4D00]">
            Reviews
          </span>
          <h2 className="text-xl sm:text-3xl font-extrabold text-[#111111] tracking-tight mt-0.5">
            Builder Feedback
          </h2>
          <p className="text-xs sm:text-sm text-[#5C5C56] mt-1 max-w-lg">
            Notes from students and makers assembling CraftoLearn kits.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {FEATURES.ENABLE_PUBLIC_LIVE_STATS && stats.totalReviews > 0 && (
            <div className="px-3 py-2 rounded-lg bg-white border border-[#E4E4DF] flex items-center gap-2">
              <div className="flex items-center gap-0.5 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                ))}
              </div>
              <span className="text-xs font-mono font-bold text-[#111111]">
                {stats.averageRating.toFixed(1)}
              </span>
              <span className="text-[11px] font-mono text-[#5C5C56]">({stats.totalReviews})</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Leave Feedback</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-white border border-[#E4E4DF] animate-pulse" />
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reviews.slice(0, 6).map((rev) => (
            <div
              key={rev.id}
              className="p-5 rounded-xl bg-white border border-[#E4E4DF] hover:border-[#C8C8C0] transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          (rev.rating || 5) >= s ? 'text-amber-500 fill-amber-500' : 'text-stone-200'
                        }`}
                      />
                    ))}
                  </div>
                  {rev.projectName && (
                    <span className="px-2 py-0.5 rounded-md bg-[#F4F4F1] text-[#111111] border border-[#E4E4DF] text-[10px] font-mono font-semibold truncate max-w-[160px]">
                      {rev.projectName}
                    </span>
                  )}
                </div>

                {rev.subject && (
                  <h4 className="text-sm font-bold text-[#111111] leading-snug">{rev.subject}</h4>
                )}
                <p className="text-xs text-[#5C5C56] leading-relaxed line-clamp-4">
                  &ldquo;{rev.message}&rdquo;
                </p>

                {rev.adminReply && (
                  <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4DF] text-[11px] space-y-0.5">
                    <span className="font-mono font-semibold text-[#111111] block">CraftoLearn:</span>
                    <p className="text-[#5C5C56]">{rev.adminReply}</p>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#E4E4DF] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-md bg-[#F4F4F1] border border-[#E4E4DF] text-[#111111] flex items-center justify-center font-mono font-bold text-xs shrink-0">
                    {rev.name ? rev.name.charAt(0).toUpperCase() : 'B'}
                  </div>
                  <div className="min-w-0">
                    <h5 className="text-xs font-bold text-[#111111] truncate flex items-center gap-1">
                      {rev.name || 'Maker'}
                      {rev.verifiedBuyer && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                    </h5>
                    <p className="text-[10px] font-mono text-[#5C5C56]">
                      {new Date(rev.createdAt || rev.timestamp).toLocaleDateString('en-IN', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                {rev.verifiedBuyer && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F4F4F1] border border-[#E4E4DF] text-[#111111] text-[10px] font-mono font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Verified
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 rounded-xl bg-white border border-[#E4E4DF] text-center space-y-3">
          <MessageSquare className="w-7 h-7 text-[#5C5C56] mx-auto" />
          <h3 className="text-sm font-bold text-[#111111]">Be the first to leave a review</h3>
          <p className="text-xs text-[#5C5C56] max-w-sm mx-auto">
            Share your build experience with the CraftoLearn hardware team.
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Leave First Review
          </button>
        </div>
      )}

      {/* Feedback Modal */}
      <FeedbackModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={loadReviewsData}
      />
    </section>
  );
};
