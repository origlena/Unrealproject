import React, { useState, useEffect } from 'react';
import { Copy, Check, Pause, Play, ArrowRight } from 'lucide-react';
import { SiteAnnouncement } from '../../types';
import { contentService } from '../../services/contentService';

interface AnnouncementBarProps {
  navigate: (path: string) => void;
}

const isValidAnnouncement = (item: SiteAnnouncement): boolean => {
  const title = (item.title || '').trim();
  const message = (item.message || '').trim();
  if (!title && !message) return false;
  if (title && message && title.toLowerCase() === message.toLowerCase()) return false;
  const combined = `${title} ${message}`.trim().toLowerCase();
  if (!combined || combined === 'coupons' || combined === 'coupons:' || combined === 'test' || combined === 'placeholder') {
    return false;
  }
  if (message && message.length < 4 && !item.couponCode) return false;
  return true;
};

const FALLBACK_ANNOUNCEMENTS: SiteAnnouncement[] = [
  {
    id: 'fallback-wb-shipping',
    title: 'DELIVERY',
    message: 'Now shipping STEM hardware kits across West Bengal (PIN 700xxx–743xxx, excl. 737xxx)',
    active: true,
    type: 'info',
    linkUrl: '/shipping',
    createdAt: '',
  },
  {
    id: 'fallback-shipping',
    title: 'DISPATCH',
    message: 'Free shipping on orders above ₹999',
    active: true,
    type: 'promotion',
    linkUrl: '/shop',
    createdAt: '',
  },
  {
    id: 'fallback-labs',
    title: 'DIGITAL LABS',
    message: 'Interactive pinouts, firmware & verified certificates with every kit',
    active: true,
    type: 'event',
    linkUrl: '/projects',
    createdAt: '',
  },
];

export const AnnouncementBar: React.FC<AnnouncementBarProps> = ({ navigate }) => {
  const [announcements, setAnnouncements] = useState<SiteAnnouncement[] | null>(null);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        const list = await contentService.getAnnouncements();
        if (isMounted) {
          setAnnouncements(list || []);
        }
      } catch (err) {
        console.error('Error fetching announcement bar items:', err);
        if (isMounted) setAnnouncements([]);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCopyCoupon = (code: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard?.writeText(code);
    setCopiedCoupon(code);
    setTimeout(() => setCopiedCoupon(null), 2000);
  };

  // While loading, avoid showing malformed text
  const validAdminItems = (announcements || []).filter(isValidAnnouncement);
  const displayItems =
    announcements === null
      ? FALLBACK_ANNOUNCEMENTS
      : announcements.length === 0
      ? FALLBACK_ANNOUNCEMENTS
      : validAdminItems;

  if (displayItems.length === 0) return null;

  const marqueeItems = [...displayItems, ...displayItems];

  const handleItemClick = (item: SiteAnnouncement) => {
    if (item.couponCode) {
      handleCopyCoupon(item.couponCode);
      return;
    }
    if (item.linkUrl) {
      navigate(item.linkUrl);
    }
  };

  return (
    <div
      id="top-announcement-bar"
      className="relative bg-[#111111] text-zinc-300 border-b border-zinc-800 select-none overflow-hidden z-40"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 px-3 sm:px-6 lg:px-8 h-8">
        <button
          type="button"
          onClick={() => setIsPaused((p) => !p)}
          className="p-1 rounded text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0 z-10"
          title={isPaused ? 'Resume announcements' : 'Pause announcements'}
          aria-label={isPaused ? 'Resume announcements' : 'Pause announcements'}
        >
          {isPaused ? <Play className="w-3 h-3 text-[#FF4D00]" /> : <Pause className="w-3 h-3" />}
        </button>

        <div className="relative flex-1 overflow-hidden mx-1">
          <div className="absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-[#111111] to-transparent pointer-events-none z-10" />
          <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-[#111111] to-transparent pointer-events-none z-10" />

          <div
            className={`animate-marquee-smooth ${isPaused ? 'marquee-paused' : ''} flex items-center gap-8 whitespace-nowrap font-mono text-xs`}
          >
            {marqueeItems.map((item, idx) => {
              const title = (item.title || '').trim();
              const message = (item.message || '').trim();
              const showTitle = Boolean(title) && title.toLowerCase() !== message.toLowerCase();

              return (
                <div
                  key={`${item.id}-${idx}`}
                  onClick={() => handleItemClick(item)}
                  className={`inline-flex items-center gap-2 shrink-0 ${
                    item.linkUrl || item.couponCode ? 'cursor-pointer hover:text-white transition-colors' : ''
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D00] shrink-0" />
                  {showTitle && (
                    <span className="font-semibold text-white uppercase tracking-wide text-[11px]">
                      {title}
                    </span>
                  )}
                  {showTitle && message && <span className="text-zinc-600">/</span>}
                  {message && <span className="text-zinc-300 text-[11px]">{message}</span>}

                  {item.couponCode && (
                    <button
                      type="button"
                      onClick={(e) => handleCopyCoupon(item.couponCode!, e)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-mono font-semibold rounded border border-zinc-700 transition-colors cursor-pointer"
                    >
                      <span>{item.couponCode}</span>
                      {copiedCoupon === item.couponCode ? (
                        <Check className="w-2.5 h-2.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-2.5 h-2.5 text-zinc-400" />
                      )}
                    </button>
                  )}

                  {item.linkUrl && !item.couponCode && (
                    <ArrowRight className="w-3 h-3 text-[#FF4D00] shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="hidden md:flex items-center gap-4 text-[11px] font-mono text-zinc-400 shrink-0 z-10">
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Track
          </button>
          <button
            type="button"
            onClick={() => navigate('/contact')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Support
          </button>
        </div>
      </div>
    </div>
  );
};
