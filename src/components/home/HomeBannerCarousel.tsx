import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroBanner } from '../../types';
import { contentService } from '../../services/contentService';

interface HomeBannerCarouselProps {
  navigate?: (path: string) => void;
  customBannerUrl?: string | null;
}

interface NormalizedSlide {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl: string;
  mobileImageUrl?: string;
  avifMobileSrcSet?: string;
  webpMobileSrcSet?: string;
  avifDesktopSrcSet?: string;
  webpDesktopSrcSet?: string;
  ctaText?: string;
  ctaLink?: string;
}

const KNOWN_DESKTOP_BANNER_FRAGMENT = '1798564186747-927fd636-1000052716.webp';
const KNOWN_MOBILE_BANNER_FRAGMENT = '1798564190354-b61083d7-1000052718.webp';

const LOCAL_HERO_ASSETS = {
  desktopFallback: '/assets/hero/hero-banner-desktop-960.webp',
  mobileFallback: '/assets/hero/hero-banner-mobile-480.webp',
  avifMobileSrcSet:
    '/assets/hero/hero-banner-mobile-480.avif 480w, /assets/hero/hero-banner-mobile-720.avif 720w',
  webpMobileSrcSet:
    '/assets/hero/hero-banner-mobile-480.webp 480w, /assets/hero/hero-banner-mobile-720.webp 720w',
  avifDesktopSrcSet: '/assets/hero/hero-banner-desktop-960.avif 960w',
  webpDesktopSrcSet: '/assets/hero/hero-banner-desktop-960.webp 960w',
};

const DEFAULT_PRIMARY_BANNER: NormalizedSlide = {
  id: 'default-craftolearn-hero',
  title: 'Build Real Electronics. Innovate. Pre-tested Arduino & ESP32 kits, code and spare parts.',
  imageUrl: LOCAL_HERO_ASSETS.desktopFallback,
  mobileImageUrl: LOCAL_HERO_ASSETS.mobileFallback,
  avifMobileSrcSet: LOCAL_HERO_ASSETS.avifMobileSrcSet,
  webpMobileSrcSet: LOCAL_HERO_ASSETS.webpMobileSrcSet,
  avifDesktopSrcSet: LOCAL_HERO_ASSETS.avifDesktopSrcSet,
  webpDesktopSrcSet: LOCAL_HERO_ASSETS.webpDesktopSrcSet,
  ctaLink: '/kits',
};

function isSafeLink(raw?: string): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  return /^https:\/\//i.test(val);
}

function applyLocalHeroOptimizations(slide: NormalizedSlide): NormalizedSlide {
  const matchesKnownDesktop = slide.imageUrl.includes(KNOWN_DESKTOP_BANNER_FRAGMENT);
  const matchesKnownMobile = Boolean(
    slide.mobileImageUrl && slide.mobileImageUrl.includes(KNOWN_MOBILE_BANNER_FRAGMENT)
  );
  if (!matchesKnownDesktop && !matchesKnownMobile) {
    return slide;
  }
  return {
    ...slide,
    imageUrl: matchesKnownDesktop ? LOCAL_HERO_ASSETS.desktopFallback : slide.imageUrl,
    mobileImageUrl: matchesKnownMobile ? LOCAL_HERO_ASSETS.mobileFallback : slide.mobileImageUrl,
    avifDesktopSrcSet: matchesKnownDesktop
      ? LOCAL_HERO_ASSETS.avifDesktopSrcSet
      : slide.avifDesktopSrcSet,
    webpDesktopSrcSet: matchesKnownDesktop
      ? LOCAL_HERO_ASSETS.webpDesktopSrcSet
      : slide.webpDesktopSrcSet,
    avifMobileSrcSet: matchesKnownMobile
      ? LOCAL_HERO_ASSETS.avifMobileSrcSet
      : slide.avifMobileSrcSet,
    webpMobileSrcSet: matchesKnownMobile
      ? LOCAL_HERO_ASSETS.webpMobileSrcSet
      : slide.webpMobileSrcSet,
  };
}

function normalizeBanner(b: HeroBanner & { subtitle?: string; badge?: string; ctaText?: string; ctaLink?: string }, idx: number): NormalizedSlide | null {
  const img = String(b?.imageUrl || '').trim();
  if (!img) return null;
  if (img.toLowerCase().startsWith('javascript:') || img.toLowerCase().startsWith('data:')) {
    return null;
  }
  const ctaLink = String(b.ctaLink || b.linkUrl || '').trim();
  return applyLocalHeroOptimizations({
    id: String(b.id || `banner-${idx + 1}`),
    title: String(b.title || 'CraftoLearn Hardware Showcase').trim(),
    subtitle: b.subtitle ? String(b.subtitle).trim() : undefined,
    badge: b.badge ? String(b.badge).trim() : undefined,
    imageUrl: img,
    mobileImageUrl: b.mobileImageUrl ? String(b.mobileImageUrl).trim() : undefined,
    ctaText: b.ctaText ? String(b.ctaText).trim() : undefined,
    ctaLink: isSafeLink(ctaLink) ? ctaLink : undefined,
  });
}

