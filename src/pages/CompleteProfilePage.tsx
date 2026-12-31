import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  School,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { getSafeNextPath } from '../utils/storefront';
import {
  AUTH_INPUT_BASE,
  AuthCelebration,
  AuthShell,
  TACTILE_PRIMARY_BTN,
} from '../components/auth/AuthShell';

interface CompleteProfilePageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

const EDUCATION_LEVELS = [
  'Class 6-8',
  'Class 9-10',
  'Class 11-12',
  'College / Degree',
  'Maker / Hobbyist',
] as const;

const STEM_FOCUS_OPTIONS = [
  'IoT & ESP32',
  'Arduino',
  'Robotics',
  'Electronics',
  'Coding',
] as const;

const formatIndianPhone = (raw?: string | null): string => {
  const digits = String(raw || '').replace(/\D+/g, '').slice(-10);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return String(raw || '').trim();
};

const isSyntheticName = (name?: string | null): boolean => {
  const cleaned = String(name || '').trim();
  if (!cleaned) return true;
  if (/^wa_/i.test(cleaned)) return true;
  if (/^(student|maker|whatsapp\s*user|learner)(\s+\d{3,6})?$/i.test(cleaned)) return true;
  if (/^\+?\d[\d\s()-]{5,}$/.test(cleaned)) return true;
  return false;
};

