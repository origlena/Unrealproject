import React, { useState, useEffect } from 'react';
import { Star, MessageSquare, CheckCircle2, Plus } from 'lucide-react';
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
    <section className="py-10 md:py-12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="w-1 h-6 sm:h-7 rounded-full bg-[#0B5D2A] shrink-0" />
            <h2 className="text-lg sm:text-2xl font-extrabold text-[#111814] tracking-tight leading-snug">
              Student &amp; Maker Reviews
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#5A655E] pl-3.5 max-w-lg">
            Verified build feedback from learners assembling CraftoLearn kits.
          </p>
        </div>

        <div className="flex items-center gap-2.5 pl-3.5 sm:pl-0">
          {FEATURES.ENABLE_PUBLIC_LIVE_STATS && stats.totalReviews > 0 && (
            <div className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E8E4] flex items-center gap-2">
              <div className="flex items-center gap-0.5 text-[#F59E0B]">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                ))}
              </div>
              <span className="text-xs font-bold text-[#111814] tabular-nums">
                {stats.averageRating.toFixed(1)}
              </span>
              <span className="text-[11px] text-[#5A655E] tabular-nums">({stats.totalReviews})</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#0B5D2A] hover:bg-[#07421D] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Write a Review</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-[#E2E8E4] animate-pulse" />
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reviews.slice(0, 6).map((rev) => (
            <div
              key={rev.id}
              className="p-5 rounded-2xl bg-white border border-[#E2E8E4] hover:border-[#0B5D2A]/30 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          (rev.rating || 5) >= s ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#E2E8E4]'
                        }`}
                      />
                    ))}
                  </div>
                  {rev.projectName && (
                    <span className="px-2 py-0.5 rounded-md bg-[#EDF1EE] text-[#111814] text-[10px] font-semibold truncate max-w-[160px]">
                      {rev.projectName}
                    </span>
                  )}
                </div>

                {rev.subject && (
                  <h4 className="text-sm font-bold text-[#111814] leading-snug">{rev.subject}</h4>
                )}
                <p className="text-xs text-[#5A655E] leading-relaxed line-clamp-4">
                  &ldquo;{rev.message}&rdquo;
                </p>

                {rev.adminReply && (
                  <div className="p-2.5 rounded-xl bg-[#F5F7F6] border border-[#E2E8E4] text-[11px] space-y-0.5">
                    <span className="font-semibold text-[#0B5D2A] block">CraftoLearn Team:</span>
                    <p className="text-[#5A655E]">{rev.adminReply}</p>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#E2E8E4] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center font-bold text-xs shrink-0">
                    {rev.name ? rev.name.charAt(0).toUpperCase() : 'M'}
                  </div>
                  <div className="min-w-0">
                    <h5 className="text-xs font-bold text-[#111814] truncate flex items-center gap-1">
                      {rev.name || 'Maker'}
                      {rev.verifiedBuyer && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D2A] shrink-0" />
                      )}
                    </h5>
                    <p className="text-[10px] text-[#8A948E]">
                      {new Date(rev.createdAt || rev.timestamp).toLocaleDateString('en-IN', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                {rev.verifiedBuyer && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F5EC] text-[#0B5D2A] text-[10px] font-semibold shrink-0">
                    Verified
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-white border border-[#E2E8E4] text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center mx-auto">
            <MessageSquare className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#111814]">Be the first to share a build review</h3>
          <p className="text-xs text-[#5A655E] max-w-sm mx-auto">
            Help fellow students pick the right STEM kit with your honest feedback.
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#0B5D2A] hover:bg-[#07421D] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Leave First Review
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
