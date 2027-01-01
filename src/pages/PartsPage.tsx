import React, { useMemo, useState, useEffect } from 'react';
import { ChevronDown, Cpu, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { PartCard } from '../components/shop/PartCard';
import { EmptyState } from '../components/common/EmptyState';
import { ShimmerCardSkeleton } from '../components/ui/TactileUI';
import { getInitialQueryParam } from '../utils/storefront';
import { getPrefetchHandlers } from '../utils/prefetch';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';
import { matchesFuzzyQuery } from '../utils/search';
import { applyCollectionStructuredData, applySeoSettings } from '../utils/seoManager';
import {
  getSeoCategoryBySlug,
  KIT_SEO_CATEGORIES,
  matchesSeoCategory,
  PART_SEO_CATEGORIES,
} from '../config/seoCategories';
import {
  getRelevantComparisonGuidesForCategory,
  SEO_COMPARISON_GUIDES,
} from '../config/seoComparisonGuides';

interface PartsPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
  categorySlug?: string;
}

export const PartsPage: React.FC<PartsPageProps> = ({ navigate, currentSearch, categorySlug }) => {
  const seoCategory = useMemo(
    () => (categorySlug ? getSeoCategoryBySlug('part', categorySlug) : undefined),
    [categorySlug]
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { kits, parts, partCategories, loading, refreshing, refresh } = useCatalog();
  const activeSearch =
    currentSearch !== undefined
      ? currentSearch
      : typeof window !== 'undefined'
      ? window.location.search
      : '';

  const [searchQuery, setSearchQuery] = useState(() => getInitialQueryParam(activeSearch, 'q'));
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => getInitialQueryParam(activeSearch, 'category') || 'all'
  );
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price-low' | 'price-high'>('newest');

  const urlQueryParam = getInitialQueryParam(activeSearch, 'q');
  const urlCategoryParam = getInitialQueryParam(activeSearch, 'category');

  useEffect(() => {
    setSearchQuery(urlQueryParam);
  }, [urlQueryParam]);

  useEffect(() => {
    setSelectedCategory(urlCategoryParam || 'all');
  }, [urlCategoryParam]);

  const filteredParts = useMemo(() => {
    const q = safeString(searchQuery).trim().toLowerCase();
    const selCatLower = safeString(selectedCategory, 'all').toLowerCase();
    const selCatPrefixLower = selCatLower.startsWith('name:') ? selCatLower.slice(5) : '';

    const list = (Array.isArray(parts) ? parts : []).filter((part) => {
      if (!part || typeof part !== 'object') return false;
      const catNameLower = safeString(part.categoryName).toLowerCase();
      const catId = safeString(part.categoryId);

      const matchesQuery =
        !q ||
        matchesFuzzyQuery(
          [
            part.name,
            part.shortDescription,
            part.categoryName,
            part.sku,
            ...(Array.isArray(part.tags) ? part.tags : []),
            ...(Array.isArray(part.specs) ? part.specs : []),
          ],
          q
        );

      const matchesCategory =
        selectedCategory === 'all' ||
        catId === selectedCategory ||
        (Boolean(selCatPrefixLower) && catNameLower === selCatPrefixLower) ||
        catNameLower === selCatLower;

      const matchesSeo =
        !seoCategory ||
        matchesSeoCategory(
          [
            part.name,
            part.shortDescription,
            part.description,
            part.categoryName,
            part.sku,
            ...(Array.isArray(part.tags) ? part.tags : []),
            ...(Array.isArray(part.specs) ? part.specs : []),
          ]
            .filter(Boolean)
            .join(' '),
          seoCategory
        );

      const matchesStock = !inStockOnly || safeNumber(part.stock, 0) > 0;

      return matchesQuery && matchesCategory && matchesSeo && matchesStock;
    });

    if (sortBy === 'newest') {
      return [...list].sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
    }
    if (sortBy === 'price-low') {
      return [...list].sort((a, b) => {
        const diff = safeNumber(a.price, 0) - safeNumber(b.price, 0);
        return diff !== 0 ? diff : safeString(a.name).localeCompare(safeString(b.name));
      });
    }
    return [...list].sort((a, b) => {
      const diff = safeNumber(b.price, 0) - safeNumber(a.price, 0);
      return diff !== 0 ? diff : safeString(a.name).localeCompare(safeString(b.name));
    });
  }, [parts, searchQuery, selectedCategory, inStockOnly, sortBy, seoCategory]);

  const activePartSeoCategories = useMemo(() => {
    const safeParts = Array.isArray(parts) ? parts : [];
    return PART_SEO_CATEGORIES.filter((cat) =>
      safeParts.some((part) => {
        if (!part || typeof part !== 'object') return false;
        const blob = [
          part.name,
          part.shortDescription,
          part.description,
          part.categoryName,
          part.sku,
          ...(Array.isArray(part.tags) ? part.tags : []),
          ...(Array.isArray(part.specs) ? part.specs : []),
        ]
          .filter(Boolean)
          .join(' ');
        return matchesSeoCategory(blob, cat);
      })
    );
  }, [parts]);

  const activeKitCrossLinks = useMemo(() => {
    const safeKits = Array.isArray(kits) ? kits : [];
    return KIT_SEO_CATEGORIES.filter((cat) =>
      safeKits.some((kit) => {
        if (!kit || typeof kit !== 'object') return false;
        const blob = [
          kit.title,
          kit.shortDescription,
          kit.description,
          kit.category,
          kit.difficulty,
          ...(Array.isArray(kit.tags) ? kit.tags : []),
        ]
          .filter(Boolean)
          .join(' ');
        return matchesSeoCategory(blob, cat);
      })
    );
  }, [kits]);

  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'all' || inStockOnly);

  useEffect(() => {
    if (seoCategory) {
      const isEmpty = !loading && filteredParts.length === 0;
      applySeoSettings(
        undefined,
        seoCategory.title,
        seoCategory.metaDescription,
        undefined,
        isEmpty
          ? { canonicalPath: seoCategory.path, robotsDirective: 'noindex, follow' }
          : { canonicalPath: seoCategory.path, noindex: false }
      );
      applyCollectionStructuredData({
        path: seoCategory.path,
        collectionName: seoCategory.h1,
        description: seoCategory.metaDescription,
        parentBreadcrumb: { name: 'Spare Parts & Electronic Components', path: '/parts' },
        faqs: seoCategory.faqs,
        items: filteredParts.slice(0, 20).map((part) => ({
          name: part.name,
          urlPath: `/product/${part.slug || part.id}`,
          image: part.thumbnail || part.images?.[0],
          price: safeNumber(part.price, 0) || undefined,
        })),
      });
      return;
    }
    if (!Array.isArray(filteredParts) || filteredParts.length === 0) return;
    applyCollectionStructuredData({
      path: '/parts',
      collectionName: 'Spare Parts & Electronic Components',
      description:
        'Individual bench-tested Arduino & ESP32 boards and electronic spare parts across India.',
      items: filteredParts.slice(0, 20).map((part) => ({
        name: part.name,
        urlPath: `/product/${part.slug || part.id}`,
        image: part.thumbnail || part.images?.[0],
        price: safeNumber(part.price, 0) || undefined,
      })),
    });
  }, [loading, filteredParts, seoCategory]);

  return (
    <div className="bg-[#F7F8FA] min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-[-0.025em]">
                {seoCategory ? seoCategory.h1 : 'Spare Parts & Components'}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#475569] pl-4 max-w-2xl">
              {seoCategory
                ? seoCategory.metaDescription
                : 'Microcontrollers, sensors, motor drivers & wires — 1-tap add with live stock.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/kits')}
              {...getPrefetchHandlers('/kits')}
              className="btn-tactile-midnight h-8 px-3 rounded-xl text-xs font-bold cursor-pointer"
            >
              Browse Kits
            </button>
            <span
              aria-live="polite"
              className="text-xs font-mono font-bold text-[#475569] tabular-nums"
            >
              {filteredParts.length} {filteredParts.length === 1 ? 'part' : 'parts'}
            </span>
          </div>
        </div>

        {/* SEO Sub-Category Links */}
        <nav aria-label="Component categories" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <a
            href="/parts"
            onClick={(e) => {
              e.preventDefault();
              navigate('/parts');
            }}
            className={`h-8 px-3 rounded-xl text-xs font-bold whitespace-nowrap border inline-flex items-center transition-colors shrink-0 ${
              !seoCategory
                ? 'bg-[#0F172A] text-[#C4F82A] border-[#0F172A]'
                : 'bg-white text-[#0F172A] border-[#E5E7EB] hover:border-[#2563EB]/40'
            }`}
          >
            All Parts
          </a>
          {activePartSeoCategories.map((cat) => {
            const active = seoCategory?.slug === cat.slug;
            return (
              <a
                key={cat.slug}
                href={cat.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(cat.path);
                }}
                className={`h-8 px-3 rounded-xl text-xs font-bold whitespace-nowrap border inline-flex items-center transition-colors shrink-0 ${
                  active
                    ? 'bg-[#0F172A] text-[#C4F82A] border-[#0F172A]'
                    : 'bg-white text-[#0F172A] border-[#E5E7EB] hover:border-[#2563EB]/40'
                }`}
              >
                {cat.label}
              </a>
            );
          })}
          <a
            href="/guides"
            onClick={(e) => {
              e.preventDefault();
              navigate('/guides');
            }}
            className="h-8 px-3 rounded-xl text-xs font-bold whitespace-nowrap border bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE] hover:bg-[#DBEAFE] inline-flex items-center shrink-0"
          >
            Build Guides
          </a>
        </nav>

        {/* Search + In Stock + Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Arduino, ESP32, Uno, Mega..."
              aria-label="Search spare parts and components"
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl text-sm text-[#0F172A] placeholder:text-[#475569] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setInStockOnly((v) => !v)}
              aria-pressed={inStockOnly}
              className={`h-10 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                inStockOnly
                  ? 'bg-[#ECFDF5] border-[#10B981]/50 text-[#065F46]'
                  : 'bg-white border-[#E5E7EB] text-[#334155] hover:text-[#0F172A]'
              }`}
            >
              In Stock Only
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'price-low' | 'price-high')}
              aria-label="Sort components"
              className="h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl text-xs font-bold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price Low to High</option>
              <option value="price-high">Price High to Low</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setInStockOnly(false);
                }}
                aria-label="Reset all filters"
                className="h-10 px-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-bold text-[#2563EB] whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 active:scale-[0.97] rounded-xl text-[#475569] hover:text-[#2563EB] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh Parts"
              aria-label="Refresh Parts"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Dynamic category pills */}
        {partCategories.length >= 2 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="group" aria-label="Filter parts by category">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              aria-pressed={selectedCategory === 'all'}
              className={`h-8 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#2563EB] text-white border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF]'
                  : 'bg-white text-[#334155] border-[#E5E7EB] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
              }`}
            >
              All Parts ({parts.length})
            </button>

            {partCategories.map((cat) => {
              const isActive =
                selectedCategory === cat.id ||
                safeString(selectedCategory).toLowerCase() === safeString(cat.name).toLowerCase();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  aria-pressed={isActive}
                  className={`h-8 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#2563EB] text-white border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF]'
                      : 'bg-white text-[#334155] border-[#E5E7EB] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              );
            })}
          </div>
        )}

        {/* Dense 2-col mobile / 4-col desktop grid */}
        {loading && parts.length === 0 ? (
          <ShimmerCardSkeleton count={8} className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4" />
        ) : filteredParts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 content-auto">
            {filteredParts.map((part) => (
              <PartCard
                key={part.id}
                product={part}
                onView={(slug) => navigate(`/product/${slug}`)}
              />
            ))}
          </div>
        ) : (
          <div className="max-w-lg mx-auto py-8">
            <EmptyState
              icon={Cpu}
              title={
                parts.length === 0
                  ? 'Spare Parts inventory updating'
                  : seoCategory && !hasFilters
                    ? `No ${seoCategory.label} stocked right now`
                    : 'No matching parts found'
              }
              description={
                parts.length === 0
                  ? 'Standalone electronic components are being stocked for our new store. Explore complete Project Kits in the meantime.'
                  : seoCategory && !hasFilters
                    ? 'No spare parts are currently listed in this category yet. Browse all in-stock parts or complete Project Kits.'
                    : 'Nothing matched your current search or filters. Clear them to view all available spare parts.'
              }
              actionText={
                hasFilters
                  ? 'Reset Filters'
                  : seoCategory
                    ? 'Browse All Parts'
                    : 'Explore Project Kits'
              }
              onAction={() => {
                if (hasFilters) {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setInStockOnly(false);
                } else if (seoCategory) {
                  navigate('/parts');
                } else {
                  navigate('/kits');
                }
              }}
            />
          </div>
        )}

        {/* Bottom SEO Editorial Guide + FAQ Accordion */}
        {seoCategory && (
          <section className="mt-8 bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 space-y-6 shadow-studio">
            <div className="space-y-3 max-w-3xl">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                {seoCategory.bottomGuideTitle}
              </h2>
              {seoCategory.bottomGuideParagraphs.map((para, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                  {para}
                </p>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Frequently Asked Questions — {seoCategory.label}
              </h3>
              <div className="divide-y divide-[#E5E7EB]">
                {seoCategory.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  const panelId = `parts-cat-faq-${seoCategory.slug}-${idx}`;
                  return (
                    <div key={idx} className="py-3">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        className="w-full flex items-center justify-between gap-3 text-left text-sm font-bold text-[#0F172A] cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p id={panelId} role="region" className="mt-2 text-xs sm:text-sm text-[#334155] leading-relaxed">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
        {/* Cross-Link Strip: Starter Checklist & Matching Kits */}
        <section className="mt-8 bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-studio">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                Guides &amp; Complete Kits for These Parts
              </h2>
              <p className="text-xs sm:text-sm text-[#334155]">
                Check the beginner components list or switch to ready-to-build kits with 5-Step Learn.
              </p>
            </div>
            <a
              href="/kits"
              onClick={(e) => {
                e.preventDefault();
                navigate('/kits');
              }}
              className="text-xs font-bold text-[#2563EB] hover:underline shrink-0"
            >
              Browse Complete Project Kits →
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(seoCategory
              ? getRelevantComparisonGuidesForCategory(seoCategory.path)
              : SEO_COMPARISON_GUIDES.filter((g) =>
                  g.relatedCategoryPaths.some((p) => p.startsWith('/parts'))
                )
            )
              .slice(0, 3)
              .map((guide) => (
                <a
                  key={guide.slug}
                  href={guide.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(guide.path);
                  }}
                  className="p-4 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#BFDBFE] space-y-1.5 transition-colors"
                >
                  <div className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
                    {guide.readTime}
                  </div>
                  <div className="text-sm font-bold text-[#0F172A] leading-snug">{guide.h1}</div>
                  <div className="text-xs text-[#475569] line-clamp-2">{guide.metaDescription}</div>
                </a>
              ))}
          </div>
          {activeKitCrossLinks.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E7EB]">
              {activeKitCrossLinks.map((item) => (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.path);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-xs font-semibold text-[#2563EB] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
