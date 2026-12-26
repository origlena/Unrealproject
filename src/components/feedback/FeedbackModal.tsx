import React, { useState, useEffect } from 'react';
import { Star, MessageSquare, CheckCircle2, AlertCircle, X, Sparkles, Send, RefreshCw, Info } from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { useAuth } from '../../context/AuthContext';
import { FeedbackItem } from '../../types';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProjectName?: string;
  onSuccess?: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  defaultProjectName = '',
  onSuccess,
}) => {
  const { currentUser } = useAuth();

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectName, setProjectName] = useState(defaultProjectName);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [inquiryType, setInquiryType] = useState('review');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Thank you! Your feedback has been recorded.');
  const [error, setError] = useState<string | null>(null);
  const [existingReview, setExistingReview] = useState<FeedbackItem | null>(null);
  const [checkingExisting, setCheckingExisting] = useState(false);

  // Check for existing review when user/email changes
  const checkUserExistingReview = async (targetEmail?: string, targetUid?: string) => {
    const emailToCheck = targetEmail || email || currentUser?.email || undefined;
    const uidToCheck = targetUid || currentUser?.uid || undefined;

    if (!emailToCheck && !uidToCheck) return;

    try {
      setCheckingExisting(true);
      const existing = await feedbackService.getUserReview({
        userId: uidToCheck,
        userEmail: emailToCheck,
      });

      if (existing) {
        setExistingReview(existing);
        if (existing.rating) setRating(existing.rating);
        if (existing.name && !name) setName(existing.name);
        if (existing.projectName && !projectName) setProjectName(existing.projectName);
        if (existing.subject && !subject) setSubject(existing.subject);
        if (existing.message && !message) setMessage(existing.message);
      } else {
        setExistingReview(null);
      }
    } catch (err) {
      console.warn('Error checking existing user review:', err);
    } finally {
      setCheckingExisting(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccess(false);
      if (currentUser) {
        if (currentUser.displayName && !name) setName(currentUser.displayName);
        if (currentUser.email && !email) setEmail(currentUser.email);
        checkUserExistingReview(currentUser.email || undefined, currentUser.uid);
      }
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (defaultProjectName && !projectName) {
      setProjectName(defaultProjectName);
    }
  }, [defaultProjectName]);

  const handleEmailBlur = () => {
    if (email.trim()) {
      checkUserExistingReview(email.trim(), currentUser?.uid);
    }
  };

  if (!isOpen) return null;

  const getRatingLabel = (val: number) => {
    switch (val) {
      case 1:
        return 'Needs Improvement';
      case 2:
        return 'Fair - Had some hurdles';
      case 3:
        return 'Good - Built successfully';
      case 4:
        return 'Very Good - High quality';
      case 5:
        return 'Outstanding - Loved the kit!';
      default:
        return '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!message.trim()) {
      setError('Please write a brief feedback or review message.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await feedbackService.submitFeedback({
        message: message.trim(),
        rating,
        name: name.trim() || (currentUser?.displayName || 'Anonymous Builder'),
        userId: currentUser?.uid || undefined,
        userEmail: email.trim() || currentUser?.email || undefined,
        subject: subject.trim() || `${rating}★ Builder Review`,
        projectName: projectName.trim() || undefined,
        inquiryType,
        verifiedBuyer: Boolean(currentUser?.email || email),
      });

      if (res.isUpdate) {
        setSuccessMessage('Your review has been updated successfully!');
      } else {
        setSuccessMessage('Thank you! Your review has been saved.');
      }

      setSuccess(true);
      if (onSuccess) {
        onSuccess();
      }
      setTimeout(() => {
        setSuccess(false);
        onClose();
        setMessage('');
        setSubject('');
      }, 2200);
    } catch (err: any) {
      console.error('Failed to submit feedback:', err);
      setError(err.message || 'Failed to submit feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-3xl bg-white border border-[#E2E8E4] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2E8E4] bg-[#FAFAF7] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F5EC] text-[#0B5D2A] border border-teal-200 flex items-center justify-center shadow-2xs">
              <Star className="w-5 h-5 fill-[#0F766E]" />
            </div>
            <div>
              <h2 className="text-lg font-display font-extrabold text-[#111814] tracking-tight">
                {existingReview ? 'Update Your Review' : 'Leave Feedback & Review'}
              </h2>
              <p className="text-xs text-[#5A655E]">
                {existingReview
                  ? 'Update your rating and build notes (1 review per account)'
                  : 'Share your STEM build experience with the CraftoLearn maker community'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#5A655E] hover:text-[#111814] hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-7 overflow-y-auto">
          {success ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-display font-bold text-[#111814]">
                {successMessage}
              </h3>
              <p className="text-xs text-[#5A655E] max-w-sm mx-auto">
                Your rating and review has been stored in the live database. We value your input to engineer even better hardware kits.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Existing Review Policy Alert */}
              {existingReview && (
                <div className="p-3.5 rounded-2xl bg-[#E8F5EC]/80 border border-teal-200 text-xs text-[#0B5D2A] flex items-start gap-2.5 shadow-2xs">
                  <Info className="w-4 h-4 text-[#0B5D2A] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-[#0B5D2A] block">1 Review Per Account Policy</span>
                    <p className="text-[11px] text-teal-800 leading-relaxed mt-0.5">
                      You already submitted a review on{' '}
                      <strong>
                        {new Date(existingReview.createdAt || existingReview.timestamp).toLocaleDateString()}
                      </strong>
                      . Updating will replace your existing review with your latest rating and comments.
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* 1. Interactive Star Rating Selector */}
              <div className="p-4 rounded-2xl bg-[#FAFAF7] border border-[#E2E8E4] text-center space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[#5A655E]">
                  Your Overall Rating
                </label>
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
                        className="p-1 transition-transform hover:scale-120 cursor-pointer focus:outline-none"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-8 h-8 transition-colors ${
                            active
                              ? 'text-amber-400 fill-amber-400 drop-shadow-xs'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-bold text-[#0B5D2A] transition-all">
                  {getRatingLabel(hoverRating !== null ? hoverRating : rating)}
                </p>
              </div>

              {/* 2. User Name and Email Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5A655E] mb-1">
                    Your Name / Handle
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Rivera"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8E4] text-[#111814] focus:border-[#0B5D2A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5A655E] mb-1">
                    Email Address (1 review / account)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={handleEmailBlur}
                    placeholder="e.g. alex@example.com"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8E4] text-[#111814] focus:border-[#0B5D2A] focus:outline-none"
                  />
                </div>
              </div>

              {/* 3. Project / Kit Built (Optional) */}
              <div>
                <label className="block text-xs font-bold text-[#5A655E] mb-1">
                  Project Kit Built / Focus Area
                </label>
                <select
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8E4] text-[#111814] bg-white focus:border-[#0B5D2A] focus:outline-none"
                >
                  <option value="">General Hardware / Store Experience</option>
                  <option value="Obstacle Avoiding Robot Car">Obstacle Avoiding Robot Car</option>
                  <option value="Smart Plant Guardian with Soil Telemetry">Smart Plant Guardian (ESP32)</option>
                  <option value="Sonar Radar Angle Mapping Station">Sonar Radar Angle Mapping Station</option>
                  <option value="Arduino RC Boat with 2.4GHz Telemetry">Arduino RC Boat (Wireless)</option>
                  <option value="ESP32 WiFi Weather Telemetry Hub">ESP32 WiFi Weather Hub</option>
                  <option value="RFID Access Control & Smart Security">RFID Smart Door Lock</option>
                  <option value="Smart Home IoT Relay Controller">Smart Home IoT Relay Controller</option>
                  <option value="Digital Realtime Clock (RTC)">Digital Realtime Clock</option>
                </select>
              </div>

              {/* 4. Subject / Headline */}
              <div>
                <label className="block text-xs font-bold text-[#5A655E] mb-1">
                  Headline / Summary (Optional)
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Great components and easy-to-follow diagrams"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8E4] text-[#111814] focus:border-[#0B5D2A] focus:outline-none"
                />
              </div>

              {/* 5. Detailed Review Message */}
              <div>
                <label className="block text-xs font-bold text-[#5A655E] mb-1">
                  Your Review & Suggestions *
                </label>
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="What did you like about the hardware, circuit schematics, or software tutorial? Any ideas for improvement?"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8E4] text-[#111814] focus:border-[#0B5D2A] focus:outline-none"
                />
              </div>

              {/* Submit CTA */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8E4]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8E4] text-xs font-bold text-[#5A655E] hover:bg-stone-50 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0B5D2A] hover:bg-[#115E59] text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    'Saving Review...'
                  ) : existingReview ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Update My Review</span>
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
    </div>
  );
};
