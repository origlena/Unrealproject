import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  GraduationCap,
  Layers,
  Mail,
  Play,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Wifi,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useCart } from '../context/CartContext';
import { KitCard } from '../components/shop/KitCard';
import { PartCard } from '../components/shop/PartCard';
import { SectionHeader } from '../components/home/SectionHeader';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
import { HomeBannerCarousel } from '../components/home/HomeBannerCarousel';
import { HomeFaqPreview } from '../components/home/HomeFaqPreview';
import { NavigationTilesSection } from '../components/home/NavigationTilesSection';
import { ShimmerCardSkeleton } from '../components/ui/TactileUI';
import { BRAND } from '../config/brand';
import { getPrefetchHandlers } from '../utils/prefetch';
import {
  KitCatalogEntry,
  safeNumber,
  safeOptionalNumber,
  safeString,
  safeTimestampMs,
} from '../utils/catalog';
import {
  KitPickerBudget,
  KitPickerCriteria,
  KitPickerGoal,
  KitPickerLevel,
  recommendKits,
} from '../utils/search';

import heroForestKit from '../assets/images/hero_pcb_forest_kit_1798305333142.jpg';
import heroForestKitWebp600 from '../assets/images/hero_pcb_forest_kit_600.webp';
import heroForestKitWebp from '../assets/images/hero_pcb_forest_kit_1798305333142.webp';
import heroForestKitAvif600 from '../assets/images/hero_pcb_forest_kit_600.avif';
import heroForestKitAvif900 from '../assets/images/hero_pcb_forest_kit_900.avif';

interface HomePageProps {
  navigate: (path: string) => void;
}

const FIVE_STEPS = [
  { num: '1', label: 'Intro', icon: Play },
  { num: '2', label: 'Checklist', icon: ClipboardCheck },
  { num: '3', label: 'Code', icon: Code2 },
  { num: '4', label: 'Diagram', icon: Workflow },
  { num: '5', label: 'Certified', icon: Award },
];

