import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Award,
  Video,
  Share2,
  Check,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Edit3,
  BookOpen,
  Package,
  Layers,
  Calendar,
  User,
  Wrench,
  AlertCircle,
} from 'lucide-react';
import { ProjectShowcase, Project, MakerProfile } from '../types';
import { showcaseService } from '../services/showcaseService';
import { projectService } from '../services/projectService';
import { makerProfileService } from '../services/makerProfileService';
import { useAuth } from '../context/AuthContext';

interface ShowcaseDetailPageProps {
  showcaseId: string;
  navigate: (path: string) => void;
}

export const ShowcaseDetailPage: React.FC<ShowcaseDetailPageProps> = ({
  showcaseId,
  navigate,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const [showcase, setShowcase] = useState<ProjectShowcase | null>(null);
  const [makerProfile, setMakerProfile] = useState<MakerProfile | null>(null);
  const [officialProject, setOfficialProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const loadShowcase = async () => {
      try {
        setLoading(true);
        const data = await showcaseService.getShowcaseById(showcaseId);
        if (data) {
          setShowcase(data);

          // Fetch maker profile
          const profile = await makerProfileService.getMakerProfile(data.userId);
          setMakerProfile(profile);

          // Fetch official project kit
          if (data.projectSlug) {
            const proj = await projectService.getProjectBySlug(data.projectSlug);
            setOfficialProject(proj);
          }
        }
      } catch (err) {
        console.error('Error loading showcase details:', err);
      } finally {
        setLoading(false);
      }
    };

    loadShowcase();
  }, [showcaseId]);

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  const getEmbeddableVideoUrl = (url: string): string | null => {
    if (!url) return null;
    try {
      if (url.includes('youtube.com/watch?v=')) {
        const videoId = url.split('watch?v=')[1]?.split('&')[0];
        return `https://www.youtube-nocookie.com/embed/${videoId}`;
      }
      if (url.includes('youtu.be/')) {
        const videoId = url.split('youtu.be/')[1]?.split('?')[0];
        return `https://www.youtube-nocookie.com/embed/${videoId}`;
      }
      if (url.includes('vimeo.com/')) {
        const videoId = url.split('vimeo.com/')[1]?.split('?')[0];
        return `https://player.vimeo.com/video/${videoId}`;
      }
    } catch {
      return null;
    }
    return null;
  };

  if (loading) {
    return (
      <div className="min-h-screen py-24 text-center space-y-4">
        <div className="w-10 h-10 border-3 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-stone-500 font-medium">Loading showcase details...</p>
      </div>
    );
  }

  if (!showcase) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-stone-900">Showcase Not Found</h2>
        <p className="text-xs text-stone-500 leading-relaxed">
          This project build may have been unpublished or removed by its author.
        </p>
        <button
          type="button"
          onClick={() => navigate('/community')}
          className="px-4 py-2 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700 cursor-pointer"
        >
          Back to Community Showcases
        </button>
      </div>
    );
  }

  const isOwner = currentUser && currentUser.uid === showcase.userId;
  const embedVideo = showcase.videoUrl ? getEmbeddableVideoUrl(showcase.videoUrl) : null;
  const mediaList = showcase.media || [];
  const currentImage = mediaList[activeMediaIndex] || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80';

  return (
    <div className="min-h-screen bg-stone-50/50 pb-24 text-left">
      {/* 1. Breadcrumbs & Top Navigation Bar */}
      <div className="bg-white border-b border-stone-200 py-3.5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-stone-500 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => navigate('/community')}
              className="hover:text-stone-900 transition-colors cursor-pointer shrink-0 font-medium"
            >
              Community
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span className="text-stone-700 font-bold truncate max-w-xs sm:max-w-md">
              {showcase.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Share'}</span>
            </button>

            {(isOwner || isAdmin) && (
              <button
                type="button"
                onClick={() => navigate('/account/showcase')}
                className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Top Header Block */}
        <div className="space-y-3 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-md">
              {showcase.projectTitle}
            </span>
            {showcase.projectCategory && (
              <span className="font-medium text-stone-600 bg-stone-100 px-2 py-0.5 rounded-md">
                {showcase.projectCategory}
              </span>
            )}
            {showcase.isFeatured && (
              <span className="inline-flex items-center gap-1 font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                <Sparkles className="w-3 h-3 text-amber-600" />
                Featured Build
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight leading-snug">
            {showcase.title}
          </h1>

          {/* Student Maker Header Link */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                if (showcase.makerUsername) {
                  navigate(`/maker/${showcase.makerUsername}`);
                }
              }}
              className="flex items-center gap-2.5 group cursor-pointer hover:opacity-85 transition-opacity"
            >
              <div className="w-8 h-8 rounded-full bg-[#0F766E] text-white font-bold text-xs flex items-center justify-center">
                {showcase.makerDisplayName.charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-stone-900 group-hover:text-orange-600 transition-colors">
                  {showcase.makerDisplayName}
                </p>
                {makerProfile?.specialization && (
                  <p className="text-[11px] text-stone-500">{makerProfile.specialization}</p>
                )}
              </div>
            </button>

            <span className="text-stone-300">·</span>

            <div className="flex items-center gap-1.5 text-xs text-stone-500">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              <span>
                {new Date(showcase.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Media Gallery & Video Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-4">
            {/* Primary Visual Player / Image Viewer */}
            <div className="bg-stone-900 rounded-2xl overflow-hidden aspect-video relative flex items-center justify-center shadow-md">
              <img
                src={currentImage}
                alt={showcase.title}
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Thumbnail Strip */}
            {mediaList.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
                {mediaList.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveMediaIndex(idx)}
                    className={`relative w-20 aspect-video rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                      activeMediaIndex === idx
                        ? 'border-orange-600 ring-2 ring-orange-600/20 scale-102'
                        : 'border-stone-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Embedded Video Demo if Available */}
            {showcase.videoUrl && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-800 uppercase tracking-wider">
                  <Video className="w-4 h-4 text-orange-600" />
                  <span>Hardware Video Demonstration</span>
                </div>
                {embedVideo ? (
                  <div className="aspect-video w-full rounded-xl overflow-hidden bg-black shadow-inner">
                    <iframe
                      src={embedVideo}
                      title="Showcase Video Demo"
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="p-3 bg-stone-50 rounded-xl flex items-center justify-between gap-3">
                    <span className="text-xs text-stone-600 truncate">{showcase.videoUrl}</span>
                    <a
                      href={showcase.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-orange-600 text-white text-xs font-bold rounded-lg hover:bg-orange-700 cursor-pointer inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Watch Demo</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* 4. Detailed Engineering Writeup */}
            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 shadow-2xs space-y-6">
              {/* What I Built */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
                  What I Built & How It Works
                </h3>
                <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                  {showcase.whatIBuilt}
                </p>
              </div>

              {/* Engineering Challenges */}
              {showcase.challenges && (
                <div className="space-y-2.5 pt-4 border-t border-stone-100">
                  <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-orange-600" />
                    Challenges Overcome & Debugging
                  </h3>
                  <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                    {showcase.challenges}
                  </p>
                </div>
              )}

              {/* Key Takeaways */}
              {showcase.lessonsLearned && (
                <div className="space-y-2.5 pt-4 border-t border-stone-100">
                  <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    Key Takeaways & Future Enhancements
                  </h3>
                  <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                    {showcase.lessonsLearned}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar / Kit Integration & Badges */}
          <div className="space-y-6">
            {/* 1. Official CraftoLearn Project Kit Card */}
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-orange-700 uppercase tracking-wider">
                <Package className="w-4 h-4 text-orange-600" />
                <span>Official STEM Project Kit</span>
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-bold text-stone-900">
                  {showcase.projectTitle}
                </h4>
                <p className="text-xs text-stone-500 leading-relaxed">
                  This build was constructed using the CraftoLearn hardware and step-by-step digital curriculum.
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/projects/${showcase.projectSlug}`)}
                  className="w-full py-2.5 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Explore Kit Curriculum</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="w-full py-2 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Browse Hardware Parts</span>
                </button>
              </div>
            </div>

            {/* 2. Verified STEM Certificate Credential Card */}
            {showcase.certificateId && (
              <div className="bg-teal-50/80 p-5 rounded-2xl border border-teal-200/90 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-teal-900 uppercase tracking-wider">
                  <Award className="w-4 h-4 text-teal-700" />
                  <span>Verified STEM Credential</span>
                </div>
                <p className="text-xs text-teal-800 leading-relaxed">
                  This physical build was reviewed and validated by CraftoLearn STEM instructors.
                </p>
                <div className="p-2.5 bg-white/90 rounded-xl border border-teal-200 text-xs text-teal-900 font-mono font-bold truncate">
                  ID: {showcase.certificateId}
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/verify-certificate/${showcase.certificateId}`)}
                  className="w-full py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify Certificate Authenticity</span>
                </button>
              </div>
            )}

            {/* 3. Skills Mastered */}
            {showcase.skills && showcase.skills.length > 0 && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-3">
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                  Skills & Concepts Applied
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {showcase.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="text-xs font-medium bg-orange-50 text-orange-800 border border-orange-200 px-2.5 py-1 rounded-lg"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Hardware Components Used */}
            {showcase.componentsUsed && showcase.componentsUsed.length > 0 && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-3">
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                  Components & Modules Used
                </h4>
                <ul className="space-y-1.5 text-xs text-stone-700">
                  {showcase.componentsUsed.map((comp, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                      <span>{comp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 5. Maker Bio Card */}
            {makerProfile && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-3">
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                  About the Maker
                </h4>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#0F766E] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {makerProfile.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-stone-900">{makerProfile.displayName}</p>
                    <p className="text-[11px] text-stone-500 font-mono">@{makerProfile.username}</p>
                  </div>
                </div>
                {makerProfile.bio && (
                  <p className="text-xs text-stone-600 leading-relaxed">{makerProfile.bio}</p>
                )}
                {makerProfile.username && (
                  <button
                    type="button"
                    onClick={() => navigate(`/maker/${makerProfile.username}`)}
                    className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer pt-1"
                  >
                    <span>View Maker Portfolio</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