const HERO_BANNER_CACHE_KEY = 'cl_v6_hero_banners_swr_v2';
const HERO_BANNER_TTL_MS = 3 * 60 * 1000;

function readCachedBanners(): { slides: NormalizedSlide[]; isFresh: boolean } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(HERO_BANNER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; slides?: NormalizedSlide[] };
    if (!parsed || !Array.isArray(parsed.slides)) return null;
    const age = Date.now() - Number(parsed.savedAt || 0);
    return {
      slides: parsed.slides.map((s) => applyLocalHeroOptimizations(s)),
      isFresh: age >= 0 && age < HERO_BANNER_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeCachedBanners(slides: NormalizedSlide[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(
      HERO_BANNER_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), slides })
    );
  } catch {
    // Ignore storage quota issues
  }
}

export const HomeBannerCarousel: React.FC<HomeBannerCarouselProps> = memo(({
  navigate,
  customBannerUrl,
}) => {
  const initialCacheRef = useRef<{ slides: NormalizedSlide[]; isFresh: boolean } | null>(null);
  if (initialCacheRef.current === null) {
    initialCacheRef.current = readCachedBanners();
  }
  const hasValidCache = Boolean(initialCacheRef.current && initialCacheRef.current.slides.length > 0);
  const initialSlides = hasValidCache
    ? initialCacheRef.current!.slides
    : [DEFAULT_PRIMARY_BANNER];

  const [slides, setSlides] = useState<NormalizedSlide[]>(() => initialSlides);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  useEffect(() => {
    if (initialCacheRef.current?.isFresh && !customBannerUrl) {
      return;
    }
    let isMounted = true;
    const fetchBanners = async () => {
      try {
        const data = await contentService.getHeroBanners();
        if (!isMounted) return;
        const normalized = Array.isArray(data)
          ? data
              .filter((b) => b && b.isActive !== false && !String(b.id || '').startsWith('banner-studio-') && !String(b.id || '').startsWith('banner-arduino-') && !String(b.id || '').startsWith('banner-iot-'))
              .map((b, idx) => normalizeBanner(b as HeroBanner & { subtitle?: string; badge?: string; ctaText?: string; ctaLink?: string }, idx))
              .filter((item): item is NormalizedSlide => Boolean(item))
          : [];

        if (normalized.length > 0) {
          setSlides(normalized);
          writeCachedBanners(normalized);
          setCurrentIndex(0);
        } else if (customBannerUrl && !customBannerUrl.toLowerCase().startsWith('javascript:')) {
          const fallbackSlides = [
            {
              id: 'custom-banner',
              title: 'CraftoLearn Showcase',
              imageUrl: customBannerUrl,
            },
          ];
          setSlides(fallbackSlides);
          setCurrentIndex(0);
        } else {
          // Keep instant default banner on cold load if backend returns empty so hero never collapses
          setSlides([DEFAULT_PRIMARY_BANNER]);
          setCurrentIndex(0);
        }
      } catch {
        // Keep initial default or cached slides on transient network failure
      }
    };

    void fetchBanners();
    return () => {
      isMounted = false;
    };
  }, [customBannerUrl]);

  const totalSlides = slides.length;

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (totalSlides <= 0) return;
      setCurrentIndex(((nextIndex % totalSlides) + totalSlides) % totalSlides);
    },
    [totalSlides]
  );

  const handlePrev = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      goToIndex(currentIndex - 1);
    },
    [currentIndex, goToIndex]
  );

  const handleNext = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      goToIndex(currentIndex + 1);
    },
    [currentIndex, goToIndex]
  );

  useEffect(() => {
    if (isPaused || totalSlides <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % totalSlides);
    }, 5200);
    return () => clearInterval(timer);
  }, [isPaused, totalSlides]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (totalSlides <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartX.current = e.targetTouches[0].clientX;
    touchEndX.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const distance = touchStartX.current - touchEndX.current;
      if (distance > 40) {
        handleNext();
      } else if (distance < -40) {
        handlePrev();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
    setIsPaused(false);
  };

  const handleSlideAction = (link?: string) => {
    if (!link) return;
    if (link.startsWith('/')) {
      if (navigate) {
        navigate(link);
      } else {
        window.location.href = link;
      }
      return;
    }
    if (/^https:\/\//i.test(link)) {
      window.location.assign(link);
    }
  };

  if (totalSlides === 0) {
    return null;
  }

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured CraftoLearn storefront banners"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden rounded-3xl clay-card bg-gradient-to-br from-[#EFF6FF] via-[#F1F5F9] to-[#DBEAFE] select-none group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F2F5FA]"
    >
      {/* Smooth GPU translateX slide track */}
      <div
        aria-live="off"
        className="flex w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        style={{ transform: `translate3d(-${currentIndex * 100}%, 0, 0)` }}
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            aria-hidden={idx !== currentIndex}
            className="relative w-full shrink-0 aspect-[16/9] sm:aspect-[21/9] max-h-[520px] overflow-hidden bg-gradient-to-br from-[#EFF6FF] via-[#F1F5F9] to-[#DBEAFE]"
          >
            <picture className="w-full h-full block">
              {slide.avifMobileSrcSet && (
                <source
                  media="(max-width: 1023px)"
                  type="image/avif"
                  srcSet={slide.avifMobileSrcSet}
                  sizes="(max-width: 640px) 100vw, 96vw"
                />
              )}
              {slide.webpMobileSrcSet && (
                <source
                  media="(max-width: 1023px)"
                  type="image/webp"
                  srcSet={slide.webpMobileSrcSet}
                  sizes="(max-width: 640px) 100vw, 96vw"
                />
              )}
              {slide.avifDesktopSrcSet && (
                <source
                  media="(min-width: 1024px)"
                  type="image/avif"
                  srcSet={slide.avifDesktopSrcSet}
                  sizes="(max-width: 1280px) 96vw, 1280px"
                />
              )}
              {slide.webpDesktopSrcSet && (
                <source
                  media="(min-width: 1024px)"
                  type="image/webp"
                  srcSet={slide.webpDesktopSrcSet}
                  sizes="(max-width: 1280px) 96vw, 1280px"
                />
              )}
              {!slide.avifMobileSrcSet && !slide.webpMobileSrcSet && slide.mobileImageUrl && (
                <source media="(max-width: 640px)" srcSet={slide.mobileImageUrl} />
              )}
              <img
                src={slide.imageUrl}
                alt={slide.title || 'CraftoLearn featured hardware banner'}
                width={1200}
                height={675}
                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 96vw, 1280px"
                className="w-full h-full object-cover object-center"
                referrerPolicy="no-referrer"
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding={idx === 0 ? 'sync' : 'async'}
              />
            </picture>

            {/* Subtle legibility gradient only when slide carries copy/CTA */}
            {(slide.badge || slide.subtitle || slide.ctaText) && (
              <>
                <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/85 via-[#0F172A]/45 to-transparent pointer-events-none" />
                <div className="absolute inset-0 flex flex-col justify-center p-4 sm:p-8 lg:p-10 max-w-xl gap-1.5 sm:gap-3">
                  {slide.badge && (
                    <span className="inline-flex w-fit items-center px-2 py-0.5 rounded-lg bg-[#C4F82A] border border-[#9BCC14] text-[#0F172A] text-[9.5px] sm:text-[10px] font-mono font-extrabold uppercase tracking-wider">
                      {slide.badge}
                    </span>
                  )}
                  <h2 className="text-base sm:text-2xl lg:text-3xl font-extrabold text-white tracking-[-0.025em] leading-tight line-clamp-2">
                    {slide.title}
                  </h2>
                  {slide.subtitle && (
                    <p className="hidden sm:block text-xs sm:text-sm text-[#E2E8F0] leading-relaxed line-clamp-2 max-w-md">
                      {slide.subtitle}
                    </p>
                  )}
                  {slide.ctaText && slide.ctaLink && (
                    <div className="pt-0.5 sm:pt-1">
                      <button
                        type="button"
                        tabIndex={idx === currentIndex ? 0 : -1}
                        onClick={() => handleSlideAction(slide.ctaLink)}
                        className="clay-btn-primary min-h-[44px] sm:min-h-[40px] px-4 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>{slide.ctaText}</span>
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Tactile Arrow Controls */}
      {totalSlides > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous banner"
            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-[#0F172A] border border-[#E2E8F0] items-center justify-center transition-transform hover:scale-105 active:scale-95 z-20 cursor-pointer shadow-md"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next banner"
            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-[#0F172A] border border-[#E2E8F0] items-center justify-center transition-transform hover:scale-105 active:scale-95 z-20 cursor-pointer shadow-md"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
          </button>

          {/* Stretchy Electric Cobalt Pill Indicators */}
          <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 bg-[#0F172A]/60 backdrop-blur-sm px-2 py-0.5 rounded-full border border-white/15">
            {slides.map((slide, dotIdx) => {
              const isActive = dotIdx === currentIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToIndex(dotIdx);
                  }}
                  aria-label={`Go to banner ${dotIdx + 1} of ${totalSlides}`}
                  aria-current={isActive ? 'true' : undefined}
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] p-1 cursor-pointer"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-7 bg-[#2563EB] ring-1 ring-[#C4F82A]/70'
                        : 'w-2 bg-white/55 hover:bg-white/85'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
});

HomeBannerCarousel.displayName = 'HomeBannerCarousel';