const TRUST_STRIP = [
  { icon: Truck, label: `₹${BRAND.flatShippingFee} Pan-India`, sub: `Free on ₹${BRAND.freeShippingThreshold}+` },
  { icon: BadgeCheck, label: '7-Day DOA', sub: 'Replacement cover' },
  { icon: ShieldCheck, label: 'Instant UPI Only', sub: 'Prepaid · No COD' },
  { icon: BookOpen, label: '1–2d Dispatch', sub: 'Delivery 3–7 days' },
  { icon: Cpu, label: 'Bench-Tested', sub: 'Tested pre-ship' },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const { kits, parts, kitCategories, partCategories, loading } = useCatalog();
  const [kitFinderOpen, setKitFinderOpen] = useState(false);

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
    <div className="flex flex-col min-h-screen w-full max-w-full overflow-x-clip bg-[#F2F5FA] text-[#0F172A] font-sans animate-fade-slide-in">
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 pt-3 sm:pt-6 pb-12 space-y-5 sm:space-y-9 min-w-0">
        {/* 1. DESKTOP SPLIT HERO (Strictly PC-only: titles, subtitle & PCB image hidden on mobile to save bandwidth and space) */}
        <section
          aria-label="CraftoLearn hero"
          className="hidden lg:block relative rounded-3xl hero-studio-grid clay-card overflow-hidden"
        >
          <div className="grid grid-cols-12 gap-8 items-center p-10">
            {/* Left Copy & CTAs */}
            <div className="col-span-7 space-y-4 text-left min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] shadow-2xs">
                <Cpu className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2.25} aria-hidden="true" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                  DIY STEM &amp; Hardware Kits
                </span>
              </div>

              <h1 className="text-[3rem] font-extrabold text-[#0F172A] tracking-[-0.03em] leading-[1.08] text-balance">
                Build Real Electronics.{' '}
                <span className="text-[#2563EB]">Play. Learn. Innovate.</span>
              </h1>

              <p className="text-base text-[#334155] leading-relaxed max-w-xl">
                Pre-tested Arduino &amp; ESP32 hardware kits paired with step-by-step wiring diagrams, working code, and QR-verified STEM certificates.
              </p>

              {/* Two Primary Storefront CTAs + Quiet Learn Link */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="relative inline-flex max-w-full">
                  <button
                    type="button"
                    onClick={() => navigate('/kits')}
                    {...getPrefetchHandlers('/kits')}
                    className="clay-btn-primary h-12 px-6 rounded-2xl text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>Shop Project Kits</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  </button>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-2.5 -right-2 px-2 py-0.5 rounded-md bg-[#C4F82A] border border-[#9BCC14] text-[#0F172A] text-[9px] font-mono font-extrabold tracking-tight shadow-2xs"
                  >
                    Free Ship ₹{BRAND.freeShippingThreshold}+
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/parts')}
                  {...getPrefetchHandlers('/parts')}
                  className="btn-tactile-midnight h-12 px-5 rounded-2xl text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Cpu className="w-4 h-4 text-[#C4F82A]" strokeWidth={2.25} aria-hidden="true" />
                  <span>Shop Spare Parts</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/learn')}
                  {...getPrefetchHandlers('/learn')}
                  className="h-10 px-2.5 text-sm font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap rounded-lg"
                >
                  <Play className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                  <span>5-Step Learn</span>
                </button>
              </div>

              {/* Compact 5-Step Visual Strip */}
              <div className="pt-2">
                <ol
                  aria-label="5-step learning workflow"
                  className="inline-flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-white border border-[#E5E7EB] shadow-2xs max-w-full list-none"
                >
                  {FIVE_STEPS.map((step, idx) => (
                    <li key={step.num} className="inline-flex items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#F1F5F9]">
                        <step.icon className="w-3.5 h-3.5 text-[#2563EB] shrink-0" strokeWidth={2.25} aria-hidden="true" />
                        <span className="text-[11px] font-bold text-[#0F172A] whitespace-nowrap">
                          {step.num}. {step.label}
                        </span>
                      </div>
                      {idx < FIVE_STEPS.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-[#94A3B8] shrink-0" strokeWidth={2} aria-hidden="true" />
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Hardware Photo (Desktop only; lazy so mobile never downloads it or competes with LCP banner) */}
            <div className="col-span-5 min-w-0">
              <div className="relative rounded-2xl overflow-hidden aspect-[4/3] w-full bg-gradient-to-br from-[#EFF6FF] via-[#F1F5F9] to-[#DBEAFE] border-[1.5px] border-[#0F172A] shadow-[0_6px_0_0_#0F172A]">
                <picture className="w-full h-full block">
                  <source
                    type="image/avif"
                    srcSet={`${heroForestKitAvif600} 600w, ${heroForestKitAvif900} 900w`}
                    sizes="(min-width: 1024px) 42vw, 100vw"
                  />
                  <source
                    type="image/webp"
                    srcSet={`${heroForestKitWebp600} 600w, ${heroForestKitWebp} 900w`}
                    sizes="(min-width: 1024px) 42vw, 100vw"
                  />
                  <img
                    src={heroForestKit}
                    alt="CraftoLearn pre-tested DIY electronics PCB and ESP32 project kit"
                    width={900}
                    height={672}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </picture>
              </div>
            </div>
          </div>
        </section>

        {/* 1B. LIVE SLIDING BANNER CAROUSEL (Top Hero on Mobile; below split hero on PC) */}
        <HomeBannerCarousel navigate={navigate} />

        {/* 1C. MOBILE CTAs & COMPACT 5-STEP STRIP (Directly under the hero banner on mobile) */}
        <section
          aria-label="Quick storefront actions"
          className="lg:hidden space-y-2.5 pt-0.5"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative inline-flex max-w-full flex-1 min-w-[155px]">
              <button
                type="button"
                onClick={() => navigate('/kits')}
                {...getPrefetchHandlers('/kits')}
                className="clay-btn-primary w-full h-11 px-4 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Shop Kits</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              </button>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 right-1.5 px-2 py-0.5 rounded-md bg-[#C4F82A] border border-[#9BCC14] text-[#0F172A] text-[9px] font-mono font-extrabold tracking-tight shadow-2xs"
              >
                Free ₹{BRAND.freeShippingThreshold}+
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/parts')}
              {...getPrefetchHandlers('/parts')}
              className="btn-tactile-midnight flex-1 min-w-[145px] h-11 px-4 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5 text-[#C4F82A] shrink-0" strokeWidth={2.25} aria-hidden="true" />
              <span>Shop Spare Parts</span>
            </button>
          </div>

          <ol
            aria-label="5-step learning workflow"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-white border border-[#E5E7EB] shadow-2xs list-none"
          >
            {FIVE_STEPS.map((step, idx) => (
              <li key={step.num} className="inline-flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F1F5F9]">
                  <step.icon className="w-3 h-3 text-[#2563EB] shrink-0" strokeWidth={2.25} aria-hidden="true" />
                  <span className="text-[10.5px] font-bold text-[#0F172A] whitespace-nowrap">
                    {step.num}. {step.label}
                  </span>
                </div>
                {idx < FIVE_STEPS.length - 1 && (
                  <ArrowRight className="w-2.5 h-2.5 text-[#94A3B8] shrink-0" strokeWidth={2} aria-hidden="true" />
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* 2. COMPACT SIDE-BY-SIDE STOREFRONT SWITCHER */}
        <section aria-label="Storefront tracks" className="grid grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            id="storefront-switcher-kits"
            onClick={() => navigate('/kits')}
            {...getPrefetchHandlers('/kits')}
            className="group text-left p-4 rounded-2xl clay-card hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer flex flex-col justify-between gap-3 min-h-[106px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" strokeWidth={2} />
              </div>
              {kits.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#C4F82A] border border-[#9BCC14] text-[#0F172A] text-[10px] font-mono font-extrabold tabular-nums">
                  {kits.length} Kits
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#2563EB] transition-colors leading-tight truncate">
                  Project Kits
                </h2>
                <p className="text-[11px] sm:text-xs text-[#475569] leading-tight mt-0.5 truncate">
                  Hardware + Code
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#475569] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" strokeWidth={2.5} />
            </div>
          </button>

          <button
            type="button"
            id="storefront-switcher-parts"
            onClick={() => navigate('/parts')}
            {...getPrefetchHandlers('/parts')}
            className="group text-left p-4 rounded-2xl clay-card hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer flex flex-col justify-between gap-3 min-h-[106px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5" strokeWidth={2} />
              </div>
              {parts.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[10px] font-mono font-extrabold tabular-nums">
                  {parts.length} Parts
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#2563EB] transition-colors leading-tight truncate">
                  Spare Parts
                </h2>
                <p className="text-[11px] sm:text-xs text-[#475569] leading-tight mt-0.5 truncate">
                  Boards &amp; Sensors
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#475569] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </div>
          </button>
        </section>

        {/* 2B. POLICY & TRUST STRIP (Visible immediately near the top on mobile & desktop) */}
        <section
          aria-label="Shipping, payment and warranty policies"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3"
        >
          {TRUST_STRIP.map(({ icon: Icon, label, sub }, idx) => (
            <div
              key={label}
              className={`flex items-center gap-2.5 py-2.5 px-3 rounded-2xl clay-card bg-white min-w-0 ${
                idx === TRUST_STRIP.length - 1 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A] leading-tight truncate">{label}</p>
                <p className="text-[11px] font-medium text-[#475569] leading-tight mt-0.5 truncate">{sub}</p>
              </div>
            </div>
          ))}
        </section>

        {/* 3. HORIZONTAL SCROLLABLE LIVE CATEGORY FILTER STRIP */}
        {smartQuickFilters.length >= 2 && (
          <section aria-label="Categories" className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              <button
                type="button"
                onClick={() => navigate('/kits')}
                className="min-h-[44px] sm:min-h-[36px] px-4 rounded-xl bg-[#2563EB] text-white border-[1.5px] border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                <span>All Kits</span>
                <span className="text-[10px] font-mono text-[#C4F82A]">{kits.length}</span>
              </button>
              {smartQuickFilters.map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => navigate(pill.href)}
                  {...getPrefetchHandlers(pill.href)}
                  className="clay-pill min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl text-xs font-bold text-[#0F172A] hover:text-[#2563EB] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <span>{pill.label}</span>
                  <span className="text-[10px] font-mono text-[#475569]">{pill.count}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. FEATURED PROJECT KITS (Horizontal peek rail on mobile / 4-col grid on desktop) */}
        {(loading || featuredKits.length > 0) && (
          <section id="featured-kits-section" className="space-y-3.5">
            <SectionHeader
              title="Featured Project Kits"
              subtitle="Complete hardware boxes, tested code & 5-step interactive lab"
              actionLabel="See All"
              onAction={() => navigate('/kits')}
            />

            {loading && featuredKits.length === 0 ? (
              <ShimmerCardSkeleton count={4} />
            ) : (
              <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
                {featuredKits.map((kit) => (
                  <div key={kit.key} className="w-[74vw] max-w-[260px] sm:w-auto sm:max-w-none shrink-0 snap-start">
                    <KitCard kit={kit} navigate={navigate} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. FIND MY KIT IN 3 TAPS BANNER */}
        <button
          type="button"
          id="find-my-kit-trigger"
          onClick={() => setKitFinderOpen(true)}
          className="w-full px-4 py-4 sm:px-6 sm:py-5 rounded-2xl bg-[#0F172A] border border-[#1E293B] shadow-studio hover:shadow-studio-hover flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-[#C4F82A] text-[#0F172A] text-[9px] font-mono font-extrabold uppercase tracking-wider shrink-0">
                  3 Taps
                </span>
                <p className="text-sm sm:text-base font-extrabold text-white truncate">
                  Find My Kit
                </p>
              </div>
              <p className="text-xs text-[#CBD5E1] truncate">
                Match your skill level, budget, and project goal in seconds.
              </p>
            </div>
          </div>
          <span className="h-9 px-4 rounded-xl bg-[#C4F82A] group-hover:bg-[#B5E81E] text-[#0F172A] border border-[#9BCC14] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors">
            <span className="hidden sm:inline">Start</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" strokeWidth={2.5} />
          </span>
        </button>

        {/* 6. POPULAR SPARE PARTS (2-col mobile / 4-col desktop, content-auto) */}
        {(loading || popularParts.length > 0) && (
          <section id="popular-parts-section" className="space-y-3.5 content-auto">
            <SectionHeader
              title="Popular Electronic Parts"
              subtitle="Bench-tested boards, sensors & wires — concept images are clearly labelled where photos are pending"
              actionLabel="See All"
              onAction={() => navigate('/parts')}
            />

            {loading && popularParts.length === 0 ? (
              <ShimmerCardSkeleton count={4} />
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

        {/* 7. HONEST NEW-STORE WELCOME NOTE & INSTAGRAM */}
        <section
          aria-labelledby="new-store-welcome-heading"
          className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-7 shadow-studio flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#2563EB]">
              Honest Note from Origlena
            </p>
            <h2
              id="new-store-welcome-heading"
              className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.025em]"
            >
              We&apos;re a New Store — First Customers Welcome
            </h2>
            <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
              CraftoLearn by Origlena is just getting started. You won&apos;t find fake reviews, made-up order counts, or borrowed photos here — every kit and spare part is bench-tested before dispatch, items awaiting studio shoots carry a clear concept image label, and early buyers get direct support from us via email or Instagram.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={BRAND.socialLinks.instagram || 'https://www.instagram.com/craftolearn'}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow CraftoLearn on Instagram (opens in a new tab)"
              className="btn-tactile-cobalt h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Follow @craftolearn</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            </a>
            <a
              href={`mailto:${BRAND.supportEmail}`}
              className="h-10 px-4 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD5E1] text-[#0F172A] hover:text-[#2563EB] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Mail className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
              <span>Email Us</span>
            </a>
          </div>
        </section>

        {/* 8. BUILDER REVIEWS (Only renders when real approved reviews exist) */}
        <HomeReviewsSection navigate={navigate} />

        {/* 9. FAQ PREVIEW */}
        <HomeFaqPreview navigate={navigate} />

        {/* 10. EXPLORE CRAFTOLEARN NAVIGATION TILES */}
        <NavigationTilesSection navigate={navigate} />
      </div>

      <FindMyKitModal
        isOpen={kitFinderOpen}
        onClose={() => setKitFinderOpen(false)}
        navigate={navigate}
      />
    </div>
  );
};

interface FindMyKitModalProps {
  isOpen: boolean;
  onClose: () => void;
  navigate: (path: string) => void;
}

const FindMyKitModal: React.FC<FindMyKitModalProps> = ({ isOpen, onClose, navigate }) => {
  const { kits } = useCatalog();
  const { addToCart } = useCart();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [level, setLevel] = useState<KitPickerLevel>('beginner');
  const [budget, setBudget] = useState<KitPickerBudget>('under-1000');
  const [goal, setGoal] = useState<KitPickerGoal>('science-fair');
  const [addedSlug, setAddedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const criteria: KitPickerCriteria = { level, budget, goal };
  const recommendations: KitCatalogEntry[] =
    step === 4 ? recommendKits(kits, criteria, 2) : [];

  const handleReset = () => {
    setStep(1);
    setLevel('beginner');
    setBudget('under-1000');
    setGoal('science-fair');
    setAddedSlug(null);
  };

  const handleAdd = (kit: KitCatalogEntry) => {
    if (kit.rawProduct) {
      addToCart(kit.rawProduct, 1);
      setAddedSlug(kit.slug);
      setTimeout(() => setAddedSlug(null), 2500);
    } else {
      onClose();
      navigate(kit.source === 'project' ? `/projects/${kit.slug}` : `/product/${kit.slug}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="find-my-kit-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/65 backdrop-blur-xs animate-fade-slide-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F7F8FA]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <Compass className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <div>
              <h2 id="find-my-kit-title" className="text-sm font-extrabold text-[#0F172A] leading-none">
                Find My Kit in 3 Taps
              </h2>
              <p className="text-[11px] text-[#475569] mt-0.5 leading-none">
                {step <= 3 ? `Step ${step} of 3` : 'Your Recommended Kits'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Step 1: Experience Level */}
        {step === 1 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A]">Who is this kit for?</h3>
              <p className="text-xs text-[#475569] mt-0.5">Select the builder&apos;s experience level.</p>
            </div>

            <div className="space-y-2">
              {[
                {
                  id: 'beginner' as const,
                  title: 'Beginner / School Student',
                  desc: 'Science fairs, plug-and-play wiring, no soldering needed.',
                  icon: GraduationCap,
                },
                {
                  id: 'intermediate' as const,
                  title: 'Intermediate / Arduino Learner',
                  desc: 'C++ microcontroller coding, sensor interfacing, and breadboards.',
                  icon: Wrench,
                },
                {
                  id: 'advanced' as const,
                  title: 'Advanced / ESP32 & IoT',
                  desc: 'WiFi telemetry, web dashboards, sensors & smart automation.',
                  icon: Wifi,
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setLevel(opt.id);
                    setStep(2);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                    level === opt.id
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-white border-[#E5E7EB] hover:border-[#2563EB]/40 text-[#0F172A]'
                  }`}
                >
                  <opt.icon className="w-5 h-5 mt-0.5 text-[#2563EB] shrink-0" strokeWidth={2} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#475569] mt-0.5 leading-snug">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8] mt-1 shrink-0" strokeWidth={2} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Target Budget */}
        {step === 2 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A]">What is your budget?</h3>
              <p className="text-xs text-[#475569] mt-0.5">All kits include pre-tested parts and free code.</p>
            </div>

            <div className="space-y-2">
              {[
                {
                  id: 'under-1000' as const,
                  title: 'Under ₹1,000',
                  desc: 'Pocket-friendly science fair and starter experiment packs.',
                },
                {
                  id: '1000-2000' as const,
                  title: '₹1,000 – ₹2,000',
                  desc: 'Complete Arduino & ESP32 automation kits with guided builds.',
                },
                {
                  id: 'any' as const,
                  title: 'Any Budget',
                  desc: 'Show me the top evaluated project kits for this level.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setBudget(opt.id);
                    setStep(3);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    budget === opt.id
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-white border-[#E5E7EB] hover:border-[#2563EB]/40 text-[#0F172A]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#475569] mt-0.5">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" strokeWidth={2} />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                &larr; Back to Level
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Project Goal */}
        {step === 3 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A]">What do you want to build?</h3>
              <p className="text-xs text-[#475569] mt-0.5">Pick the project theme or school topic.</p>
            </div>

            <div className="space-y-2">
              {[
                {
                  id: 'science-fair' as const,
                  title: 'Science Fair / Exhibition Model',
                  desc: 'Automatic alarms, smart trash bins, and energy detectors.',
                },
                {
                  id: 'robotics' as const,
                  title: 'Automation & Sensor Builds',
                  desc: 'Smart parking, distance alerts, and sensor-driven projects.',
                },
                {
                  id: 'smart-iot' as const,
                  title: 'Smart Home IoT & Cloud',
                  desc: 'WiFi sensors, mobile app telemetry, and smart relays.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setGoal(opt.id);
                    setStep(4);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    goal === opt.id
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-white border-[#E5E7EB] hover:border-[#2563EB]/40 text-[#0F172A]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#475569] mt-0.5">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" strokeWidth={2} />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                &larr; Back to Budget
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Live Results View */}
        {step === 4 && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" strokeWidth={2} />
                  Best Match for You
                </h3>
                <p className="text-[11px] text-[#475569] mt-0.5 font-mono">
                  {level.toUpperCase()} · {budget === 'any' ? 'ALL BUDGETS' : budget.toUpperCase()} · {goal.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                Restart
              </button>
            </div>

            {recommendations.length > 0 ? (
              <div className="space-y-3">
                {recommendations.map((kit) => {
                  const safePrice = safeOptionalNumber(kit.price);
                  const detailPath =
                    kit.source === 'project' ? `/projects/${kit.slug}` : `/product/${kit.slug}`;
                  const isAdded = addedSlug === kit.slug;

                  return (
                    <div
                      key={kit.id}
                      className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {kit.image ? (
                          <img
                            src={kit.image}
                            alt={kit.title}
                            width={56}
                            height={56}
                            loading="lazy"
                            decoding="async"
                            className="w-14 h-14 rounded-xl object-cover bg-white border border-[#E5E7EB] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center font-mono font-bold text-xs text-[#2563EB] shrink-0">
                            KIT
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] leading-snug line-clamp-1">
                            {kit.title}
                          </p>
                          <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-1">
                            {kit.shortDescription || kit.category || 'Hardware + Code + Lab'}
                          </p>
                          {safePrice !== undefined && (
                            <p className="text-xs font-mono font-extrabold text-[#0F172A] mt-1 tabular-nums">
                              ₹{safePrice.toLocaleString('en-IN')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(detailPath);
                          }}
                          className="btn-tactile-midnight flex-1 sm:flex-none min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          View Kit
                        </button>
                        {kit.rawProduct && (
                          <button
                            type="button"
                            onClick={() => handleAdd(kit)}
                            className="btn-tactile-cobalt flex-1 sm:flex-none min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            {isAdded ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#C4F82A]" strokeWidth={2.5} />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <ShoppingBag className="w-3.5 h-3.5" strokeWidth={2} />
                                <span>Add</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center space-y-2 bg-[#F7F8FA] rounded-xl border border-[#E5E7EB]">
                <p className="text-xs font-bold text-[#0F172A]">No exact match found.</p>
                <p className="text-[11px] text-[#475569]">
                  Browse our full list of Project Kits or try another combination.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/kits');
                  }}
                  className="btn-tactile-cobalt px-4 py-2 text-xs font-extrabold rounded-xl cursor-pointer"
                >
                  Browse All Kits
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
