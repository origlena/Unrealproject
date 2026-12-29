import React, { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { OtpCodeInput } from '../auth/OtpCodeInput';
import { normalizeIndianMobileInput } from '../../utils/storefront';
import {
  User,
  Phone,
  MapPin,
  Save,
  Check,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  MessageCircle,
} from 'lucide-react';

interface EditProfileTabProps {
  currentUser: { email?: string | null; uid: string };
  userProfile: UserProfile | null;
  isAdmin: boolean;
  onSaveProfile: (profileData: {
    name: string;
    phone: string;
    bio: string;
    specialization: string;
    gradeLevel: string;
    avatarColor: string;
  }) => Promise<void>;
  onPhoneVerified?: () => Promise<void>;
  onOpenSavedAddresses?: () => void;
  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
}

const AVATAR_OPTIONS = [
  { key: 'teal', label: 'Teal', bg: 'bg-[#2563EB]', border: 'border-[#2563EB]' },
  { key: 'indigo', label: 'Slate Teal', bg: 'bg-[#2563EB]', border: 'border-teal-800' },
  { key: 'emerald', label: 'Emerald', bg: 'bg-emerald-600', border: 'border-emerald-600' },
  { key: 'amber', label: 'Amber', bg: 'bg-amber-500', border: 'border-amber-500' },
  { key: 'rose', label: 'Rose', bg: 'bg-rose-600', border: 'border-rose-600' },
  { key: 'cyan', label: 'Cyan', bg: 'bg-cyan-600', border: 'border-cyan-600' },
];

const STEM_SPECIALIZATIONS = [
  'Robotics & Automation',
  'IoT & Smart Home Devices',
  'Arduino & Microcontrollers',
  'Embedded Systems & C/C++',
  'AI & Computer Vision',
  'Drones & Aeromodelling',
  'Electronics & PCB Design',
];

const GRADE_LEVELS = [
  'Middle School (Grades 6-8)',
  'High School (Grades 9-12)',
  'Undergraduate / Engineering',
  'STEM Educator / Instructor',
  'Hobbyist / Maker',
];

export const EditProfileTab: React.FC<EditProfileTabProps> = ({
  currentUser,
  userProfile,
  isAdmin,
  onSaveProfile,
  onPhoneVerified,
  onOpenSavedAddresses,
  saving,
  saveSuccess,
  saveError,
}) => {
  const isPhoneVerified = Boolean(userProfile?.phoneVerified && userProfile?.phone);
  const formattedVerifiedPhone = isPhoneVerified
    ? `+91 ${normalizeIndianMobileInput(userProfile?.phone || '').formatted}`
    : '';

  const [name, setName] = useState(userProfile?.name || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [specialization, setSpecialization] = useState(userProfile?.specialization || 'Robotics & Automation');
  const [gradeLevel, setGradeLevel] = useState(userProfile?.gradeLevel || 'High School (Grades 9-12)');
  const [avatarColor, setAvatarColor] = useState(userProfile?.avatarColor || 'teal');

  const { updatePassword, session } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // WhatsApp Login Number linking state
  const [waStep, setWaStep] = useState<'phone' | 'otp'>('phone');
  const [waPhoneInput, setWaPhoneInput] = useState(
    normalizeIndianMobileInput(userProfile?.phone || '').digits
  );
  const [waOtpDigits, setWaOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [waSending, setWaSending] = useState(false);
  const [waVerifying, setWaVerifying] = useState(false);
  const [waCooldown, setWaCooldown] = useState(0);
  const [waError, setWaError] = useState<string | null>(null);
  const [waSuccess, setWaSuccess] = useState<string | null>(null);
  const [waShakeKey, setWaShakeKey] = useState(0);
  const verifyInFlightRef = useRef(false);

  useEffect(() => {
    if (waCooldown <= 0) return;
    const t = window.setInterval(() => {
      setWaCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [waCooldown]);

  useEffect(() => {
    if (userProfile?.phone && isPhoneVerified) {
      setPhone(userProfile.phone);
    }
  }, [userProfile?.phone, isPhoneVerified]);

  const handleSendWaOtp = async () => {
    setWaError(null);
    setWaSuccess(null);
    const parsed = normalizeIndianMobileInput(waPhoneInput);
    if (!parsed.isValid) {
      setWaError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const token = session?.access_token;
    if (!token) {
      setWaError('Please sign in again to verify your WhatsApp number.');
      return;
    }

    try {
      setWaSending(true);
      const res = await fetch('/api/account/phone/send-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone: parsed.digits }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.ok) {
        if (body?.retryAfterSeconds) {
          setWaCooldown(Number(body.retryAfterSeconds) || 60);
        }
        setWaError(body?.error || 'Unable to send WhatsApp verification code right now.');
        return;
      }
      setWaOtpDigits(['', '', '', '', '', '']);
      setWaStep('otp');
      setWaCooldown(Number(body?.cooldownSeconds || body?.data?.cooldownSeconds || 60));
    } catch {
      setWaError('Network error while sending WhatsApp code. Please try again.');
    } finally {
      setWaSending(false);
    }
  };

  const handleVerifyWaOtp = async (codeOverride?: string) => {
    if (verifyInFlightRef.current) return;
    setWaError(null);
    setWaSuccess(null);
    const code = (codeOverride ?? waOtpDigits.join('')).trim();
    const parsed = normalizeIndianMobileInput(waPhoneInput);
    if (!parsed.isValid) {
      setWaStep('phone');
      setWaError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setWaError('Please enter the 6-digit verification code.');
      setWaShakeKey((k) => k + 1);
      return;
    }
    const token = session?.access_token;
    if (!token) {
      setWaError('Please sign in again to verify your WhatsApp number.');
      return;
    }

    verifyInFlightRef.current = true;
    try {
      setWaVerifying(true);
      const res = await fetch('/api/account/phone/verify-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone: parsed.digits, code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.ok) {
        setWaError(body?.error || 'Invalid or expired verification code.');
        setWaShakeKey((k) => k + 1);
        return;
      }
      setPhone(body?.phone || `+91${parsed.digits}`);
      setWaStep('phone');
      setWaOtpDigits(['', '', '', '', '', '']);
      setWaSuccess('WhatsApp login number verified and linked to your account.');
      if (onPhoneVerified) {
        await onPhoneVerified();
      }
    } catch {
      setWaError('Network error while verifying code. Please try again.');
      setWaShakeKey((k) => k + 1);
    } finally {
      verifyInFlightRef.current = false;
      setWaVerifying(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordMessage(null);
    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    try {
      setChangingPassword(true);
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ type: 'success', text: 'Password updated successfully.' });
    } catch (err: any) {
      setPasswordMessage({
        type: 'error',
        text: err?.message || 'Unable to update password right now. Please sign in again.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    onSaveProfile({
      name: name.trim(),
      phone: isPhoneVerified && userProfile?.phone ? userProfile.phone : phone.trim(),
      bio: bio.trim(),
      specialization,
      gradeLevel,
      avatarColor,
    });
  };

  const parsedWaPhone = normalizeIndianMobileInput(waPhoneInput);

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Notifications */}
        {saveSuccess && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl flex items-center gap-3 text-xs font-bold shadow-xs animate-in fade-in">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Profile updated successfully!</span>
          </div>
        )}

        {saveError && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl flex items-center gap-3 text-xs font-bold shadow-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {/* 1. Profile Avatar & Identity Card */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E5E7EB]">
            <User className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#0F172A]">Personal Information &amp; Builder Identity</h2>
          </div>

          {/* Avatar Color Theme */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700">
              Avatar Accent Theme
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAvatarColor(opt.key)}
                  className={`w-9 h-9 rounded-full ${opt.bg} transition-all cursor-pointer flex items-center justify-center text-white ${
                    avatarColor === opt.key ? 'ring-4 ring-[#C6E6D0] scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                  title={opt.label}
                >
                  {avatarColor === opt.key && <Check className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aditi Sharma"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Contact Phone (+91)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  type="tel"
                  value={isPhoneVerified ? formattedVerifiedPhone : phone}
                  onChange={(e) => {
                    if (!isPhoneVerified) setPhone(e.target.value);
                  }}
                  readOnly={isPhoneVerified}
                  placeholder="e.g. 9876543210"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm font-medium ${
                    isPhoneVerified
                      ? 'border-emerald-200 bg-emerald-50/50 text-[#2563EB] cursor-not-allowed'
                      : 'border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB]'
                  }`}
                />
              </div>
              {isPhoneVerified && (
                <p className="mt-1 text-[11px] font-medium text-[#2563EB]">
                  Verified login number — protected from unverified profile edits.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                STEM Focus / Area of Interest
              </label>
              <select
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] text-sm font-medium bg-white"
              >
                {STEM_SPECIALIZATIONS.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Education / Experience Level
              </label>
              <select
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] text-sm font-medium bg-white"
              >
                {GRADE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Maker Bio &amp; Project Goals
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell mentors and other builders about what you love inventing or building..."
                className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] text-sm font-medium resize-none"
              />
            </div>
          </div>

          {onOpenSavedAddresses && (
            <div className="pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={onOpenSavedAddresses}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0 text-[#2563EB]/80" />
                <span>Manage your delivery addresses &amp; GPS pins in Saved Addresses →</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Save Action for Personal Info */}
        <div className="flex justify-end -mt-4">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Profile</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* 2. WhatsApp Login Number Card (Outside profile <form> so Enter won't submit profile) */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#0F172A]">WhatsApp Login Number</h2>
          </div>
          {isPhoneVerified && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#2563EB] text-[11px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified ✓
            </span>
          )}
        </div>

        {waSuccess && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{waSuccess}</span>
          </div>
        )}

        {waError && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{waError}</span>
          </div>
        )}

        {isPhoneVerified ? (
          <div className="p-4 bg-[#F7F8FA] border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="font-mono text-base font-bold text-[#0F172A] tracking-wide">
                {formattedVerifiedPhone}
              </p>
              <p className="text-xs text-[#334155] mt-0.5">
                You can log in with Email or WhatsApp OTP
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2563EB]">
              <Lock className="w-3.5 h-3.5" />
              Linked to this account
            </span>
          </div>
        ) : waStep === 'phone' ? (
          <div className="space-y-3">
            <p className="text-xs text-[#334155]">
              Link and verify your WhatsApp number so you can sign in to this same CraftoLearn account using either Email or a 6-digit WhatsApp OTP.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 flex items-center rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15 overflow-hidden">
                <span className="px-3.5 py-2.5 text-xs font-mono font-bold text-[#0F172A] border-r border-[#E5E7EB] bg-[#F1F5F9]">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={parsedWaPhone.formatted}
                  onChange={(e) => {
                    const next = normalizeIndianMobileInput(e.target.value);
                    setWaPhoneInput(next.digits);
                    if (waError) setWaError(null);
                  }}
                  placeholder="98765 43210"
                  aria-label="WhatsApp mobile number"
                  className="flex-1 px-3.5 py-2.5 bg-transparent text-sm font-mono font-semibold text-[#0F172A] focus:outline-hidden"
                />
              </div>
              <button
                type="button"
                disabled={waSending || waCooldown > 0 || !parsedWaPhone.isValid}
                onClick={() => void handleSendWaOtp()}
                className="h-[44px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {waSending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending OTP...</span>
                  </>
                ) : waCooldown > 0 ? (
                  <span>Resend in {waCooldown}s</span>
                ) : (
                  <span>Verify via WhatsApp OTP</span>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[#334155]">
                Enter the 6-digit code sent on WhatsApp to{' '}
                <span className="font-mono font-bold text-[#0F172A]">
                  +91 {parsedWaPhone.formatted}
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setWaStep('phone');
                  setWaError(null);
                  setWaOtpDigits(['', '', '', '', '', '']);
                }}
                className="font-bold text-[#2563EB] hover:underline cursor-pointer"
              >
                Change number
              </button>
            </div>

            <div className="flex justify-start">
              <OtpCodeInput
                digits={waOtpDigits}
                onChange={setWaOtpDigits}
                disabled={waVerifying}
                hasError={Boolean(waError)}
                shakeKey={waShakeKey}
                ariaLabel="WhatsApp verification code"
                onComplete={(code) => {
                  void handleVerifyWaOtp(code);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={waVerifying || waOtpDigits.join('').length !== 6}
                onClick={() => void handleVerifyWaOtp()}
                className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
              >
                {waVerifying ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Confirm &amp; Link Number</span>
                )}
              </button>

              <button
                type="button"
                disabled={waSending || waCooldown > 0}
                onClick={() => void handleSendWaOtp()}
                className="h-10 px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#DBEAFE] disabled:opacity-50 text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer"
              >
                {waCooldown > 0 ? `Resend OTP in ${waCooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Account Security & Change Password Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-[#E5E7EB]">
          <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
          <h2 className="text-base font-bold text-[#0F172A]">Account Credentials &amp; Security</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 bg-[#F7F8FA] border border-[#E5E7EB] rounded-xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#334155] block mb-1">
              Registered Email
            </span>
            <span className="font-mono font-bold text-[#0F172A] text-sm">{currentUser.email}</span>
          </div>

          <div className="p-3.5 bg-[#F7F8FA] border border-[#E5E7EB] rounded-xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#334155] block mb-1">
              Account Role
            </span>
            <span className="font-bold text-[#0F172A] text-sm capitalize">
              {isAdmin ? 'Store Administrator (Full Access)' : 'Verified STEM Maker'}
            </span>
          </div>
        </div>

        {/* Inline Password Change */}
        <div className="pt-2 border-t border-[#E5E7EB] space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#2563EB]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
              Change Account Password
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                aria-label="New password"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] text-xs font-medium bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#334155] hover:text-[#0F172A] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              aria-label="Confirm new password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB] text-xs font-medium bg-white"
            />
          </div>

          {passwordMessage && (
            <p
              className={`text-xs font-semibold px-3 py-2 rounded-xl ${
                passwordMessage.type === 'success'
                  ? 'bg-[#DBEAFE] text-[#2563EB]'
                  : 'bg-[#FEF2F2] text-[#DC2626]'
              }`}
            >
              {passwordMessage.text}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={changingPassword || !newPassword}
              onClick={() => void handleChangePassword()}
              className="h-9 px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#DBEAFE] hover:text-[#2563EB] disabled:opacity-50 text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              {changingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
