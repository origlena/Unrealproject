import React, { useState, useEffect } from 'react';
import { Star, CheckCircle2, MessageSquarePlus, ArrowRight } from 'lucide-react';
import { FeedbackItem, SiteStats } from '../../types';
import { feedbackService } from '../../services/feedbackService';
import { FEATURES } from '../../config/features';
import { getWhatsAppHref } from '../../config/brand';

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

  useEffect(() => {
    let active = true;
    let timerId: number | undefined;
    let idleId: number | undefined;

    const load = async () => {
      try {
        setLoading(true);
        const [fetchedReviews, realStats] = await Promise.all([
          feedbackService.getFeaturedReviews(),
          feedbackService.getRealStats(),
        ]);
        if (!active) return;
        setReviews(fetchedReviews);
        setStats(realStats);
      } catch {
        if (!active) return;
        setReviews([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    const win = typeof window !== 'undefined'
      ? (window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          cancelIdleCallback?: (id: number) => void;
        })
      : null;

    if (win && typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => {
        if (active) void load();
      }, { timeout: 2000 });
    } else if (win) {
      timerId = win.setTimeout(() => {
        if (active) void load();
      }, 900);
    }

    return () => {
      active = false;
      if (win && idleId !== undefined && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (win && timerId !== undefined) {
        win.clearTimeout(timerId);
      }
    };
  }, []);

  const goToFeedback = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (navigate) {
      navigate('/feedback');
    } else if (typeof window !== 'undefined') {
      window.location.href = '/feedback';
    }
  };

  if (loading || reviews.length === 0) {
    return null;
  }

  return (
    <section aria-label="Builder reviews" className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-5 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
          <h2 className="text-base sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.025em] leading-snug">
            Builder Reviews
          </h2>
          {FEATURES.ENABLE_PUBLIC_LIVE_STATS && stats.totalReviews > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-mono font-bold tabular-nums">
              <Star className="w-3 h-3 fill-[#D97706] text-[#D97706]" strokeWidth={2} />
              {stats.averageRating.toFixed(1)} ({stats.totalReviews})
            </span>
          )}
        </div>

        <a
          href="/feedback"
          onClick={goToFeedback}
          className="btn-tactile-midnight inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap"
        >
          <MessageSquarePlus className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2.5} />
          <span>Review</span>
        </a>
      </div>

      {loading ? (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-[270px] sm:w-[310px] shrink-0 h-28 rounded-2xl bg-white border border-[#E5E7EB] skeleton-shimmer"
            />
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {reviews.slice(0, 8).map((rev) => (
            <div
              key={rev.id}
              className="w-[270px] sm:w-[310px] shrink-0 snap-start p-4 rounded-2xl bg-white border border-[#E5E7EB] shadow-studio hover:border-[#CBD5E1] transition-colors flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  {typeof rev.rating === 'number' && rev.rating >= 1 && rev.rating <= 5 ? (
                    <div
                      className="flex items-center gap-0.5"
                      role="img"
                      aria-label={`Rated ${rev.rating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          aria-hidden="true"
                          className={`w-3 h-3 ${
                            rev.rating! >= s ? 'text-[#D97706] fill-[#D97706]' : 'text-[#E5E7EB]'
                          }`}
                          strokeWidth={2}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] font-medium text-[#64748B]">Builder note</span>
                  )}
                  {rev.projectName && (
                    <span className="text-[10px] font-medium text-[#64748B] truncate max-w-[140px]">
                      {rev.projectName}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#334155] leading-relaxed line-clamp-3">
                  &ldquo;{rev.message}&rdquo;
                </p>
              </div>

              <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5.5 h-5.5 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center font-bold text-[10px] shrink-0">
                    {rev.name ? rev.name.charAt(0).toUpperCase() : 'M'}
                  </span>
                  <span className="text-[11px] font-semibold text-[#0F172A] truncate flex items-center gap-1">
                    {rev.name || 'Maker'}
                    {rev.verifiedBuyer && (
                      <CheckCircle2 className="w-3 h-3 text-[#10B981] shrink-0" strokeWidth={2.25} />
                    )}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                  {new Date(rev.createdAt || rev.timestamp).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: '2-digit',
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Full-width crisp Feedback CTA card */}
      <a
        href="/feedback"
        onClick={goToFeedback}
        className="w-full rounded-2xl clay-card bg-white px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Star className="w-4.5 h-4.5" strokeWidth={2.25} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F172A] truncate">
              Built a CraftoLearn kit?
            </p>
            <p className="text-xs text-[#64748B] truncate">
              Share your rating &amp; feedback in 30 seconds
            </p>
          </div>
        </div>
        <ArrowRight
          className="w-4 h-4 text-[#2563EB] shrink-0 transition-transform group-hover:translate-x-0.5"
          strokeWidth={2.5}
        />
      </a>
    </section>
  );
};
