import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Compass,
  Cpu,
  GraduationCap,
  Layers,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useCart } from '../context/CartContext';
import { KitCard } from '../components/shop/KitCard';
import { PartCard } from '../components/shop/PartCard';
import { SectionHeader } from '../components/home/SectionHeader';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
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
import heroRoboticsKit from '../assets/images/hero_pcb_robotics_kit_1798305332052.jpg';

interface HomePageProps {
  navigate: (path: string) => void;
}

const HERO_SLIDES = [
  {
    id: 'diy-kits',
    eyebrow: 'ORIGLENA LABS',
    title: 'Build Real Electronics.',
    subtitle: 'Pre-tested kits, code & spare parts.',
    ctaLabel: 'Explore Kits',
    href: '/kits',
    image: heroForestKit,
    alt: 'CraftoLearn green PCB and ESP32 DIY electronics project kit',
  },
  {
    id: 'robotics-iot',
    eyebrow: 'BENCH TESTED',
    title: 'Genuine Parts, Ready to Ship.',
    subtitle: 'Microcontrollers, sensors & motor modules.',
    ctaLabel: 'Shop Parts',
    href: '/parts',
    image: heroRoboticsKit,
    alt: 'CraftoLearn robotics and smart IoT hardware kit',
  },
];

const TRUST_STRIP = [
  { icon: BadgeCheck, label: 'Lab Tested' },
  { icon: ShieldCheck, label: 'Instant UPI' },
  { icon: Truck, label: 'WB Delivery' },
  { icon: BookOpen, label: 'Digital Lab' },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const { kits, parts, kitCategories, partCategories, loading } = useCatalog();
  const [activeSlide, setActiveSlide] = useState(0);
  const [kitFinderOpen, setKitFinderOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 7000);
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
    <div className="flex flex-col min-h-screen bg-white text-[#111613] font-sans animate-fade-slide-in">
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-10 space-y-6 sm:space-y-8">
        {/* 1. COMPACT HORIZONTAL HERO CARD (~190-220px mobile, ~260-280px desktop) */}
        <section className="relative rounded-xl bg-[#082E17] overflow-hidden">
          <div className="grid grid-cols-12 gap-3 sm:gap-6 items-center px-4 pt-4 pb-5 sm:px-7 sm:py-6">
            {/* Left Copy (60%) */}
            <div className="col-span-7 space-y-2 sm:space-y-3 text-left min-w-0">
              <div className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4D9A1D]" aria-hidden="true" />
                <span className="text-[10px] sm:text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#B8D4C2]">
                  {currentHero.eyebrow}
                </span>
              </div>

              <h1 className="text-lg sm:text-3xl lg:text-[2.15rem] font-bold text-white tracking-[-0.02em] leading-[1.12] text-balance">
                {currentHero.title}
              </h1>

              <p className="text-[11px] sm:text-sm text-[#C8E0D1] leading-snug line-clamp-2">
                {currentHero.subtitle}
              </p>

              <div className="pt-0.5 sm:pt-1">
                <button
                  type="button"
                  onClick={() => navigate(currentHero.href)}
                  {...getPrefetchHandlers(currentHero.href)}
                  className="h-8 sm:h-10 px-3.5 sm:px-5 rounded-full bg-white hover:bg-[#EEF6F1] active:scale-[0.97] text-[#082E17] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
                >
                  <span>{currentHero.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Clean Cropped Photo (40%) */}
            <div className="col-span-5">
              <div className="rounded-xl overflow-hidden aspect-[4/3] max-h-[145px] sm:max-h-[220px] w-full bg-[#062C15]">
                <img
                  src={currentHero.image}
                  alt={currentHero.alt}
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="sync"
                  className="w-full h-full object-cover transition-opacity duration-300"
                />
              </div>
            </div>
          </div>

          {/* Subtle Carousel Dots */}
          <div className="flex items-center justify-center gap-1.5 pb-2.5 sm:pb-3">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? 'w-4 bg-white'
                    : 'w-1.5 bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </section>

        {/* 2. COMPACT SIDE-BY-SIDE STOREFRONT SWITCHER (Always 2 columns) */}
        <section aria-label="Storefront tracks" className="grid grid-cols-2 gap-3">
          {/* Left Tile: Project Kits */}
          <button
            type="button"
            id="storefront-switcher-kits"
            onClick={() => navigate('/kits')}
            {...getPrefetchHandlers('/kits')}
            className="group text-left p-3.5 sm:p-4 rounded-xl bg-white border border-[#EAECEB] hover:border-[#0B5D2A]/40 active:scale-[0.99] transition-all duration-150 cursor-pointer flex flex-col justify-between gap-2.5 min-h-[104px] sm:min-h-[112px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#EEF6F1] text-[#0B5D2A] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              {kits.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#EEF6F1] text-[#0B5D2A] text-[10px] font-mono font-bold tabular-nums">
                  {kits.length} Live
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[13px] sm:text-sm font-bold text-[#111613] group-hover:text-[#0B5D2A] transition-colors leading-tight truncate">
                  Project Kits
                </h2>
                <p className="text-[11px] text-[#647068] leading-tight mt-0.5 truncate">
                  Hardware + Code + Lab
                </p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#647068] group-hover:text-[#0B5D2A] group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
          </button>

          {/* Right Tile: Spare Parts */}
          <button
            type="button"
            id="storefront-switcher-parts"
            onClick={() => navigate('/parts')}
            {...getPrefetchHandlers('/parts')}
            className="group text-left p-3.5 sm:p-4 rounded-xl bg-white border border-[#EAECEB] hover:border-[#0B5D2A]/40 active:scale-[0.99] transition-all duration-150 cursor-pointer flex flex-col justify-between gap-2.5 min-h-[104px] sm:min-h-[112px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#EEF6F1] text-[#0B5D2A] flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              {parts.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#F6F7F6] text-[#111613] text-[10px] font-mono font-bold tabular-nums">
                  {parts.length} Live
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[13px] sm:text-sm font-bold text-[#111613] group-hover:text-[#0B5D2A] transition-colors leading-tight truncate">
                  Spare Parts
                </h2>
                <p className="text-[11px] text-[#647068] leading-tight mt-0.5 truncate">
                  Boards, Sensors &amp; Modules
                </p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#647068] group-hover:text-[#0B5D2A] group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
          </button>
        </section>

        {/* 2B. FIND MY KIT IN 3 TAPS TRIGGER STRIP */}
        <button
          type="button"
          id="find-my-kit-trigger"
          onClick={() => setKitFinderOpen(true)}
          className="w-full px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl bg-[#F6F7F6] hover:bg-[#EEF6F1] border border-[#EAECEB] hover:border-[#0B5D2A]/35 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white border border-[#EAECEB] text-[#0B5D2A] flex items-center justify-center shrink-0">
              <Compass className="w-3.5 h-3.5" />
            </div>
            <p className="text-xs sm:text-[13px] font-semibold text-[#111613] truncate">
              Not sure where to start?{' '}
              <span className="text-[#0B5D2A] font-bold">Find My Kit in 3 Taps</span>
            </p>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-[#0B5D2A] group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        {/* 3A. PROJECT KITS IMMEDIATELY NEXT */}
        {(loading || featuredKits.length > 0) && (
          <section id="featured-kits-section" className="space-y-3.5">
            <SectionHeader
              title="Project Kits"
              actionLabel="View all"
              onAction={() => navigate('/kits')}
            />

            {loading && featuredKits.length === 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="bg-white border border-[#EAECEB] rounded-xl overflow-hidden"
                  >
                    <div className="aspect-[4/3] skeleton-shimmer" />
                    <div className="p-3 space-y-2">
                      <div className="h-3.5 w-4/5 skeleton-shimmer rounded" />
                      <div className="h-2.5 w-3/5 skeleton-shimmer rounded" />
                      <div className="h-8 w-full skeleton-shimmer rounded-lg mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {featuredKits.map((kit) => (
                  <KitCard key={kit.key} kit={kit} navigate={navigate} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* 3B. ELECTRONIC PARTS IMMEDIATELY NEXT */}
        {(loading || popularParts.length > 0) && (
          <section id="popular-parts-section" className="space-y-3.5">
            <SectionHeader
              title="Electronic Parts"
              actionLabel="View all"
              onAction={() => navigate('/parts')}
            />

            {loading && popularParts.length === 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="bg-white border border-[#EAECEB] rounded-xl overflow-hidden"
                  >
                    <div className="aspect-[4/3] skeleton-shimmer" />
                    <div className="p-3 space-y-2">
                      <div className="h-3.5 w-4/5 skeleton-shimmer rounded" />
                      <div className="h-8 w-full skeleton-shimmer rounded-lg mt-2" />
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

        {/* 4. SMART CONDITIONAL CATEGORY STRIP (Hidden when < 3 distinct categories) */}
        {smartQuickFilters.length >= 3 && (
          <section aria-label="Categories" className="space-y-2.5">
            <SectionHeader
              title="Browse by Category"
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
                  className="h-8 px-3 rounded-lg bg-[#F6F7F6] hover:bg-[#EEF6F1] border border-[#EAECEB] hover:border-[#0B5D2A]/35 text-xs font-medium text-[#111613] hover:text-[#0B5D2A] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                >
                  <span>{pill.label}</span>
                  <span className="text-[10px] font-mono text-[#647068]">{pill.count}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 5. SINGLE ULTRA-SLIM HORIZONTAL TRUST STRIP */}
        <section
          aria-label="Store highlights"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 px-4 rounded-xl bg-[#F6F7F6] border border-[#EAECEB]"
        >
          {TRUST_STRIP.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center justify-center sm:justify-start gap-2">
              <Icon className="w-4 h-4 text-[#0B5D2A] shrink-0" strokeWidth={1.9} />
              <span className="text-xs font-semibold text-[#111613] whitespace-nowrap">{label}</span>
            </div>
          ))}
        </section>

        {/* 6. COMPACT BUILDER REVIEWS */}
        <HomeReviewsSection navigate={navigate} />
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#082E17]/60 backdrop-blur-xs animate-fade-slide-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#EAECEB] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#EAECEB] flex items-center justify-between bg-[#F6F7F6]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EEF6F1] text-[#0B5D2A] flex items-center justify-center">
              <Compass className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 id="find-my-kit-title" className="text-sm font-bold text-[#111613] leading-none">
                Find My Kit in 3 Taps
              </h2>
              <p className="text-[11px] text-[#647068] mt-0.5 leading-none">
                {step <= 3 ? `Step ${step} of 3` : 'Your Recommended Kits'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#647068] hover:text-[#111613] hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step 1: Experience Level */}
        {step === 1 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#111613]">Who is this kit for?</h3>
              <p className="text-xs text-[#647068] mt-0.5">Select the builder&apos;s experience level.</p>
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
                  desc: 'WiFi telemetry, cloud dash, robotics motor drivers & automation.',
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
                      ? 'bg-[#EEF6F1] border-[#0B5D2A] text-[#0B5D2A]'
                      : 'bg-white border-[#EAECEB] hover:border-[#0B5D2A]/40 text-[#111613]'
                  }`}
                >
                  <opt.icon className="w-5 h-5 mt-0.5 text-[#0B5D2A] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#647068] mt-0.5 leading-snug">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8A948E] mt-1 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Target Budget */}
        {step === 2 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#111613]">What is your budget?</h3>
              <p className="text-xs text-[#647068] mt-0.5">All kits include pre-tested parts and free code.</p>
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
                  desc: 'Complete Arduino rovers, smart IoT boxes, and obstacle avoiders.',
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
                      ? 'bg-[#EEF6F1] border-[#0B5D2A] text-[#0B5D2A]'
                      : 'bg-white border-[#EAECEB] hover:border-[#0B5D2A]/40 text-[#111613]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#647068] mt-0.5">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8A948E] shrink-0" />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-[#647068] hover:text-[#111613] cursor-pointer"
              >
                ← Back to Level
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Project Goal */}
        {step === 3 && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#111613]">What do you want to build?</h3>
              <p className="text-xs text-[#647068] mt-0.5">Pick the project theme or school topic.</p>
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
                  title: 'Robotics & Motorized Vehicles',
                  desc: '2WD autonomous obstacle-avoiding cars and chassis rovers.',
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
                      ? 'bg-[#EEF6F1] border-[#0B5D2A] text-[#0B5D2A]'
                      : 'bg-white border-[#EAECEB] hover:border-[#0B5D2A]/40 text-[#111613]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="text-[11px] text-[#647068] mt-0.5">{opt.desc}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8A948E] shrink-0" />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold text-[#647068] hover:text-[#111613] cursor-pointer"
              >
                ← Back to Budget
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Live Results View */}
        {step === 4 && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#111613] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0B5D2A]" />
                  Best Match for You
                </h3>
                <p className="text-[11px] text-[#647068] mt-0.5">
                  {level.toUpperCase()} · {budget === 'any' ? 'ALL BUDGETS' : budget.toUpperCase()} · {goal.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D2A] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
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
                      className="p-3.5 rounded-xl border border-[#EAECEB] bg-[#F6F7F6] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {kit.image ? (
                          <img
                            src={kit.image}
                            alt={kit.title}
                            className="w-14 h-14 rounded-lg object-cover bg-white border border-[#EAECEB] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-white border border-[#EAECEB] flex items-center justify-center font-bold text-xs text-[#0B5D2A] shrink-0">
                            KIT
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111613] leading-snug line-clamp-1">
                            {kit.title}
                          </p>
                          <p className="text-[11px] text-[#647068] mt-0.5 line-clamp-1">
                            {kit.shortDescription || kit.category || 'Hardware + Code + Lab'}
                          </p>
                          {safePrice !== undefined && (
                            <p className="text-xs font-mono font-bold text-[#0B5D2A] mt-1 tabular-nums">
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
                          className="flex-1 sm:flex-none h-8 px-3 rounded-lg border border-[#EAECEB] bg-white text-xs font-semibold text-[#111613] hover:border-[#0B5D2A]/40 transition-colors cursor-pointer"
                        >
                          View Kit →
                        </button>
                        {kit.rawProduct && (
                          <button
                            type="button"
                            onClick={() => handleAdd(kit)}
                            className="flex-1 sm:flex-none h-8 px-3 rounded-lg bg-[#0B5D2A] hover:bg-[#07421D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            {isAdded ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Add to Cart</span>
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
              <div className="p-6 text-center space-y-2 bg-[#F6F7F6] rounded-xl border border-[#EAECEB]">
                <p className="text-xs font-semibold text-[#111613]">No exact match found.</p>
                <p className="text-[11px] text-[#647068]">
                  Browse our full list of Project Kits or try another combination.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/kits');
                  }}
                  className="px-4 py-2 bg-[#0B5D2A] text-white text-xs font-bold rounded-lg cursor-pointer"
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
