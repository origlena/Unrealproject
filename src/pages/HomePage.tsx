import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  Cpu,
  Flame,
  Play,
  QrCode,
  Search,
  ShieldCheck,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { ProductCard } from '../components/shop/ProductCard';
import { ProjectCard } from '../components/projects/ProjectCard';
import { SectionHeader } from '../components/home/SectionHeader';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
import {
  DISCOVERY_CHIPS,
  DiscoveryChipId,
  UnifiedKitItem,
  buildUnifiedCatalog,
  filterUnifiedCatalog,
  partitionHomepageSections,
} from '../utils/storefront';

import heroLabImage from '../assets/images/hero_stem_lab_kit_1798299938041.jpg';
import trackSchoolImg from '../assets/images/track_school_atl_1798299938048.jpg';
import trackEsp32Img from '../assets/images/track_esp32_iot_1798299938293.jpg';
import trackRoboticsImg from '../assets/images/track_robotics_1798299938623.jpg';
import trackExhibitionImg from '../assets/images/track_science_fair_1798299938984.jpg';

interface HomePageProps {
  navigate: (path: string) => void;
}

const BUILD_TRACKS = [
  {
    id: 'school-atl',
    title: 'School & ATL Projects',
    subtitle: 'Beginner-friendly Arduino & breadboard kits for classrooms.',
    meta: 'Class 6–12',
    image: trackSchoolImg,
    href: '/projects?q=Arduino',
  },
  {
    id: 'esp32-iot',
    title: 'ESP32 & Smart IoT',
    subtitle: 'Wi-Fi sensors, relays, and live cloud dashboards.',
    meta: 'Wi-Fi · BLE',
    image: trackEsp32Img,
    href: '/projects?q=ESP32',
  },
  {
    id: 'robotics',
    title: 'Autonomous Robotics',
    subtitle: 'Ultrasonic rovers, line followers, and servo chassis.',
    meta: 'Motors · PWM',
    image: trackRoboticsImg,
    href: '/projects?q=Robotics',
  },
  {
    id: 'science-fair',
    title: 'Science Fair / NCSC',
    subtitle: 'Standout exhibition prototypes with full viva docs.',
    meta: 'Ready to Demo',
    image: trackExhibitionImg,
    href: '/projects?q=Exhibition',
  },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChip, setActiveChip] = useState<DiscoveryChipId>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    const loadHomeData = async () => {
      try {
        setLoading(true);
        const [projs, prods] = await Promise.all([
          projectService.getPublishedProjects(),
          productService.getPublishedProducts(),
        ]);
        setProjects(projs || []);
        setProducts(prods || []);
      } catch (err) {
        console.error('Error loading homepage data:', err);
      } finally {
        setLoading(false);
      }
    };

    void loadHomeData();
  }, []);

  const unifiedCatalog = useMemo(
    () => buildUnifiedCatalog(products, projects),
    [products, projects]
  );

  const isFiltering = Boolean(searchQuery.trim() || activeChip !== 'all');

  const filteredItems = useMemo(
    () => filterUnifiedCatalog(unifiedCatalog, searchQuery, activeChip),
    [unifiedCatalog, searchQuery, activeChip]
  );

  const { trending, deals } = useMemo(
    () => partitionHomepageSections(unifiedCatalog, 8),
    [unifiedCatalog]
  );

  const visibleTrending = isFiltering ? filteredItems : trending;

  const renderUnifiedCard = (item: UnifiedKitItem) => {
    if (item.kind === 'product' && item.rawProduct) {
      return (
        <ProductCard
          key={item.key}
          product={item.rawProduct}
          badgeOverride={item.isTrending ? 'TRENDING' : item.isNew ? 'NEW' : null}
          onView={(slug) => navigate(`/products/${slug}`)}
        />
      );
    }
    if (item.rawProject) {
      return (
        <ProjectCard
          key={item.key}
          project={item.rawProject}
          connectedProduct={item.rawProduct || null}
          onView={(slug) => navigate(`/projects/${slug}`)}
          onOrderKit={(slug) => navigate(`/order-kit/${slug}`)}
        />
      );
    }
    return null;
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSection = document.getElementById('trending-kits-section');
    if (targetSection) {
      targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans">
      {/* 1. EDITORIAL DARK-SLATE HARDWARE HERO */}
      <section className="relative hero-blueprint-grid text-white overflow-hidden border-b border-slate-800">
        {/* Soft radial cobalt & warm amber atmospheric glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-[480px] h-[480px] rounded-full bg-[#1D4ED8]/20 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 right-1/4 w-[380px] h-[380px] rounded-full bg-[#EA580C]/16 blur-[110px]"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-5 text-left">
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-blue-200">
                Indian DIY STEM &amp; IoT Labs
              </div>

              <h1 className="text-[2rem] sm:text-[2.75rem] lg:text-[3.25rem] font-extrabold text-white tracking-tight leading-[1.08] text-balance">
                Build Real Electronics. Master Engineering.
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Pre-tested hardware kits with step-by-step wiring guides, working code, and QR-verified certificates.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/projects')}
                  className="h-12 px-6 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_8px_24px_rgba(234,88,12,0.28)] cursor-pointer whitespace-nowrap"
                >
                  <span>Explore Kits</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/learn')}
                  className="h-12 px-5 rounded-xl bg-white/5 hover:bg-white/12 text-white border border-white/25 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Preview Digital Lab</span>
                </button>
              </div>
            </div>

            {/* Right Clean Hardware Visual Frame (No baked-in text/watermarks) */}
            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0B1220] shadow-[0_24px_60px_rgba(2,6,23,0.6)] aspect-[4/3]">
                {!heroImgFailed ? (
                  <img
                    src={heroLabImage}
                    alt="CraftoLearn ESP32 microcontroller, OLED module, ultrasonic sensor, and jumper wires on dark lab bench"
                    onError={() => setHeroImgFailed(true)}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <Cpu className="w-12 h-12" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INSTANT DISCOVERY BAR (Right Below Hero) */}
      <section className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-3.5">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <Search className="w-4 h-4 text-[#64748B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Arduino, ESP32, Radar, Sensors..."
              aria-label="Search Arduino, ESP32, Radar, Sensors"
              className="w-full h-12 pl-11 pr-24 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#1D4ED8] focus:bg-white focus:outline-hidden text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] inline-flex items-center gap-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </form>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {DISCOVERY_CHIPS.map((chip) => {
              const isActive = activeChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveChip(chip.id)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                      : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. TRENDING DIY KITS (Mobile ~1.3 peek snap carousel / Desktop 4-col grid) */}
      <section
        id="trending-kits-section"
        className="py-10 md:py-14 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-6">
          <SectionHeader
            icon={Flame}
            eyebrow={isFiltering ? 'Filtered Results' : 'Trending Kits'}
            title={isFiltering ? 'Matching Hardware Kits' : 'Trending DIY Kits'}
            subtitle={
              isFiltering
                ? `Showing ${visibleTrending.length} ${visibleTrending.length === 1 ? 'kit' : 'kits'} matching your current filter.`
                : 'Ready-to-build electronics kits shipped with verified parts, wiring diagrams, and firmware.'
            }
            actionLabel={isFiltering ? 'Reset Filters' : 'View All'}
            onAction={
              isFiltering
                ? () => {
                    setSearchQuery('');
                    setActiveChip('all');
                  }
                : () => navigate('/shop')
            }
          />

          {loading ? (
            <div className="flex overflow-x-auto gap-4 -mx-4 px-4 pb-2 lg:mx-0 lg:px-0 lg:grid lg:grid-cols-4 lg:gap-5 no-scrollbar">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-[74vw] sm:w-[300px] lg:w-auto shrink-0 bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-[#F1F5F9]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-20 bg-[#F1F5F9] rounded" />
                    <div className="h-4 w-4/5 bg-[#F1F5F9] rounded" />
                    <div className="h-5 w-24 bg-[#F1F5F9] rounded mt-2" />
                    <div className="h-10 w-full bg-[#F1F5F9] rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleTrending.length > 0 ? (
            <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 lg:mx-0 lg:px-0 lg:pb-0 lg:overflow-visible lg:grid lg:grid-cols-4 lg:gap-5 no-scrollbar">
              {visibleTrending.map((item) => (
                <div
                  key={item.key}
                  className="w-[74vw] sm:w-[290px] lg:w-auto shrink-0 snap-start"
                >
                  {renderUnifiedCard(item)}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center bg-white border border-[#E2E8F0] rounded-2xl space-y-3">
              <p className="text-sm font-bold text-[#0F172A]">
                No kits matched your search
              </p>
              <p className="text-xs text-[#64748B]">
                Try clearing your filter or explore our complete catalog.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveChip('all');
                  }}
                  className="h-9 px-4 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="h-9 px-4 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold cursor-pointer"
                >
                  Browse Full Shop
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. BUILD BY TRACK (2×2 Bento Grid — rich even with 3–5 kits) */}
      <section className="py-10 md:py-14 px-4 sm:px-6 lg:px-8 bg-white border-y border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto space-y-6">
          <SectionHeader
            icon={Compass}
            eyebrow="Build by Track"
            title="Pick Your Engineering Track"
            subtitle="Explore curated kits organized by platform, classroom goal, and competition level."
            actionLabel="View All"
            onAction={() => navigate('/projects')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {BUILD_TRACKS.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => navigate(track.href)}
                className="group text-left bg-[#F8FAFC] hover:bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#CBD5E1] hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)] transition-all duration-200 overflow-hidden cursor-pointer flex flex-col sm:flex-row items-stretch"
              >
                <div className="sm:w-2/5 aspect-[4/3] sm:aspect-auto bg-[#F1F5F9] overflow-hidden shrink-0 border-b sm:border-b-0 sm:border-r border-[#E2E8F0]">
                  <img
                    src={track.image}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    loading="lazy"
                  />
                </div>
                <div className="flex-1 p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-mono font-semibold text-[#1D4ED8]">
                      {track.meta}
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] tracking-tight group-hover:text-[#1D4ED8] transition-colors">
                      {track.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                      {track.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                    <span>Explore Track</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. LAB-VERIFIED DEALS CONTAINER (Soft tinted #EFF6FF / #FFF7ED) */}
      <section className="py-10 md:py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="rounded-3xl border border-[#E2E8F0] bg-gradient-to-br from-[#EFF6FF] via-white to-[#FFF7ED] p-5 sm:p-8 lg:p-10 space-y-6">
            <SectionHeader
              icon={Tag}
              eyebrow="Lab-Verified Deals"
              title="Value Bundles & Direct Savings"
              subtitle="Direct-from-lab pricing with extra savings automatically applied when you pay via UPI."
              actionLabel="View All"
              onAction={() => navigate('/shop')}
            />

            {/* Emerald UPI Callout */}
            <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] text-xs font-semibold">
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>0% Gateway Fee · Extra Instant UPI Discount at Checkout</span>
            </div>

            {deals.length > 0 ? (
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 ${
                  deals.length >= 4
                    ? 'lg:grid-cols-4'
                    : deals.length === 3
                    ? 'lg:grid-cols-3'
                    : 'lg:grid-cols-2'
                } gap-4 sm:gap-5`}
              >
                {deals.map((item) => renderUnifiedCard(item))}
              </div>
            ) : (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Direct-from-Lab Pricing on Every Kit
                  </h3>
                  <p className="text-xs sm:text-sm text-[#64748B]">
                    Zero middleman markups, free shipping over ₹999, and instant minus-paise UPI savings on every order.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="h-10 px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Shop All Kits</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. INSIDE EVERY CRAFTOLEARN KIT (3-Card Trust Strip) */}
      <section className="py-10 md:py-14 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto space-y-6">
          <SectionHeader
            icon={ShieldCheck}
            eyebrow="Why CraftoLearn"
            title="Inside Every CraftoLearn Kit"
            subtitle="Everything a student or maker needs to go from unboxing to a working, certified prototype."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[
              {
                icon: ShieldCheck,
                title: 'Lab-Tested Hardware',
                desc: 'Every microcontroller, sensor, and jumper pack is bench-checked before dispatch so circuits power up right out of the box.',
                accent: 'bg-[#EFF6FF] text-[#1D4ED8]',
              },
              {
                icon: BookOpen,
                title: 'Step-by-Step Code & Wiring',
                desc: 'Clear pinout maps, annotated Arduino/ESP32 sketches, and troubleshooting notes inside your unlocked Digital Lab.',
                accent: 'bg-[#FFF7ED] text-[#EA580C]',
              },
              {
                icon: QrCode,
                title: 'QR-Verified Certificate',
                desc: 'Complete your project build to earn a shareable certificate with instant public QR verification for schools and resumes.',
                accent: 'bg-[#ECFDF5] text-[#059669]',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.accent}`}>
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#0F172A]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. VERIFIED BUILDER REVIEWS */}
      <section className="px-4 sm:px-6 lg:px-8 bg-[#F8FAFC] border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto">
          <HomeReviewsSection navigate={navigate} />
        </div>
      </section>
    </div>
  );
};
