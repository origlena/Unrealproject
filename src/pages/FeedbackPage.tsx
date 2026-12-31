import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  RefreshCw,
  Send,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../context/CatalogContext';
import { feedbackService } from '../services/feedbackService';
import { orderService } from '../services/orderService';
import { FeedbackItem } from '../types';

interface FeedbackPageProps {
  navigate: (path: string) => void;
}

const getRatingLabel = (val: number) => {
  switch (val) {
    case 1:
      return 'Needs work';
    case 2:
      return 'Fair';
    case 3:
      return 'Good';
    case 4:
      return 'Very good';
    case 5:
      return 'Excellent';
    default:
      return '';
  }
};

export const FeedbackPage: React.FC<FeedbackPageProps> = ({ navigate }) => {
  const { currentUser } = useAuth();
  const { kits } = useCatalog();

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectName, setProjectName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [existingReview, setExistingReview] = useState<FeedbackItem | null>(null);
  const [reviews, setReviews] = useState<FeedbackItem[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);

  const kitOptions = Array.from(
    new Set(
      (kits || [])
        .map((k) => String(k.title || '').trim())
        .filter(Boolean)
    )
  );

  const loadData = async () => {
    try {
      setLoadingReviews(true);
      const approved = await feedbackService.getApprovedReviews();
      setReviews(approved);
    } catch {
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  const checkExisting = async (targetEmail?: string, targetUid?: string) => {
    const emailToCheck = targetEmail || currentUser?.email || undefined;
    const uidToCheck = targetUid || currentUser?.uid || undefined;
    if (!emailToCheck && !uidToCheck) return;
    try {
      const existing = await feedbackService.getUserReview({
        userId: uidToCheck,
        userEmail: emailToCheck,
      });
      if (existing) {
        setExistingReview(existing);
        if (existing.rating) setRating(existing.rating);
        if (existing.name) setName((prev) => prev || existing.name || '');
        if (existing.projectName) setProjectName((prev) => prev || existing.projectName || '');
        if (existing.message) setMessage((prev) => prev || existing.message || '');
      } else {
        setExistingReview(null);
      }
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.displayName) setName((prev) => prev || currentUser.displayName || '');
    const isSynthetic = /^wa_\d+@phone\.craftolearn\.local$/i.test(currentUser.email || '');
    if (currentUser.email && !isSynthetic) {
      setEmail((prev) => prev || currentUser.email || '');
      void checkExisting(currentUser.email, currentUser.uid);
    } else {
      void checkExisting(undefined, currentUser.uid);
    }
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedNotice(null);

    const trimmedMsg = message.trim();
    if (trimmedMsg.length < 5) {
      setError('Please write a short review (at least 5 characters).');
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    try {
      setSubmitting(true);
      let hasDeliveredOrder = false;
      if (currentUser?.uid) {
        try {
          const orders = await orderService.getUserOrders(currentUser.uid);
          hasDeliveredOrder = Array.isArray(orders)
            ? orders.some((o) => o.orderStatus === 'delivered' && o.paymentStatus !== 'refunded')
            : false;
        } catch {
          hasDeliveredOrder = false;
        }
      }

      const res = await feedbackService.submitFeedback({
        message: trimmedMsg,
        rating,
        name: name.trim() || currentUser?.displayName || 'Maker',
        userId: currentUser?.uid || undefined,
        userEmail: trimmedEmail || currentUser?.email || undefined,
        subject: `${rating} Star Review`,
        projectName: projectName.trim() || undefined,
        inquiryType: 'review',
        verifiedBuyer: hasDeliveredOrder,
      });

      setExistingReview(res.item);
      setSubmittedNotice(
        res.isUpdate
          ? 'Your review has been updated.'
          : hasDeliveredOrder
          ? 'Thank you! Your verified review has been published.'
          : 'Thank you for your feedback! Reviews from accounts without a delivered order are held for moderation before appearing publicly.'
      );
      void loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to save your review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 sm:py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#334155] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Store</span>
          </button>
        </div>

        {/* Form Card */}
        <section
          aria-labelledby="feedback-page-heading"
          className="rounded-3xl clay-card bg-white p-5 sm:p-7 space-y-5"
        >
          <div className="space-y-1">
            <h1
              id="feedback-page-heading"
              className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight"
            >
              Builder Feedback &amp; Reviews
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Rate your CraftoLearn kit or store experience. One review per account.
            </p>
          </div>

          {submittedNotice && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46] flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          {existingReview && !submittedNotice && (
            <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1D4ED8] flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                You already submitted a review for this account. Saving below updates your review.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-700 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Star Rating */}
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5E7EB] text-center space-y-1.5">
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (hoverRating !== null ? hoverRating : rating) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(null)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1 transition-transform hover:scale-110 cursor-pointer focus:outline-none"
                    >
                      <Star
                        className={`w-8 h-8 transition-colors ${
                          active ? 'text-[#D97706] fill-[#D97706]' : 'text-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-bold text-[#2563EB]">
                {getRatingLabel(hoverRating !== null ? hoverRating : rating)}
              </p>
            </div>

            {/* Kit Built */}
            <div className="space-y-1">
              <label htmlFor="fb-page-kit" className="block text-xs font-bold text-[#0F172A]">
                Kit Built
              </label>
              <select
                id="fb-page-kit"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full h-11 px-3.5 text-sm rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">General Store Experience</option>
                {kitOptions.map((kitName) => (
                  <option key={kitName} value={kitName}>
                    {kitName}
                  </option>
                ))}
              </select>
            </div>

            {/* Review Message */}
            <div className="space-y-1">
              <label htmlFor="fb-page-message" className="block text-xs font-bold text-[#0F172A]">
                Review <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="fb-page-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your build, parts quality, or guide clarity."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none resize-y"
              />
            </div>

            {/* Display Name & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="fb-page-name" className="block text-xs font-bold text-[#0F172A]">
                  Display Name <span className="font-normal text-[#64748B]">(optional)</span>
                </label>
                <input
                  id="fb-page-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-11 px-3.5 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="fb-page-email" className="block text-xs font-bold text-[#0F172A]">
                  Email
                </label>
                <input
                  id="fb-page-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => {
                    if (email.trim()) void checkExisting(email.trim(), currentUser?.uid);
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
                />
                <p className="text-[11px] text-[#64748B]">One review per account</p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  'Saving...'
                ) : existingReview ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Update Review</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit Review</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Published Reviews (real records only) */}
        {!loadingReviews && reviews.length > 0 && (
          <section aria-label="Published builder reviews" className="space-y-3">
            <h2 className="text-base font-extrabold text-[#0F172A]">Recent Reviews</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reviews.slice(0, 12).map((rev) => (
                <article
                  key={rev.id}
                  className="p-4 rounded-2xl bg-white border border-[#E5E7EB] shadow-studio flex flex-col justify-between gap-2.5"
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
                              className={`w-3.5 h-3.5 ${
                                rev.rating! >= s
                                  ? 'text-[#D97706] fill-[#D97706]'
                                  : 'text-[#E5E7EB]'
                              }`}
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-[#64748B]">Builder note</span>
                      )}
                      {rev.projectName && (
                        <span className="text-[11px] font-medium text-[#64748B] truncate max-w-[160px]">
                          {rev.projectName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                      &ldquo;{rev.message}&rdquo;
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#0F172A] truncate flex items-center gap-1">
                      {rev.name || 'Maker'}
                      {rev.verifiedBuyer && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      )}
                    </span>
                    <span className="font-mono text-[#64748B] shrink-0">
                      {new Date(rev.createdAt || rev.timestamp).toLocaleDateString('en-IN', {
                        month: 'short',
                        year: '2-digit',
                      })}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
