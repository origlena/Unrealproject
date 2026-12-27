import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Cpu,
  Headphones,
  Layers,
  QrCode,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { KitCard } from '../components/shop/KitCard';
import { PartCard } from '../components/shop/PartCard';
import { SectionHeader } from '../components/home/SectionHeader';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
import { getPrefetchHandlers } from '../utils/prefetch';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';

import heroForestKit from '../assets/images/hero_pcb_forest_kit_1798305333142.jpg';
import heroRoboticsKit from '../assets/images/hero_pcb_robotics_kit_1798305332052.jpg';

interface HomePageProps {
  navigate: (path: string) => void;
}

const HERO_SLIDES = [
  {
    id: 'diy-kits',
    pill: 'New Arrival',
    title: 'DIY Electronics Project Kits',
    subtitle: 'Hardware Box • Code • Digital Lab',
    ctaLabel: 'Explore Kits',
    href: '/kits',
    secondaryLabel: 'Shop Spare Parts',
    secondaryHref: '/parts',
    image: heroForestKit,
    alt: 'CraftoLearn green PCB and ESP32 DIY electronics project kit on dark emerald studio surface',
  },
  {
    id: 'robotics-iot',
    pill: 'Lab Tested',
    title: 'Bench-Tested Parts & Modules',
    subtitle: 'ESP32 • Arduino • Sensors • Motor Drivers',
    ctaLabel: 'Shop Spare Parts',
    href: '/parts',
    secondaryLabel: 'Project Kits',
    secondaryHref: '/kits',
    image: heroRoboticsKit,
    alt: 'CraftoLearn robotics and smart IoT hardware kit on dark emerald studio backdrop',
  },
];

