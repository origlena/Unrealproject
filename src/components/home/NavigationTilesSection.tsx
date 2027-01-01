import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  HelpCircle,
  Package,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { BRAND, getShippingPolicyConfig } from '../../config/brand';

interface NavigationTilesSectionProps {
  navigate: (path: string) => void;
}

interface NavTile {
  title: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconBg: string;
  iconText: string;
}

const NAV_TILES: NavTile[] = [
  {
    title: 'All Store',
    subtitle: 'Kits & spare parts',
    href: '/shop',
    icon: ShoppingCart,
    iconBg: 'bg-[#EFF6FF]',
    iconText: 'text-[#2563EB]',
  },
  {
    title: '5-Step Learn',
    subtitle: 'Guides, code & wiring',
    href: '/learn',
    icon: BookOpen,
    iconBg: 'bg-[#ECFDF5]',
    iconText: 'text-[#059669]',
  },
  {
    title: 'My Orders',
    subtitle: 'View order history',
    href: '/account?tab=orders',
    icon: Package,
    iconBg: 'bg-[#FFFBEB]',
    iconText: 'text-[#D97706]',
  },
  {
    title: 'Track Order',
    subtitle: 'Live delivery status',
    href: '/track-order',
    icon: Truck,
    iconBg: 'bg-[#F0F9FF]',
    iconText: 'text-[#0284C7]',
  },
  {
    title: 'Verify Certificate',
    subtitle: 'Check STEM ID & QR',
    href: '/verify-certificate',
    icon: Award,
    iconBg: 'bg-[#F5F3FF]',
    iconText: 'text-[#7C3AED]',
  },
  {
    title: 'Help & Support',
    subtitle: 'WhatsApp & FAQs',
    href: '/contact',
    icon: HelpCircle,
    iconBg: 'bg-[#F1F5F9]',
    iconText: 'text-[#334155]',
  },
];

export const NavigationTilesSection: React.FC<NavigationTilesSectionProps> = ({
  navigate,
}) => {
  return (
    <section aria-labelledby="explore-craftolearn-heading" className="space-y-3.5">
      <div className="flex items-center gap-2.5">
        <span className="w-1.5 h-5 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
        <h2
          id="explore-craftolearn-heading"
          className="text-base sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.025em] leading-snug"
        >
          Explore CraftoLearn
        </h2>
      </div>

      <nav
        aria-label="Explore CraftoLearn shortcuts"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        {NAV_TILES.map(({ title, subtitle, href, icon: Icon, iconBg, iconText }) => (
          <a
            key={href}
            href={href}
            onClick={(e) => {
              e.preventDefault();
              navigate(href);
            }}
            className="rounded-2xl clay-card bg-white p-3.5 sm:p-4 flex flex-col justify-between gap-3 group min-w-0"
          >
            <div className="flex items-start justify-between gap-2">
              <div
                className={`w-10 h-10 rounded-xl ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <ArrowRight
                className="w-4 h-4 text-[#94A3B8] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                strokeWidth={2.25}
              />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-[15px] font-bold text-[#0F172A] leading-tight truncate">
                {title}
              </h3>
              <p className="text-xs text-[#475569] truncate">{subtitle}</p>
            </div>
          </a>
        ))}
      </nav>

      <p className="text-[11px] sm:text-xs text-[#475569] leading-relaxed">
        {BRAND.displayBrand} delivers pre-tested DIY electronics kits, spare parts, and
        guided 5-Step Learn projects ({getShippingPolicyConfig(BRAND.shippingScope).shortRegionLabel}) — Free Delivery on orders of ₹{BRAND.freeShippingThreshold} and above.
      </p>
    </section>
  );
};
