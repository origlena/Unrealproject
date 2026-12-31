import React, { useState, useEffect } from 'react';
import { Copy, Check, ArrowRight } from 'lucide-react';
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

export const AnnouncementBar: React.FC<AnnouncementBarProps> = ({ navigate }) => {
  const [announcements, setAnnouncements] = useState<SiteAnnouncement[] | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);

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

  const validItems = (announcements || []).filter(isValidAnnouncement);

  useEffect(() => {
    if (validItems.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % validItems.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [validItems.length]);

  if (!announcements || validItems.length === 0) {
    return null;
  }

  const currentItem = validItems[activeIdx % validItems.length];
  const title = (currentItem.title || '').trim();
  const message = (currentItem.message || '').trim();
  const showTitle = Boolean(title) && title.toLowerCase() !== message.toLowerCase();

  const handleCopyCoupon = (code: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard?.writeText(code);
    setCopiedCoupon(code);
    setTimeout(() => setCopiedCoupon(null), 2000);
  };

  const handleItemClick = () => {
    if (currentItem.couponCode) {
      handleCopyCoupon(currentItem.couponCode);
      return;
    }
    if (currentItem.linkUrl) {
      navigate(currentItem.linkUrl);
    }
  };

  const isInteractive = Boolean(currentItem.linkUrl || currentItem.couponCode);

  return (
    <div
      id="top-announcement-bar"
      role="region"
      aria-label="Store announcements"
      className="bg-[#0F172A] text-[#F1F5F9] border-b border-[#1E293B] select-none z-40"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-8 flex items-center justify-center">
        <div className="inline-flex items-center justify-center gap-2 text-[11px] font-medium max-w-full min-w-0">
          {isInteractive ? (
            <button
              type="button"
              onClick={handleItemClick}
              className="inline-flex items-center justify-center gap-2 text-[11px] font-medium truncate max-w-full cursor-pointer hover:text-white transition-colors min-w-0"
            >
              {showTitle && (
                <span className="font-mono font-bold uppercase tracking-wider text-[10px] text-[#C4F82A] shrink-0">
                  {title}
                </span>
              )}
              {showTitle && message && <span className="text-white/30 shrink-0" aria-hidden="true">|</span>}
              {message && <span className="truncate font-medium">{message}</span>}
              {currentItem.linkUrl && !currentItem.couponCode && (
                <ArrowRight className="w-3 h-3 text-[#C4F82A] shrink-0" strokeWidth={2.5} aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-flex items-center justify-center gap-2 text-[11px] font-medium truncate max-w-full min-w-0">
              {showTitle && (
                <span className="font-mono font-bold uppercase tracking-wider text-[10px] text-[#C4F82A] shrink-0">
                  {title}
                </span>
              )}
              {showTitle && message && <span className="text-white/30 shrink-0" aria-hidden="true">|</span>}
              {message && <span className="truncate font-medium">{message}</span>}
            </span>
          )}

          {currentItem.couponCode && (
            <button
              type="button"
              onClick={(e) => handleCopyCoupon(currentItem.couponCode!, e)}
              aria-label={`Copy coupon code ${currentItem.couponCode}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#C4F82A] text-[#0F172A] text-[10px] font-mono font-extrabold rounded-md hover:bg-[#B5E81E] transition-colors cursor-pointer shrink-0"
            >
              <span>{currentItem.couponCode}</span>
              {copiedCoupon === currentItem.couponCode ? (
                <Check className="w-2.5 h-2.5 text-[#0F172A]" strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Copy className="w-2.5 h-2.5 text-[#0F172A]/80" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
