import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroBanner } from '../../types';
import { contentService, DEFAULT_HERO_BANNERS } from '../../services/contentService';

interface HomeBannerCarouselProps {
  navigate?: (path: string) => void;
  customBannerUrl?: string | null;
}

export const HomeBannerCarousel: React.FC<HomeBannerCarouselProps> = ({
  customBannerUrl,
}) => {
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Load dynamic hero banners from Supabase
  useEffect(() => {
    let isMounted = true;
    const fetchBanners = async () => {
      try {
        setLoading(true);
        const data = await contentService.getHeroBanners();
        if (isMounted) {
          if (data && data.length > 0) {
            setBanners(data);
          } else if (customBannerUrl) {
            setBanners([{
              id: 'custom-banner',
              title: 'Showcase Banner',
              imageUrl: customBannerUrl,
              linkUrl: '',
              isActive: true,
              order: 1,
              createdAt: new Date().toISOString(),
            }]);
          } else {
            setBanners(DEFAULT_HERO_BANNERS);
          }
        }
      } catch (err) {
        console.error('Failed to load hero banners:', err);
        if (isMounted) {
          setBanners(DEFAULT_HERO_BANNERS);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchBanners();
    return () => {
      isMounted = false;
    };
  }, [customBannerUrl]);

  // Slides array (use DEFAULT_HERO_BANNERS if none exist yet on first load)
  const activeSlides = banners.length > 0 ? banners : DEFAULT_HERO_BANNERS;

  // Auto-play timer
  useEffect(() => {
    if (!isAutoPlaying || activeSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [isAutoPlaying, activeSlides.length]);

  const handlePrev = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? activeSlides.length - 1 : prev - 1));
  };

  const handleNext = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
  };

  // Touch Swipe Handlers for Mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    const isLeftSwipe = distance > 45;
    const isRightSwipe = distance < -45;

    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrev();
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (loading && activeSlides.length === 0) {
    return (
      <div className="w-full aspect-16/10 sm:aspect-16/9 md:aspect-21/9 min-h-[200px] sm:min-h-[300px] md:min-h-[360px] bg-[#F1F5F9] rounded-[20px] skeleton-shimmer border border-[#E5E7EB]" />
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-[20px] bg-[#0F172A] border border-[#1E293B] shadow-[0_12px_32px_-10px_rgba(15, 23, 42,0.35)] select-none group"
      onMouseEnter={() => setIsAutoPlaying(false)}
      onMouseLeave={() => setIsAutoPlaying(true)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Aspect Ratio Container for Responsive Graphic Banners (Advertisements Only - No Links) */}
      <div className="relative w-full aspect-16/10 sm:aspect-16/9 md:aspect-21/9 min-h-[220px] sm:min-h-[320px] md:min-h-[400px] overflow-hidden">
        {activeSlides.map((slide, idx) => {
          const isActive = idx === currentIndex;
          return (
            <div
              key={slide.id || idx}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out pointer-events-none ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'
              }`}
            >
              {/* Picture for responsive mobile vs desktop banner graphic */}
              <picture className="w-full h-full block">
                {slide.mobileImageUrl && (
                  <source media="(max-width: 640px)" srcSet={slide.mobileImageUrl} />
                )}
                <img
                  src={slide.imageUrl}
                  alt={slide.title || 'CraftoLearn Advertisement'}
                  className="w-full h-full object-cover object-center transform group-hover:scale-[1.015] transition-transform duration-700 ease-out"
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                />
              </picture>
            </div>
          );
        })}
      </div>

      {/* Navigation Arrows (visible on hover or focus) */}
      {activeSlides.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#0F172A]/55 hover:bg-[#0F172A]/85 text-white backdrop-blur-md border border-white/20 flex items-center justify-center transition-all opacity-80 hover:opacity-100 z-20 cursor-pointer shadow-md hover:scale-110 active:scale-95"
            aria-label="Previous Banner"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#0F172A]/55 hover:bg-[#0F172A]/85 text-white backdrop-blur-md border border-white/20 flex items-center justify-center transition-all opacity-80 hover:opacity-100 z-20 cursor-pointer shadow-md hover:scale-110 active:scale-95"
            aria-label="Next Banner"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Bottom Dot Indicators */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#0F172A]/50 px-3 py-1.5 rounded-full backdrop-blur-sm border border-white/15">
            {activeSlides.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(dotIdx);
                }}
                className={`h-2 transition-all duration-300 rounded-full cursor-pointer ${
                  dotIdx === currentIndex
                    ? 'w-6 bg-[#C4F82A] shadow-xs'
                    : 'w-2 bg-white/40 hover:bg-white/70'
                }`}
                aria-label={`Go to slide ${dotIdx + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
