import React, { useState } from 'react';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  User,
  Phone,
  MapPin,
  Save,
  Check,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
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
  onOpenSavedAddresses?: () => void;
  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
}

const AVATAR_OPTIONS = [
  { key: 'teal', label: 'Teal', bg: 'bg-[#0B5D2A]', border: 'border-[#0B5D2A]' },
  { key: 'indigo', label: 'Slate Teal', bg: 'bg-[#0B5D2A]', border: 'border-teal-800' },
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
  onOpenSavedAddresses,
  saving,
  saveSuccess,
  saveError,
}) => {
  const [name, setName] = useState(userProfile?.name || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [specialization, setSpecialization] = useState(userProfile?.specialization || 'Robotics & Automation');
  const [gradeLevel, setGradeLevel] = useState(userProfile?.gradeLevel || 'High School (Grades 9-12)');
  const [avatarColor, setAvatarColor] = useState(userProfile?.avatarColor || 'teal');

  const { updatePassword } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleChangePassword = async () => {
    setPasswordMessage(null);
    if (newPassword.length < 8) {
      setPasswordMessage({ type: 'error', text: 'Password must be at least 8 characters long.' });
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
      phone: phone.trim(),
      bio: bio.trim(),
      specialization,
      gradeLevel,
      avatarColor,
    });
  };

  return (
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
      <div className="bg-white border border-[#E2E8E4] rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
          <User className="w-5 h-5 text-[#0B5D2A]" />
          <h2 className="text-base font-bold text-[#111814]">Personal Information & Builder Identity</h2>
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] focus:border-[#0B5D2A] text-sm font-medium"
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
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] focus:border-[#0B5D2A] text-sm font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1.5">
              STEM Focus / Area of Interest
            </label>
            <select
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] focus:border-[#0B5D2A] text-sm font-medium bg-white"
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] focus:border-[#0B5D2A] text-sm font-medium bg-white"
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
              Maker Bio & Project Goals
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell mentors and other builders about what you love inventing or building..."
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] focus:border-[#0B5D2A] text-sm font-medium resize-none"
            />
          </div>
        </div>

        {onOpenSavedAddresses && (
          <div className="pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={onOpenSavedAddresses}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A655E] hover:text-[#0B5D2A] transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0B5D2A]/80" />
              <span>Manage your delivery addresses &amp; GPS pins in Saved Addresses →</span>
            </button>
          </div>
        )}
      </div>

      {/* 3. Account Security & Change Password Card */}
      <div className="bg-white border border-[#E2E8E4] rounded-3xl p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
          <ShieldCheck className="w-5 h-5 text-[#0B5D2A]" />
          <h2 className="text-base font-bold text-[#111814]">Account Credentials &amp; Security</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 bg-[#F5F7F6] border border-[#E2E8E4] rounded-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A948E] block mb-1">
              Registered Email
            </span>
            <span className="font-mono font-bold text-[#111814] text-sm">{currentUser.email}</span>
          </div>

          <div className="p-3.5 bg-[#F5F7F6] border border-[#E2E8E4] rounded-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A948E] block mb-1">
              Account Role
            </span>
            <span className="font-bold text-[#111814] text-sm capitalize">
              {isAdmin ? 'Store Administrator (Full Access)' : 'Verified STEM Maker'}
            </span>
          </div>
        </div>

        {/* Inline Password Change */}
        <div className="pt-2 border-t border-[#EDF1EE] space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0B5D2A]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#111814]">
              Change Account Password
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                aria-label="New password"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] text-xs font-medium bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A655E] hover:text-[#111814] cursor-pointer"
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8E4] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] text-xs font-medium bg-white"
            />
          </div>

          {passwordMessage && (
            <p
              className={`text-xs font-semibold px-3 py-2 rounded-xl ${
                passwordMessage.type === 'success'
                  ? 'bg-[#E8F5EC] text-[#0B5D2A]'
                  : 'bg-[#FEE2E2] text-[#DC2626]'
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
              className="h-9 px-4 rounded-xl bg-[#EDF1EE] hover:bg-[#E8F5EC] hover:text-[#0B5D2A] disabled:opacity-50 text-[#111814] text-xs font-bold transition-colors cursor-pointer"
            >
              {changingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Save Action */}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="h-10 px-6 bg-[#0B5D2A] hover:bg-[#07421D] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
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
  );
};
