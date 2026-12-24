import React, { useState, useEffect } from 'react';
import { UserProfile, ShippingAddress, MakerProfile } from '../../types';
import { makerProfileService } from '../../services/makerProfileService';
import { BRAND } from '../../config/brand';
import { FEATURES } from '../../config/features';
import {
  User,
  Phone,
  MapPin,
  Save,
  Check,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Globe,
  Lock,
  Github,
  Link,
  ExternalLink,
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
    shippingAddress?: ShippingAddress;
  }) => Promise<void>;
  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
}

const AVATAR_OPTIONS = [
  { key: 'teal', label: 'Teal', bg: 'bg-[#0F766E]', border: 'border-[#0F766E]' },
  { key: 'indigo', label: 'Slate Teal', bg: 'bg-teal-800', border: 'border-teal-800' },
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

  // Maker Profile States
  const [makerProfile, setMakerProfile] = useState<MakerProfile | null>(null);
  const [isPublic, setIsPublic] = useState(false);
  const [username, setUsername] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'checking' | 'available' | 'taken' | 'invalid' | null>(null);

  useEffect(() => {
    if (userProfile) {
      makerProfileService.getOrCreateMakerProfile(userProfile).then((mp) => {
        setMakerProfile(mp);
        setIsPublic(mp.isPublic);
        setUsername(mp.username);
        setGithubUrl(mp.githubUrl || '');
        setPortfolioUrl(mp.portfolioUrl || '');
      }).catch(console.error);
    }
  }, [userProfile]);

  const handleUsernameChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
    setUsername(raw);

    if (!raw || raw.length < 3) {
      setUsernameStatus(raw.length === 0 ? null : 'invalid');
      return;
    }

    if (makerProfile && raw === makerProfile.username) {
      setUsernameStatus('available');
      return;
    }

    setUsernameStatus('checking');
    try {
      const isAvail = await makerProfileService.checkUsernameAvailable(raw, currentUser.uid);
      setUsernameStatus(isAvail ? 'available' : 'taken');
    } catch {
      setUsernameStatus(null);
    }
  };

  // Address fields
  const [addressLine1, setAddressLine1] = useState(userProfile?.shippingAddress?.addressLine1 || '');
  const [addressLine2, setAddressLine2] = useState(userProfile?.shippingAddress?.addressLine2 || '');
  const [city, setCity] = useState(userProfile?.shippingAddress?.city || '');
  const [state, setState] = useState(userProfile?.shippingAddress?.state || '');
  const [postalCode, setPostalCode] = useState(userProfile?.shippingAddress?.postalCode || '');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeFeedback, setPincodeFeedback] = useState<string | null>(null);

  // Auto-fill city/state on 6-digit Indian PIN code lookup
  const handlePincodeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPostalCode(val);
    setPincodeFeedback(null);

    if (val.length === 6) {
      setPincodeLoading(true);
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${val}`);
        const data = await res.json();
        if (data && data[0] && data[0].Status === 'Success' && data[0].PostOffice && data[0].PostOffice.length > 0) {
          const po = data[0].PostOffice[0];
          const fetchedDistrict = po.District || po.Block || po.Circle;
          const fetchedState = po.State;
          if (fetchedDistrict) setCity(fetchedDistrict);
          if (fetchedState) setState(fetchedState);
          setPincodeFeedback(`Auto-detected: ${fetchedDistrict}, ${fetchedState}`);
        } else {
          setPincodeFeedback('PIN code not found in postal database. You can manually enter city & state.');
        }
      } catch (err) {
        console.warn('Pincode lookup error:', err);
      } finally {
        setPincodeLoading(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let shippingAddress: ShippingAddress | undefined = undefined;
    if (addressLine1.trim() || city.trim() || postalCode.trim()) {
      shippingAddress = {
        fullName: name.trim() || 'Maker',
        email: currentUser.email || '',
        phone: phone.trim(),
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim() || undefined,
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        country: 'India',
      };
    }

    // Also update Maker Profile in background
    try {
      if (username.trim()) {
        await makerProfileService.updateMakerProfile(currentUser.uid, {
          displayName: name.trim(),
          username: username.trim(),
          isPublic,
          bio: bio.trim(),
          specialization,
          gradeLevel,
          avatarColor,
          githubUrl: githubUrl.trim(),
          portfolioUrl: portfolioUrl.trim(),
        });
      }
    } catch (err) {
      console.error('Error updating maker profile settings:', err);
    }

    onSaveProfile({
      name: name.trim(),
      phone: phone.trim(),
      bio: bio.trim(),
      specialization,
      gradeLevel,
      avatarColor,
      shippingAddress,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Notifications */}
      {saveSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl flex items-center gap-3 text-xs font-bold shadow-xs animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Profile and default shipping address updated successfully!</span>
        </div>
      )}

      {saveError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl flex items-center gap-3 text-xs font-bold shadow-xs">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* 1. Profile Avatar & Identity Card */}
      <div className="bg-white border border-[#E2E8E6] rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
          <User className="w-5 h-5 text-[#0F766E]" />
          <h2 className="text-base font-bold text-[#17201F]">Personal Information & Builder Identity</h2>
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
                  avatarColor === opt.key ? 'ring-4 ring-teal-200 scale-110' : 'opacity-80 hover:opacity-100'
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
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
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium bg-white"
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium bg-white"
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
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium resize-none"
            />
          </div>
        </div>
      </div>

      {/* 2. Maker Profile & Community Visibility */}
      {FEATURES.ENABLE_MAKER_PROFILES && (
      <div className="bg-white border border-[#E2E8E6] rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-orange-600" />
            <div>
              <h2 className="text-base font-bold text-[#17201F]">
                Maker Profile & Community Visibility
              </h2>
              <p className="text-xs text-[#64706E]">
                Configure your public handle, social links, and privacy settings for the STEM community.
              </p>
            </div>
          </div>

          {username && (
            <a
              href={`/maker/${username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0"
            >
              <span>View Live Portfolio</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Public / Private Toggle */}
        <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {isPublic ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                  <Globe className="w-3 h-3" />
                  Public Maker Portfolio
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-stone-600 bg-stone-200 px-2 py-0.5 rounded-full">
                  <Lock className="w-3 h-3" />
                  Private Portfolio
                </span>
              )}
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              {isPublic
                ? 'Your maker profile and approved project builds are publicly visible to the CraftoLearn community.'
                : 'Your profile is private. Only you can view your maker page and builds.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsPublic(!isPublic)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
              isPublic
                ? 'bg-[#F4F4F1] text-[#111111] border border-[#E4E4DF] hover:border-[#C8C8C0]'
                : 'bg-[#111111] text-white hover:bg-[#262626]'
            }`}
          >
            {isPublic ? 'Switch to Private' : 'Make Portfolio Public'}
          </button>
        </div>

        {/* Username Handle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1.5">
              Maker Handle (@username)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-mono text-stone-400">@</span>
              <input
                type="text"
                value={username}
                onChange={handleUsernameChange}
                placeholder="maker_handle"
                className="w-full pl-8 pr-24 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-orange-600 focus:border-orange-600 text-sm font-mono font-medium"
              />
              <div className="absolute right-3 top-2.5">
                {usernameStatus === 'checking' && (
                  <RefreshCw className="w-4 h-4 text-stone-400 animate-spin" />
                )}
                {usernameStatus === 'available' && (
                  <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Available
                  </span>
                )}
                {usernameStatus === 'taken' && (
                  <span className="text-[11px] font-bold text-rose-600">Taken</span>
                )}
                {usernameStatus === 'invalid' && (
                  <span className="text-[11px] font-bold text-amber-600">Min 3 chars</span>
                )}
              </div>
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              Used in your public profile URL: {(BRAND.siteUrl || '').replace(/^https?:\/\//, '')}/maker/{username || 'yourhandle'}
            </p>
          </div>

          {/* Social Links */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                GitHub Profile URL (Optional)
              </label>
              <div className="relative">
                <Github className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Personal Portfolio or Blog URL (Optional)
              </label>
              <div className="relative">
                <Link className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://myportfolio.dev"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 3. Default Shipping & Delivery Address */}
      <div className="bg-white border border-[#E2E8E6] rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-[#0F766E]" />
            <div>
              <h2 className="text-base font-bold text-[#17201F]">Default Shipping Address</h2>
              <p className="text-xs text-[#64706E]">Auto-filled during kit checkout for express courier delivery.</p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1.5">
              House / Flat No., Building & Street Address
            </label>
            <input
              type="text"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="e.g. Flat 402, Sunshine Residency, 12th Main Road"
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1.5">
              Area / Locality / Landmark
            </label>
            <input
              type="text"
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
              placeholder="e.g. Near Indiranagar Metro Station"
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                PIN Code (6 digits)
              </label>
              <div className="relative">
                <input
                  type="text"
                  maxLength={6}
                  value={postalCode}
                  onChange={handlePincodeChange}
                  placeholder="700001"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-mono font-bold tracking-wider"
                />
                {pincodeLoading && (
                  <RefreshCw className="w-4 h-4 animate-spin text-[#0F766E] absolute right-3 top-3" />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                City / District
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Kolkata"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                State
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g. West Bengal"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8E6] focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-[#0F766E] text-sm font-medium"
              />
            </div>
          </div>

          {pincodeFeedback && (
            <p className="text-xs text-[#0F766E] font-semibold bg-teal-50 p-2.5 rounded-xl border border-teal-100">
              {pincodeFeedback}
            </p>
          )}
        </div>
      </div>

      {/* 3. Account Security & Provider Card */}
      <div className="bg-white border border-[#E2E8E6] rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h2 className="text-base font-bold text-[#17201F]">Account Credentials & Security</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 bg-stone-50 border border-stone-200/70 rounded-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
              Registered Email
            </span>
            <span className="font-mono font-bold text-stone-800 text-sm">{currentUser.email}</span>
          </div>

          <div className="p-3.5 bg-stone-50 border border-stone-200/70 rounded-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
              Account Role
            </span>
            <span className="font-bold text-stone-800 text-sm capitalize">
              {isAdmin ? 'Store Administrator (Full Access)' : 'Verified STEM Maker'}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Save Action */}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="h-10 px-6 bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
        >
          {saving ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Saving Profile...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Save Profile & Address</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
