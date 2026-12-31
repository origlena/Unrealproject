import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Star,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  Info,
} from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { useAuth } from '../../context/AuthContext';
import { useCatalog } from '../../context/CatalogContext';
import { FeedbackItem } from '../../types';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProjectName?: string;
  onSuccess?: () => void;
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

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  defaultProjectName = '',
  onSuccess,
}) => {
  const { currentUser } = useAuth();
  const { kits } = useCatalog();

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectName, setProjectName] = useState(defaultProjectName);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Thank you! Your review has been saved.');
  const [error, setError] = useState<string | null>(null);
  const [existingReview, setExistingReview] = useState<FeedbackItem | null>(null);

  const kitOptions = Array.from(
    new Set(
      (kits || [])
        .map((k) => String(k.title || '').trim())
        .filter(Boolean)
    )
  );

  const checkUserExistingReview = async (targetEmail?: string, targetUid?: string) => {
    const emailToCheck = (targetEmail ?? email) || currentUser?.email || undefined;
    const uidToCheck = (targetUid ?? currentUser?.uid) || undefined;
    if (!emailToCheck && !uidToCheck) return;

    try {
      const existing = await feedbackService.getUserReview({
        userId: uidToCheck,
        userEmail: emailToCheck,
      });
      if (existing) {
        setExistingReview(existing);
        if (existing.rating) setRating(existing.rating);
        if (existing.name && !name) setName(existing.name);
        if (existing.projectName && !projectName) setProjectName(existing.projectName);
        if (existing.message && !message) setMessage(existing.message);
      } else {
        setExistingReview(null);
      }
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccess(false);

    if (currentUser) {
      if (currentUser.displayName && !name) setName(currentUser.displayName);
      const isSynthetic = /^wa_\d+@phone\.craftolearn\.local$/i.test(currentUser.email || '');
      if (currentUser.email && !isSynthetic && !email) setEmail(currentUser.email);
      void checkUserExistingReview(
        currentUser.email && !isSynthetic ? currentUser.email : undefined,
        currentUser.uid
      );
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (defaultProjectName && !projectName) {
      setProjectName(defaultProjectName);
    }
  }, [defaultProjectName]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleEmailBlur = () => {
    if (email.trim()) {
      void checkUserExistingReview(email.trim(), currentUser?.uid);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
      const res = await feedbackService.submitFeedback({
        message: trimmedMsg,
        rating,
        name: name.trim() || currentUser?.displayName || 'Maker',
        userId: currentUser?.uid || undefined,
        userEmail: trimmedEmail || currentUser?.email || undefined,
        subject: `${rating} Star Review`,
        projectName: projectName.trim() || undefined,
        inquiryType: 'review',
        verifiedBuyer: Boolean(currentUser?.uid),
      });

      setSuccessMessage(
        res.isUpdate ? 'Your review has been updated.' : 'Thank you! Your review has been saved.'
      );
      setSuccess(true);
      if (onSuccess) onSuccess();
      window.setTimeout(() => {
        setSuccess(false);
        onClose();
        setMessage('');
      }, 1800);
    } catch (err: any) {
      setError(err?.message || 'Unable to save your review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <Star className="w-4.5 h-4.5 fill-[#2563EB]" />
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-extrabold text-[#0F172A] tracking-tight truncate"
              >
                {existingReview ? 'Update Review' : 'Share Feedback'}
              </h2>
              <p className="text-[11px] text-[#64748B]">One review per account</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto">
          {success ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-[#0F172A]">{successMessage}</h3>
              <p className="text-xs text-[#64748B]">Thanks for helping us improve CraftoLearn.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {existingReview && (
                <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1D4ED8] flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    You already posted a review. Saving updates your existing review.
                  </span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-700 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Star Rating */}
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5E7EB] text-center space-y-1.5">
                <div className="flex items-center justify-center gap-1.5">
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
                          className={`w-7 h-7 transition-colors ${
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
                <label htmlFor="modal-fb-kit" className="block text-xs font-bold text-[#0F172A]">
                  Kit Built
                </label>
                <select
                  id="modal-fb-kit"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] bg-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">General Store Experience</option>
                  {kitOptions.map((kitName) => (
                    <option key={kitName} value={kitName}>
                      {kitName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Review Textarea */}
              <div className="space-y-1">
                <label htmlFor="modal-fb-message" className="block text-xs font-bold text-[#0F172A]">
                  Review <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  id="modal-fb-message"
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share how your build went or any suggestions."
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none resize-none"
                />
              </div>

              {/* Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="modal-fb-name" className="block text-xs font-bold text-[#0F172A]">
                    Display Name <span className="font-normal text-[#64748B]">(optional)</span>
                  </label>
                  <input
                    id="modal-fb-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full h-10 px-3 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="modal-fb-email" className="block text-xs font-bold text-[#0F172A]">
                    Email
                  </label>
                  <input
                    id="modal-fb-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={handleEmailBlur}
                    placeholder="you@example.com"
                    className="w-full h-10 px-3 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
                  />
                  <p className="text-[10px] text-[#64748B]">One review per account</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    'Saving...'
                  ) : existingReview ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Update Review</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Review</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
