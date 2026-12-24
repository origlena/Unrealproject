import React from 'react';
import { ProjectShowcase } from '../../types';
import { Award, ArrowRight, Video, ExternalLink, Sparkles, User } from 'lucide-react';

interface ShowcaseCardProps {
  showcase: ProjectShowcase;
  navigate: (path: string) => void;
}

export const ShowcaseCard: React.FC<ShowcaseCardProps> = ({ showcase, navigate }) => {
  const coverImage =
    showcase.media && showcase.media.length > 0
      ? showcase.media[0]
      : 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80';

  const avatarBgColor = (() => {
    switch (showcase.makerAvatarColor) {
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
    <div
      id={`showcase-card-${showcase.id}`}
      className="bg-white rounded-2xl border border-[#E2E8E6] hover:border-orange-300 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col group text-left"
    >
      {/* Cover Media Thumbnail */}
      <div
        className="relative aspect-video w-full bg-stone-100 overflow-hidden cursor-pointer"
        onClick={() => navigate(`/community/project/${showcase.id}`)}
      >
        <img
          src={coverImage}
          alt={showcase.title}
          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
          loading="lazy"
          referrerPolicy="no-referrer"
        />

        {/* Featured Ribbon */}
        {showcase.isFeatured && (
          <div className="absolute top-3 left-3 flex items-center gap-1 px-2.5 py-1 bg-amber-500 text-white text-[11px] font-bold rounded-lg shadow-xs">
            <Sparkles className="w-3 h-3" />
            <span>Featured Build</span>
          </div>
        )}

        {/* Video Demo Indicator */}
        {showcase.videoUrl && (
          <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-0.5 bg-black/75 text-white text-[10px] font-semibold rounded-md backdrop-blur-xs">
            <Video className="w-3 h-3 text-orange-400" />
            <span>Demo</span>
          </div>
        )}

        {/* Verified Certificate Badge */}
        {showcase.certificateId && (
          <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 bg-white/95 text-teal-800 text-[10px] font-bold rounded-md shadow-xs border border-teal-200">
            <Award className="w-3.5 h-3.5 text-teal-700" />
            <span>Verified STEM Build</span>
          </div>
        )}
      </div>

      {/* Content Container */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2.5">
          {/* Category & Project Origin Tag */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200 truncate">
              {showcase.projectTitle}
            </span>
            <span className="text-stone-400 font-medium shrink-0">
              {new Date(showcase.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>

          {/* Title */}
          <h3
            onClick={() => navigate(`/community/project/${showcase.id}`)}
            className="text-base font-bold text-stone-900 line-clamp-1 group-hover:text-orange-600 transition-colors cursor-pointer"
          >
            {showcase.title}
          </h3>

          {/* Short Description */}
          <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
            {showcase.description || showcase.whatIBuilt}
          </p>

          {/* Skills Chips */}
          {showcase.skills && showcase.skills.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {showcase.skills.slice(0, 3).map((skill, idx) => (
                <span
                  key={idx}
                  className="text-[10px] font-medium bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md"
                >
                  {skill}
                </span>
              ))}
              {showcase.skills.length > 3 && (
                <span className="text-[10px] font-medium text-stone-500 bg-stone-50 px-1.5 py-0.5 rounded-md">
                  +{showcase.skills.length - 3} more
                </span>
              )}
            </div>
          )}
        </div>

        {/* Footer: Maker Profile & Action Link */}
        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (showcase.makerUsername) {
                navigate(`/maker/${showcase.makerUsername}`);
              }
            }}
            className="flex items-center gap-2 text-left group/maker cursor-pointer hover:opacity-80 transition-opacity min-w-0"
          >
            <div
              className={`w-6 h-6 rounded-full ${avatarBgColor} text-white text-[11px] font-bold flex items-center justify-center shrink-0`}
            >
              {showcase.makerDisplayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-semibold text-stone-800 group-hover/maker:text-orange-600 transition-colors truncate block">
                {showcase.makerDisplayName}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/community/project/${showcase.id}`)}
            className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>View Build</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
};