export const CompleteProfilePage: React.FC<CompleteProfilePageProps> = ({ navigate }) => {
  const {
    currentUser,
    userProfile,
    loading: authLoading,
    needsProfileCompletion,
    signOut,
    markProfileComplete,
  } = useAuth();

  const search = typeof window !== 'undefined' ? window.location.search : '';
  const safeRedirect = getSafeNextPath(search);

  const [fullName, setFullName] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [institution, setInstitution] = useState('');
  const [stemFocus, setStemFocus] = useState<string[]>([]);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  // Prefill existing non-synthetic data when available
  useEffect(() => {
    const candidateName = userProfile?.name || currentUser?.displayName || '';
    if (candidateName && !isSyntheticName(candidateName)) {
      setFullName((prev) => prev || candidateName);
    }
    if (userProfile?.educationLevel || userProfile?.gradeLevel) {
      setEducationLevel((prev) => prev || userProfile.educationLevel || userProfile.gradeLevel || '');
    }
    if (userProfile?.institution) {
      setInstitution((prev) => prev || userProfile.institution || '');
    }
    if (Array.isArray(userProfile?.stemFocus) && userProfile.stemFocus.length > 0) {
      setStemFocus((prev) => (prev.length > 0 ? prev : userProfile.stemFocus || []));
    }
    if (userProfile?.city) setCity((prev) => prev || userProfile.city || '');
    if (userProfile?.state) setStateName((prev) => prev || userProfile.state || '');
    const emailCandidate = userProfile?.contactEmail || '';
    if (emailCandidate && !/^wa_\d+@phone\.craftolearn\.local$/i.test(emailCandidate)) {
      setContactEmail((prev) => prev || emailCandidate);
    }
  }, [currentUser, userProfile]);

  // Redirect unauthenticated users to /login, and already-complete users to destination
  useEffect(() => {
    if (authLoading || celebrating) return;
    if (!currentUser) {
      navigate('/login', { replace: true });
      return;
    }
    if (!needsProfileCompletion) {
      navigate(safeRedirect || '/account', { replace: true });
    }
  }, [authLoading, celebrating, currentUser, needsProfileCompletion, safeRedirect, navigate]);

  const toggleStemFocus = (opt: string) => {
    setStemFocus((prev) =>
      prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || celebrating) return;
    setError(null);

    const trimmedName = fullName.trim().replace(/\s+/g, ' ');
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Please enter your full name (2 to 80 characters).');
      return;
    }
    if (isSyntheticName(trimmedName)) {
      setError('Please enter your real full name.');
      return;
    }
    if (!educationLevel) {
      setError('Please select your class or education level.');
      return;
    }
    const trimmedEmail = contactEmail.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await apiRequest<{
        ok?: boolean;
        user?: {
          fullName?: string;
          name?: string;
          educationLevel?: string;
          institution?: string;
          stemFocus?: string[];
          city?: string;
          state?: string;
          contactEmail?: string;
        };
        data?: {
          user?: {
            fullName?: string;
            name?: string;
            educationLevel?: string;
            institution?: string;
            stemFocus?: string[];
            city?: string;
            state?: string;
            contactEmail?: string;
          };
        };
      }>('/api/auth/complete-profile', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({
          fullName: trimmedName,
          educationLevel,
          institution: institution.trim(),
          stemFocus,
          city: city.trim(),
          state: stateName.trim(),
          contactEmail: trimmedEmail || undefined,
        }),
      });

      const saved = res?.user || res?.data?.user;
      markProfileComplete({
        name: saved?.fullName || saved?.name || trimmedName,
        educationLevel: saved?.educationLevel || educationLevel,
        institution: saved?.institution ?? institution.trim(),
        stemFocus: saved?.stemFocus ?? stemFocus,
        city: saved?.city ?? city.trim(),
        state: saved?.state ?? stateName.trim(),
        contactEmail: saved?.contactEmail ?? trimmedEmail,
      });

      setCelebrating(true);
      window.setTimeout(() => {
        navigate(safeRedirect || '/account', { replace: true });
      }, 650);
    } catch (err: any) {
      setError(err?.message || 'Unable to save your profile right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseDifferentNumber = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  if (authLoading) {
    return (
      <AuthShell
        navigate={navigate}
        title="Complete Your Profile"
        subtitle="Setting up your CraftoLearn workspace..."
      >
        <div className="py-12 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
        </div>
      </AuthShell>
    );
  }

  if (celebrating) {
    return (
      <AuthShell
        navigate={navigate}
        title="Welcome to CraftoLearn!"
        subtitle="Your profile is ready."
      >
        <AuthCelebration
          title="Account Created!"
          subtitle={safeRedirect ? 'Taking you right back...' : 'Opening your CraftoLearn hub...'}
        />
      </AuthShell>
    );
  }

  const displayPhone = formatIndianPhone(currentUser?.phone || userProfile?.phone);

  return (
    <AuthShell
      navigate={navigate}
      title="Complete Your Profile"
      subtitle="Add a few details so we can personalize your kits, certificates, and order updates."
      stepIndicator={
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
            Step 2 of 2: Create Your Account
          </p>
          {displayPhone && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span className="font-mono">{displayPhone}</span>
              <span aria-hidden="true">·</span>
              <span>Verified</span>
            </div>
          )}
        </div>
      }
      footer={
        <button
          type="button"
          onClick={() => void handleUseDifferentNumber()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Use a different WhatsApp number</span>
        </button>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Full Name */}
        <div className="space-y-1.5">
          <label htmlFor="cp-full-name" className="block text-xs font-bold text-[#0F172A]">
            Full Name <span className="text-[#DC2626]">*</span>
          </label>
          <div className="relative">
            <UserIcon className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="cp-full-name"
              type="text"
              required
              autoComplete="name"
              maxLength={80}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Rohan Sharma"
              disabled={submitting}
              className={`${AUTH_INPUT_BASE(false)} pl-10 pr-3.5`}
            />
          </div>
        </div>

        {/* Class / Education Level */}
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#0F172A]">
            Class / Education Level <span className="text-[#DC2626]">*</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {EDUCATION_LEVELS.map((level) => {
              const selected = educationLevel === level;
              return (
                <button
                  key={level}
                  type="button"
                  disabled={submitting}
                  aria-pressed={selected}
                  onClick={() => {
                    setEducationLevel(level);
                    if (error) setError(null);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-[#F8FAFC] text-[#334155] border-[#DCE6DC] hover:border-[#2563EB]/50'
                  }`}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>

        {/* School / College Name */}
        <div className="space-y-1.5">
          <label htmlFor="cp-institution" className="block text-xs font-bold text-[#0F172A]">
            School / College Name <span className="font-normal text-[#64748B]">(optional)</span>
          </label>
          <div className="relative">
            <School className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="cp-institution"
              type="text"
              maxLength={120}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. Kendriya Vidyalaya"
              disabled={submitting}
              className={`${AUTH_INPUT_BASE(false)} pl-10 pr-3.5`}
            />
          </div>
        </div>

        {/* STEM Interests */}
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#0F172A]">
            STEM Interests <span className="font-normal text-[#64748B]">(optional)</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {STEM_FOCUS_OPTIONS.map((opt) => {
              const active = stemFocus.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={submitting}
                  aria-pressed={active}
                  onClick={() => toggleStemFocus(opt)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#2563EB]'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* City & State */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="cp-city" className="block text-xs font-bold text-[#0F172A]">
              City <span className="font-normal text-[#64748B]">(optional)</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="cp-city"
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                disabled={submitting}
                className={`${AUTH_INPUT_BASE(false)} pl-10 pr-3.5`}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cp-state" className="block text-xs font-bold text-[#0F172A]">
              State <span className="font-normal text-[#64748B]">(optional)</span>
            </label>
            <input
              id="cp-state"
              type="text"
              maxLength={80}
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State"
              disabled={submitting}
              className={`${AUTH_INPUT_BASE(false)} px-3.5`}
            />
          </div>
        </div>

        {/* Optional Email for Receipts & Certificates */}
        <div className="space-y-1.5">
          <label htmlFor="cp-email" className="block text-xs font-bold text-[#0F172A]">
            Email for Receipts &amp; Certificates{' '}
            <span className="font-normal text-[#64748B]">(optional)</span>
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="cp-email"
              type="email"
              autoComplete="email"
              maxLength={160}
              value={contactEmail}
              onChange={(e) => {
                setContactEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="you@example.com"
              disabled={submitting}
              className={`${AUTH_INPUT_BASE(false)} pl-10 pr-3.5`}
            />
          </div>
        </div>

        <button type="submit" disabled={submitting} className={TACTILE_PRIMARY_BTN}>
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creating Account...</span>
            </>
          ) : (
            <>
              <span>Create Account &amp; Continue</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
};
