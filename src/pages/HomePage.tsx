import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Headphones,
  ShieldCheck,
  Sparkles,
  Truck,
  BadgeCheck,
  QrCode,
  BookOpen,
} from 'lucide-react';
import { Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { ProductCard } from '../components/shop/ProductCard';
import { ProjectCard } from '../components/projects/ProjectCard';
import { SectionHeader } from '../components/home/SectionHeader';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
import {
  UnifiedKitItem,
  buildUnifiedCatalog,
  partitionHomepageSections,
} from '../utils/storefront';

import heroForestKit from '../assets/images/hero_pcb_forest_kit_1798305333142.jpg';
import heroRoboticsKit from '../assets/images/hero_pcb_robotics_kit_1798305332052.jpg';
import catDevBoards from '../assets/images/cat_dev_boards_1798305331703.jpg';
import catSensors from '../assets/images/cat_sensors_1798305334553.jpg';
import catComponents from '../assets/images/cat_components_1798305334408.jpg';
import catToolsKits from '../assets/images/cat_tools_kits_1798305335308.jpg';

interface HomePageProps {
  navigate: (path: string) => void;
}

const HERO_SLIDES = [
  {
    id: 'diy-kits',
    pill: 'New Arrival',
    title: 'DIY Electronics Project Kits',
    subtitle: 'Build • Learn • Experiment',
    ctaLabel: 'Shop Now',
    href: '/shop',
    image: heroForestKit,
    alt: 'CraftoLearn green PCB and ESP32 DIY electronics project kit on dark emerald studio surface',
  },
  {
    id: 'robotics-iot',
    pill: 'Lab Tested',
    title: 'Robotics & Smart IoT Kits',
    subtitle: 'Sensors • Code • Wiring Lab',
    ctaLabel: 'Explore Projects',
    href: '/projects',
    image: heroRoboticsKit,
    alt: 'CraftoLearn robotics and smart IoT hardware kit on dark emerald studio backdrop',
  },
];

const SHOP_CATEGORIES = [
  { id: 'dev-boards', label: 'Dev Boards', image: catDevBoards, href: '/shop?q=Arduino' },
  { id: 'sensors', label: 'Sensors', image: catSensors, href: '/shop?q=Sensor' },
  { id: 'components', label: 'Components', image: catComponents, href: '/shop?q=LED' },
  { id: 'modules', label: 'Modules', image: null, href: '/shop?q=Module' },
  { id: 'tools-kits', label: 'Tools & Kits', image: catToolsKits, href: '/projects' },
];

const TRUST_ITEMS = [
  { icon: Truck, label: 'Fast Delivery', sub: 'West Bengal delivery' },
  { icon: ShieldCheck, label: 'Secure Payments', sub: 'Instant UPI' },
  { icon: BadgeCheck, label: 'Quality Assured', sub: 'Lab tested' },
  { icon: Headphones, label: 'Student Support', sub: 'WhatsApp help' },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const [projects, setProjects] = useState<Project[]>(
    () => projectService.getCachedPublishedProjects() || []
  );
  const [products, setProducts] = useState<Product[]>(
    () => productService.getCachedPublishedProducts() || []
  );
  const [loading, setLoading] = useState(
    () =>
      !productService.getCachedPublishedProducts() ||
      !projectService.getCachedPublishedProjects()
  );
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    let active = true;
    const loadHomeData = async () => {
      try {
        if (!productService.getCachedPublishedProducts() || !projectService.getCachedPublishedProjects()) {
          setLoading(true);
        }
        const [projs, prods] = await Promise.all([
          projectService.getPublishedProjects(),
          productService.getPublishedProducts(),
        ]);
        if (!active) return;
        setProjects(projs || []);
        setProducts(prods || []);
      } catch (err) {
        console.error('Error loading homepage data:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const unifiedCatalog = useMemo(
    () => buildUnifiedCatalog(products, projects),
    [products, projects]
  );

  const { trending, deals } = useMemo(
    () => partitionHomepageSections(unifiedCatalog, 8),
    [unifiedCatalog]
  );

  const currentHero = HERO_SLIDES[activeSlide] || HERO_SLIDES[0];

  const renderUnifiedCard = (item: UnifiedKitItem) => {
    if (item.kind === 'product' && item.rawProduct) {
      return (
        <ProductCard
          key={item.key}
          product={item.rawProduct}
          badgeOverride={item.isTrending ? 'TRENDING' : item.isNew ? 'NEW' : null}
          onView={(slug) => navigate(`/product/${slug}`)}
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

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F7F6] text-[#111814] font-sans">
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
                  className="h-10 sm:h-11 px-5 sm:px-6 rounded-full bg-white hover:bg-[#E8F5EC] active:scale-[0.97] text-[#062C15] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <span>{currentHero.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/learn')}
                  className="h-10 sm:h-11 px-4 sm:px-5 rounded-full bg-white/10 hover:bg-white/18 active:scale-[0.97] text-white border border-white/20 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
                >
                  <span>Digital Lab</span>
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

        {/* 2. 4-COLUMN TRUST STRIP (Single White Card with Hairline Vertical Dividers) */}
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

        {/* 3. SHOP BY CATEGORY */}
        <section className="space-y-3.5">
          <SectionHeader
            title="Shop by Category"
            actionLabel="View All"
            onAction={() => navigate('/shop')}
          />

          <div className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-5">
            {SHOP_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(cat.href)}
                className="group w-[96px] sm:w-auto shrink-0 flex flex-col items-center gap-2 text-center active:scale-[0.97] transition-transform duration-150 cursor-pointer"
              >
                <div className="w-full aspect-[4/3] rounded-2xl bg-[#EDF1EE] border border-[#E2E8E4] group-hover:border-[#0B5D2A]/45 overflow-hidden flex items-center justify-center transition-colors">
                  {cat.image ? (
                    <img
                      src={cat.image}
                      alt={cat.label}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#0B5D2A] shadow-2xs group-hover:scale-105 transition-transform duration-300">
                      <Cpu className="w-6 h-6" strokeWidth={1.8} />
                    </div>
                  )}
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#111814] group-hover:text-[#0B5D2A] transition-colors leading-tight">
                  {cat.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. FEATURED KITS (Left 4px #0B5D2A accent bar + 2-col mobile / 4-col desktop) */}
        <section id="featured-kits-section" className="space-y-4">
          <SectionHeader
            accentBar
            title="Featured Kits"
            actionLabel="View All"
            onAction={() => navigate('/shop')}
          />

          {loading ? (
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
                    <div className="h-4 w-16 skeleton-shimmer rounded mt-2" />
                    <div className="h-9 w-full skeleton-shimmer rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : trending.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {trending.map((item) => renderUnifiedCard(item))}
            </div>
          ) : (
            <div className="p-8 text-center bg-white border border-[#E2E8E4] rounded-2xl space-y-2">
              <p className="text-sm font-bold text-[#111814]">Catalog is updating</p>
              <p className="text-xs text-[#5A655E]">
                Check back shortly for newly bench-tested STEM kits and hardware spares.
              </p>
            </div>
          )}
        </section>

        {/* 5. VALUE DEALS (When discounted bundles exist) */}
        {deals.length > 0 && (
          <section className="rounded-2xl border border-[#DCE8E0] bg-gradient-to-br from-[#E8F5EC] via-white to-[#F5F7F6] p-4 sm:p-6 space-y-4">
            <SectionHeader
              accentBar
              title="Value Savings"
              subtitle="Instant minus-paise UPI discount applied automatically at checkout."
              actionLabel="Shop All"
              onAction={() => navigate('/shop')}
            />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {deals.map((item) => renderUnifiedCard(item))}
            </div>
          </section>
        )}

        {/* 6. DIGITAL LAB & CERTIFICATE BANNER */}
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

        {/* 7. VERIFIED BUILDER REVIEWS */}
        <HomeReviewsSection navigate={navigate} />
      </div>
    </div>
  );
};
