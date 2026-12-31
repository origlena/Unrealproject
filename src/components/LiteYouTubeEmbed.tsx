import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { extractYouTubeVideoId } from '../config/seoComparisonGuides';

export { extractYouTubeVideoId };

interface LiteYouTubeEmbedProps {
  url: string;
  title: string;
  thumbnailFallback?: string;
  className?: string;
}

/**
 * Zero-bloat YouTube facade: renders a lightweight static thumbnail and
 * accessible play button on initial load, swapping in youtube-nocookie.com
 * iframe only after an explicit user click (protects LCP & INP).
 */
export const LiteYouTubeEmbed: React.FC<LiteYouTubeEmbedProps> = ({
  url,
  title,
  thumbnailFallback,
  className = '',
}) => {
  const [activated, setActivated] = useState(false);
  const videoId = extractYouTubeVideoId(url);

  if (!videoId) return null;

  const thumbnailUrl = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
  const embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#0F172A] ${className}`}
    >
      {activated ? (
        <iframe
          src={embedSrc}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setActivated(true)}
          aria-label={`Play video: ${title}`}
          className="group relative h-full w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <img
            src={thumbnailFallback || thumbnailUrl}
            alt={`${title} — video preview thumbnail`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover opacity-90 transition-transform duration-200 group-hover:scale-[1.02]"
            referrerPolicy="no-referrer"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/70 via-[#0F172A]/20 to-transparent" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-lg transition-transform duration-150 group-hover:scale-105">
              <Play className="ml-0.5 h-6 w-6 fill-current" strokeWidth={2} />
            </span>
          </span>
          <span className="absolute bottom-3 left-3 right-3 text-left text-xs font-semibold text-white line-clamp-1">
            {title}
          </span>
        </button>
      )}
    </div>
  );
};
