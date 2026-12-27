import React, { useState, useEffect } from 'react';
import { Star, CheckCircle2, Plus, ArrowRight } from 'lucide-react';
import { FeedbackItem, SiteStats } from '../../types';
import { feedbackService } from '../../services/feedbackService';
import { FeedbackModal } from '../feedback/FeedbackModal';
import { FEATURES } from '../../config/features';

interface HomeReviewsSectionProps {
  navigate?: (path: string) => void;
}

export const HomeReviewsSection: React.FC<HomeReviewsSectionProps> = () => {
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
    void loadReviewsData();
  }, []);

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1 h-5 rounded-full bg-[#0D5C23] shrink-0" aria-hidden="true" />
          <h2 className="text-base sm:text-xl font-bold text-[#111C15] tracking-[-0.02em] leading-snug">
            Builder Reviews
          </h2>
          {FEATURES.ENABLE_PUBLIC_LIVE_STATS && stats.totalReviews > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E3F4E0] text-[#0D5C23] text-[11px] font-mono font-bold tabular-nums">
              <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
              {stats.averageRating.toFixed(1)} ({stats.totalReviews})
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-white hover:bg-[#EEF6EC] border border-[#E1EAE1] hover:border-[#0D5C23]/40 text-[#111C15] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5 text-[#0D5C23]" />
          <span>Review</span>
        </button>
      </div>

      {loading ? (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-[270px] sm:w-[310px] shrink-0 h-28 rounded-2xl bg-white border border-[#E1EAE1] skeleton-shimmer"
            />
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {reviews.slice(0, 8).map((rev) => (
            <div
              key={rev.id}
              className="w-[270px] sm:w-[310px] shrink-0 snap-start p-4 rounded-2xl bg-white border border-[#E1EAE1] shadow-botanical hover:border-[#0D5C23]/30 transition-colors flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3 h-3 ${
                          (rev.rating || 5) >= s ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#E1EAE1]'
                        }`}
                      />
                    ))}
                  </div>
                  {rev.projectName && (
                    <span className="text-[10px] font-medium text-[#5B6B60] truncate max-w-[140px]">
                      {rev.projectName}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#111C15] leading-relaxed line-clamp-3">
                  &ldquo;{rev.message}&rdquo;
                </p>
              </div>

              <div className="pt-2 border-t border-[#EEF4EE] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5.5 h-5.5 rounded-full bg-[#D7F0CE] text-[#0D5C23] flex items-center justify-center font-bold text-[10px] shrink-0">
                    {rev.name ? rev.name.charAt(0).toUpperCase() : 'M'}
                  </span>
                  <span className="text-[11px] font-semibold text-[#111C15] truncate flex items-center gap-1">
                    {rev.name || 'Maker'}
                    {rev.verifiedBuyer && (
                      <CheckCircle2 className="w-3 h-3 text-[#0D5C23] shrink-0" />
                    )}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#5B6B60] shrink-0">
                  {new Date(rev.createdAt || rev.timestamp).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: '2-digit',
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-3.5 px-4 rounded-2xl bg-[#EEF6EC] border border-[#DCEAD8] flex items-center justify-between gap-3">
          <p className="text-xs text-[#5B6B60]">
            No builder reviews yet — built a CraftoLearn kit?
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C23] hover:text-[#084218] cursor-pointer shrink-0"
          >
            <span>Share feedback</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <FeedbackModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={loadReviewsData}
      />
    </section>
  );
};