const TRUST_ITEMS = [
  { icon: Truck, label: 'Fast Delivery', sub: 'West Bengal delivery' },
  { icon: ShieldCheck, label: 'Secure Payments', sub: 'Instant UPI' },
  { icon: BadgeCheck, label: 'Quality Assured', sub: 'Lab tested' },
  { icon: Headphones, label: 'Student Support', sub: 'WhatsApp help' },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const { kits, parts, kitCategories, partCategories, loading } = useCatalog();
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentHero = HERO_SLIDES[activeSlide] || HERO_SLIDES[0];

  const featuredKits = useMemo(() => {
    return [...(Array.isArray(kits) ? kits : [])]
      .sort((a, b) => {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt);
      })
      .slice(0, 4);
  }, [kits]);

  const popularParts = useMemo(() => {
    return [...(Array.isArray(parts) ? parts : [])]
      .sort((a, b) => {
        const aInStock = safeNumber(a.stock, 0) > 0 ? 1 : 0;
        const bInStock = safeNumber(b.stock, 0) > 0 ? 1 : 0;
        if (aInStock !== bInStock) return bInStock - aInStock;
        if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
        return safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt);
      })
      .slice(0, 8);
  }, [parts]);

  const smartQuickFilters = useMemo(() => {
    const pills: Array<{ key: string; label: string; count: number; href: string }> = [];
    for (const kc of Array.isArray(kitCategories) ? kitCategories : []) {
      const name = safeString(kc?.name).trim();
      if (!name) continue;
      pills.push({
        key: `kit:${kc.id}`,
        label: name,
        count: safeNumber(kc.count, 0),
        href: `/kits?category=${encodeURIComponent(name)}`,
      });
    }
    for (const pc of Array.isArray(partCategories) ? partCategories : []) {
      const name = safeString(pc?.name).trim();
      if (!name) continue;
      if (pills.some((p) => p.label.toLowerCase() === name.toLowerCase())) continue;
      pills.push({
        key: `part:${pc.id}`,
        label: name,
        count: safeNumber(pc.count, 0),
        href: `/parts?category=${encodeURIComponent(pc.id)}`,
      });
    }
    return pills.slice(0, 10);
  }, [kitCategories, partCategories]);

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F7F6] text-[#111814] font-sans animate-fade-slide-in">
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 sm:space-y-9">
        {/* 1. DARK EMERALD PCB FOREST HERO CAROUSEL */}
        <section className="relative rounded-[20px] hero-pcb-surface overflow-hidden shadow-[0_14px_38px_rgba(6,44,21,0.18)] border border-[#145C2E]/40">
          <div className="hero-pcb-grid absolute inset-0 pointer-events-none" aria-hidden="true" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#4D9A1D]/20 blur-[90px]"
          />

          <div className="relative grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-center p-5 sm:p-8 lg:p-11">
            {/* Copy */}
            <div className="md:col-span-6 lg:col-span-6 space-y-3.5 sm:space-y-4 text-left z-10">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#4D9A1D] text-white text-[11px] font-bold tracking-wide shadow-xs">
                <Sparkles className="w-3 h-3" />
                {currentHero.pill}
              </span>

              <h1 className="text-[1.75rem] sm:text-[2.45rem] lg:text-[2.95rem] font-extrabold text-white tracking-tight leading-[1.08] text-balance">
                {currentHero.title}
              </h1>

              <p className="text-xs sm:text-base font-medium text-[#C8E0D1] tracking-wide">
                {currentHero.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(currentHero.href)}
                  {...getPrefetchHandlers(currentHero.href)}
                  className="h-10 sm:h-11 px-5 sm:px-6 rounded-full bg-white hover:bg-[#E8F5EC] active:scale-[0.97] text-[#062C15] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <span>{currentHero.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate(currentHero.secondaryHref)}
                  {...getPrefetchHandlers(currentHero.secondaryHref)}
                  className="h-10 sm:h-11 px-4 sm:px-5 rounded-full bg-white/10 hover:bg-white/18 active:scale-[0.97] text-white border border-white/20 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
                >
                  <span>{currentHero.secondaryLabel}</span>
                </button>
              </div>
            </div>

            {/* Hardware Image */}
            <div className="md:col-span-6 lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#062C15]/80 aspect-[16/10] sm:aspect-[4/3] max-h-[290px] sm:max-h-[340px] w-full shadow-lg">
                <img
                  src={currentHero.image}
                  alt={currentHero.alt}
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="sync"
                  className="w-full h-full object-cover transition-opacity duration-500"
                />
              </div>
            </div>
          </div>

          {/* Clickable Carousel Dots */}
          <div className="relative flex items-center justify-center gap-2 pb-4 sm:pb-5">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? 'w-6 bg-white'
                    : 'w-2 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        </section>

        {/* 2. DUAL STOREFRONT SWITCHER (2 Bento Cards: Project Kits vs Spare Parts) */}
        <section aria-label="Choose your hardware track" className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {/* Card 1: Complete Project Kits */}
          <button
            type="button"
            id="storefront-switcher-kits"
            onClick={() => navigate('/kits')}
            {...getPrefetchHandlers('/kits')}
            className="group relative text-left p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-[#062C15] to-[#0E4D24] text-white border border-[#145C2E] shadow-sm hover:shadow-[0_14px_32px_rgba(6,44,21,0.18)] active:scale-[0.99] transition-all duration-150 cursor-pointer overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 max-w-md">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[#D1FAE5] text-[11px] font-bold">
                    <Layers className="w-3 h-3" />
                    Guided Build Track
                  </span>
                  {kits.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#4D9A1D] text-white text-[10px] font-mono font-bold tabular-nums">
                      {kits.length} {kits.length === 1 ? 'Kit' : 'Kits'} Live
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  Complete Project Kits
                </h2>
                <p className="text-xs sm:text-sm text-[#C8E0D1] leading-relaxed">
                  All-in-one hardware boxes with wiring diagrams, tested code &amp; Digital Lab certificate guides.
                </p>
              </div>

              <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#86EFAC] shrink-0 group-hover:scale-105 transition-transform">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-white/12 flex items-center justify-between text-xs font-extrabold text-white">
              <span>Explore Kits</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          {/* Card 2: Spare Parts & Components */}
          <button
            type="button"
            id="storefront-switcher-parts"
            onClick={() => navigate('/parts')}
            {...getPrefetchHandlers('/parts')}
            className="group relative text-left p-5 sm:p-6 rounded-2xl bg-white text-[#111814] border border-[#E2E8E4] hover:border-[#0B5D2A]/45 shadow-2xs hover:shadow-[0_14px_32px_rgba(6,44,21,0.08)] active:scale-[0.99] transition-all duration-150 cursor-pointer overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 max-w-md">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F5EC] text-[#0B5D2A] text-[11px] font-bold">
                    <Cpu className="w-3 h-3" />
                    Direct Component Store
                  </span>
                  {parts.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#EDF1EE] text-[#111814] text-[10px] font-mono font-bold tabular-nums">
                      {parts.length} {parts.length === 1 ? 'Part' : 'Parts'} Live
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-[#111814] tracking-tight group-hover:text-[#0B5D2A] transition-colors">
                  Spare Parts &amp; Components
                </h2>
                <p className="text-xs sm:text-sm text-[#5A655E] leading-relaxed">
                  Microcontrollers, sensors, motor drivers, jumper wires &amp; power modules — 1-tap instant cart add.
                </p>
              </div>

              <div className="w-11 h-11 rounded-2xl bg-[#E8F5EC] border border-[#0B5D2A]/15 flex items-center justify-center text-[#0B5D2A] shrink-0 group-hover:scale-105 transition-transform">
                <Cpu className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-[#E2E8E4] flex items-center justify-between text-xs font-extrabold text-[#0B5D2A]">
              <span>Shop Parts</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </section>

        {/* 3. 4-COLUMN TRUST STRIP (Single White Card with Hairline Vertical Dividers) */}
        <section className="bg-white rounded-2xl border border-[#E2E8E4] overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#E2E8E4] divide-y sm:divide-y-0">
            {TRUST_ITEMS.map(({ icon: Icon, label, sub }) => (
              <div
                key={label}
                className="flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 px-3 py-3.5 sm:px-5 sm:py-4"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" strokeWidth={1.9} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs font-bold text-[#111814] leading-tight truncate">
                    {label}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#5A655E] leading-tight mt-0.5 truncate">
                    {sub}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. SMART QUICK FILTERS (Only non-empty live categories) */}
        {smartQuickFilters.length > 0 && (
          <section aria-label="Quick catalog filters" className="space-y-3">
            <SectionHeader
              title="Browse by Topic & Category"
              actionLabel="All Store"
              onAction={() => navigate('/shop')}
            />
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {smartQuickFilters.map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => navigate(pill.href)}
                  {...getPrefetchHandlers(pill.href)}
                  className="h-9 px-3.5 rounded-full bg-white hover:bg-[#E8F5EC] border border-[#E2E8E4] hover:border-[#0B5D2A]/40 text-xs font-semibold text-[#111814] hover:text-[#0B5D2A] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                >
                  <span>{pill.label}</span>
                  <span className="text-[10px] font-mono text-[#5A655E]">({pill.count})</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 5. FEATURED PROJECT KITS (Horizontal scroll/snap on mobile, 4-col grid on desktop) */}
        {(loading || featuredKits.length > 0) && (
          <section id="featured-kits-section" className="space-y-4">
            <SectionHeader
              accentBar
              title="Featured Project Kits"
              subtitle="Complete hardware boxes paired with source code & Digital Lab guides."
              actionLabel="View All Kits"
              onAction={() => navigate('/kits')}
            />

            {loading && featuredKits.length === 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="bg-white border border-[#E2E8E4] rounded-2xl overflow-hidden"
                  >
                    <div className="aspect-[4/3] skeleton-shimmer" />
                    <div className="p-3.5 space-y-2">
                      <div className="h-3.5 w-4/5 skeleton-shimmer rounded" />
                      <div className="h-2.5 w-3/5 skeleton-shimmer rounded" />
                      <div className="h-9 w-full skeleton-shimmer rounded-xl mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
                {featuredKits.map((kit) => (
                  <div key={kit.key} className="w-[74vw] sm:w-auto shrink-0 snap-start">
                    <KitCard kit={kit} navigate={navigate} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 6. POPULAR ELECTRONIC PARTS (High-density 2-col mobile / 4-col desktop with inline steppers) */}
        {(loading || popularParts.length > 0) && (
          <section id="popular-parts-section" className="space-y-4">
            <SectionHeader
              accentBar
              title="Popular Electronic Parts"
              subtitle="Instant add-to-cart bench-tested microcontrollers, sensors & modules."
              actionLabel="View All Parts"
              onAction={() => navigate('/parts')}
            />

            {loading && popularParts.length === 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="bg-white border border-[#E2E8E4] rounded-2xl overflow-hidden"
                  >
                    <div className="aspect-[4/3] skeleton-shimmer" />
                    <div className="p-3.5 space-y-2">
                      <div className="h-3.5 w-4/5 skeleton-shimmer rounded" />
                      <div className="h-8 w-full skeleton-shimmer rounded-xl mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {popularParts.map((part) => (
                  <PartCard
                    key={part.id}
                    product={part}
                    onView={(slug) => navigate(`/product/${slug}`)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* 7. DIGITAL LAB & CERTIFICATE VALUE CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              icon: ShieldCheck,
              title: 'Lab-Tested Hardware',
              desc: 'Every board, sensor, and jumper pack is checked before dispatch so your build powers up right out of the box.',
            },
            {
              icon: BookOpen,
              title: 'Guided Digital Lab',
              desc: 'Pinout maps, step-by-step wiring diagrams, and tested Arduino/ESP32 code unlocked with your kit.',
            },
            {
              icon: QrCode,
              title: 'QR-Verified Certificate',
              desc: 'Complete your project to earn a shareable certificate with instant public verification for schools.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="p-5 rounded-2xl bg-white border border-[#E2E8E4] space-y-2.5"
            >
              <div className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center">
                <Icon className="w-4.5 h-4.5" />
              </div>
              <h3 className="text-sm font-extrabold text-[#111814]">{title}</h3>
              <p className="text-xs text-[#5A655E] leading-relaxed">{desc}</p>
            </div>
          ))}
        </section>

        {/* 8. VERIFIED BUILDER REVIEWS */}
        <HomeReviewsSection navigate={navigate} />
      </div>
    </div>
  );
};
