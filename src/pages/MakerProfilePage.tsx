import React, { useState, useEffect } from 'react';
import {
  User,
  Sparkles,
  Award,
  Globe,
  Lock,
  ArrowRight,
  ExternalLink,
  Github,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Package,
  Layers,
  Edit3,
} from 'lucide-react';
import { MakerProfile, ProjectShowcase, Certificate } from '../types';
import { makerProfileService } from '../services/makerProfileService';
import { showcaseService } from '../services/showcaseService';
import { certificateService } from '../services/certificateService';
import { ShowcaseCard } from '../components/community/ShowcaseCard';
import { useAuth } from '../context/AuthContext';

interface MakerProfilePageProps {
  username: string;
  navigate: (path: string) => void;
}

export const MakerProfilePage: React.FC<MakerProfilePageProps> = ({
  username,
  navigate,
}) => {
  const { currentUser } = useAuth();
  const [profile, setProfile] = useState<MakerProfile | null>(null);
  const [showcases, setShowcases] = useState<ProjectShowcase[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadMaker = async () => {
      try {
        setLoading(true);
        const data = await makerProfileService.getMakerProfileByUsername(username);
        if (data) {
          setProfile(data);

          const isOwner = currentUser && currentUser.uid === data.userId;
          // If owner, fetch all user showcases (including drafts); otherwise only public approved
          const makerShowcases = isOwner
            ? await showcaseService.getUserShowcases(data.userId)
            : await showcaseService.getPublicMakerShowcases(data.userId);
          setShowcases(makerShowcases);

          // If public or owner, fetch verified certificates
          if (data.isPublic || isOwner) {
            const certs = await certificateService.getUserCertificates(data.userId);
            setCertificates(certs.filter((c) => c.status === 'active'));
          }
        }
      } catch (err) {
        console.error('Error loading maker profile:', err);
      } finally {
        setLoading(false);
      }
    };

    loadMaker();
  }, [username, currentUser]);

  if (loading) {
    return (
      <div className="min-h-screen py-24 text-center space-y-4">
        <div className="w-10 h-10 border-3 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-stone-500 font-medium">Loading maker portfolio...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
          <User className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-stone-900">Maker Not Found</h2>
        <p className="text-xs text-stone-500 leading-relaxed">
          No maker profile was found with the handle @{username}.
        </p>
        <button
          type="button"
          onClick={() => navigate('/community')}
          className="px-4 py-2 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700 cursor-pointer"
        >
          Explore STEM Showcases
        </button>
      </div>
    );
  }

  const isOwner = currentUser && currentUser.uid === profile.userId;

  // Privacy gate: if private and not owner
  if (!profile.isPublic && !isOwner) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-stone-900">Private Maker Profile</h2>
        <p className="text-xs text-stone-600 leading-relaxed">
          This STEM student has chosen to keep their maker portfolio and project showcases private.
        </p>
        <button
          type="button"
          onClick={() => navigate('/community')}
          className="px-4 py-2 bg-stone-800 text-white text-xs font-bold rounded-xl hover:bg-stone-900 cursor-pointer"
        >
          Return to Community Showcases
        </button>
      </div>
    );
  }

  const avatarBgColor = (() => {
    switch (profile.avatarColor) {
      case 'emerald':
        return 'bg-emerald-600';
      case 'amber':
        return 'bg-amber-600';
      case 'rose':
        return 'bg-rose-600';
      case 'cyan':
        return 'bg-cyan-600';
      case 'indigo':
        return 'bg-slate-700';
      case 'teal':
      default:
        return 'bg-[#0F766E]';
    }
  })();

  return (
    <div className="min-h-screen bg-stone-50/50 pb-24 text-left">
      {/* 1. Owner Private Banner if applicable */}
      {isOwner && !profile.isPublic && (
        <div className="bg-amber-500 text-white py-2.5 px-4 text-xs font-semibold text-center flex items-center justify-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            Your profile is currently <strong>Private</strong>. Only you can view this page preview.
            You can make it public anytime in your Account Settings.
          </span>
          <button
            type="button"
            onClick={() => navigate('/account/edit-profile')}
            className="underline font-bold ml-1 cursor-pointer"
          >
            Settings
          </button>
        </div>
      )}

      {/* 2. Hero Profile Header */}
      <div className="bg-white border-b border-stone-200 py-10 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              {/* Avatar */}
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ${avatarBgColor} text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center shadow-xs shrink-0`}
              >
                {profile.displayName.charAt(0).toUpperCase()}
              </div>

              {/* Title & Badges */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900">
                    {profile.displayName}
                  </h1>
                  <span className="text-xs font-mono font-semibold text-stone-500">
                    @{profile.username}
                  </span>
                  {profile.isPublic ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                      <Globe className="w-2.5 h-2.5" />
                      Public Maker
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                      <Lock className="w-2.5 h-2.5" />
                      Private
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                  {profile.specialization && (
                    <span className="font-semibold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-md border border-orange-200">
                      {profile.specialization}
                    </span>
                  )}
                  {profile.gradeLevel && (
                    <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md">
                      {profile.gradeLevel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Owner Action Buttons */}
            {isOwner && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/account/edit-profile')}
                  className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/account/showcase')}
                  className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Manage Builds</span>
                </button>
              </div>
            )}
          </div>

          {/* Bio */}
          {profile.bio && (
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
              {profile.bio}
            </p>
          )}

          {/* Skills & External Links */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-stone-100">
            {profile.skills && profile.skills.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider mr-1">
                  Skills:
                </span>
                {profile.skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="text-xs font-medium bg-stone-100 text-stone-700 px-2.5 py-0.5 rounded-md"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            {/* External Links */}
            <div className="flex items-center gap-3 text-xs">
              {profile.githubUrl && (
                <a
                  href={profile.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-stone-600 hover:text-stone-900 font-semibold cursor-pointer"
                >
                  <Github className="w-3.5 h-3.5" />
                  <span>GitHub</span>
                </a>
              )}
              {profile.portfolioUrl && (
                <a
                  href={profile.portfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-stone-600 hover:text-stone-900 font-semibold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Portfolio</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Main Body: Showcases & Verified Credentials */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Project Showcases */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-stone-900">
              Project Showcases ({showcases.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate('/community')}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
            >
              <span>Explore All Community Builds</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {showcases.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-stone-400 mx-auto" />
              <p className="text-xs text-stone-500">
                {isOwner
                  ? "You haven't published any project showcases yet."
                  : 'This maker has not published any public project builds yet.'}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => navigate('/account/showcase')}
                  className="px-4 py-2 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700 cursor-pointer"
                >
                  Publish Your First Build
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {showcases.map((s) => (
                <ShowcaseCard key={s.id} showcase={s} navigate={navigate} />
              ))}
            </div>
          )}
        </div>

        {/* Verified STEM Credentials */}
        {certificates.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-stone-200">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-teal-700" />
              <h2 className="text-base font-bold text-stone-900">
                Verified STEM Credentials ({certificates.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="bg-white p-5 rounded-2xl border border-teal-200/90 shadow-2xs flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        {cert.projectCategory || 'STEM Certificate'}
                      </span>
                      <span className="text-stone-400 font-mono">
                        {new Date(cert.issuedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-stone-900">
                      {cert.projectNameSnapshot}
                    </h4>
                    <p className="text-[11px] text-stone-500 font-mono">
                      ID: {cert.certificateId}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/verify-certificate/${cert.certificateId}`)}
                    className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer pt-1"
                  >
                    <span>Verify Authenticity</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
