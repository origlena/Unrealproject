import React, { useMemo, useState, useEffect, useRef } from 'react';
import { ChevronDown, Cpu, GitCompareArrows, Heart, RefreshCw, Search, X } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useWishlist } from '../context/WishlistContext';
import { PartCard } from '../components/shop/PartCard';
import { RecentlyViewedStrip } from '../components/shop/RecentlyViewedStrip';
import { PartCompareModal } from '../components/shop/PartCompareModal';
import { EmptyState } from '../components/common/EmptyState';
import { ShimmerCardSkeleton } from '../components/ui/TactileUI';
import { getInitialQueryParam } from '../utils/storefront';
import { getPrefetchHandlers } from '../utils/prefetch';
import { formatDisplayPrice, safeNumber, safeString } from '../utils/catalog';
import { applyCollectionStructuredData, applySeoSettings } from '../utils/seoManager';
import {
  clearCompareParts,
  removeComparePart,
  usePartCompare,
} from '../utils/partCompareStore';
import {
  filterAndSortParts,
  getPartSearchSuggestions,
  MAX_COMPARE_PARTS,
  PartsSortKey,
  PRICE_FILTER_OPTIONS,
  PriceRangeKey,
} from '../utils/shoppingUx';
import {
  getSeoCategoryBySlug,
  KIT_SEO_CATEGORIES,
  PART_SEO_CATEGORIES,
} from '../config/seoCategories';
import { matchesPrimarySeoCategory } from '../config/productDepth';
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
  const { productIds: savedProductIds } = useWishlist();
  const { ids: compareIds, limitNotice } = usePartCompare();
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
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
  const [savedOnly, setSavedOnly] = useState(false);
  const [priceRange, setPriceRange] = useState<PriceRangeKey>('all');
  const [sortBy, setSortBy] = useState<PartsSortKey>('newest');

  const urlQueryParam = getInitialQueryParam(activeSearch, 'q');
  const urlCategoryParam = getInitialQueryParam(activeSearch, 'category');

  useEffect(() => {
    setSearchQuery(urlQueryParam);
  }, [urlQueryParam]);

  useEffect(() => {
    setSelectedCategory(urlCategoryParam || 'all');
  }, [urlCategoryParam]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const savedIdSet = useMemo(() => new Set(savedProductIds), [savedProductIds]);

  const savedPartsCount = useMemo(() => {
    if (!Array.isArray(parts) || savedIdSet.size === 0) return 0;
    return parts.filter((part) => part && savedIdSet.has(part.id)).length;
  }, [parts, savedIdSet]);

  const compareProducts = useMemo(() => {
    if (!Array.isArray(parts) || compareIds.length === 0) return [];
    const byId = new Map(parts.filter(Boolean).map((p) => [p.id, p]));
    return compareIds.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [parts, compareIds]);

  const searchSuggestions = useMemo(
    () => getPartSearchSuggestions(parts, searchQuery, 6),
    [parts, searchQuery]
  );

  const filteredParts = useMemo(
    () =>
      filterAndSortParts(parts, {
        searchQuery,
        selectedCategory,
        inStockOnly,
        savedOnly,
        savedIds: savedIdSet,
        priceRange,
        sortBy,
        extraPredicate: seoCategory
          ? (part) => matchesPrimarySeoCategory(part, seoCategory, 'part')
          : undefined,
      }),
    [parts, searchQuery, selectedCategory, inStockOnly, savedOnly, savedIdSet, priceRange, sortBy, seoCategory]
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setInStockOnly(false);
    setSavedOnly(false);
    setPriceRange('all');
    setSortBy('newest');
  };

  const activePartSeoCategories = useMemo(() => {
    const safeParts = Array.isArray(parts) ? parts : [];
    return PART_SEO_CATEGORIES.filter((cat) =>
      safeParts.some((part) => {
        if (!part || typeof part !== 'object') return false;
        return matchesPrimarySeoCategory(part, cat, 'part');
      })
    );
  }, [parts]);

  const activeKitCrossLinks = useMemo(() => {
    const safeKits = Array.isArray(kits) ? kits : [];
    return KIT_SEO_CATEGORIES.filter((cat) =>
      safeKits.some((kit) => {
        if (!kit || typeof kit !== 'object') return false;
        return matchesPrimarySeoCategory(
          {
            slug: kit.slug,
            id: kit.id,
            title: kit.title,
            category: kit.category,
            productType: 'kit',
          },
          cat,
          'kit'
        );
      })
    );
  }, [kits]);

  const hasFilters = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'all' ||
      inStockOnly ||
      savedOnly ||
      priceRange !== 'all'
  );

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
    <div
      className={`bg-[#F7F8FA] min-h-screen animate-fade-slide-in ${
        compareProducts.length > 0 ? 'pb-28 md:pb-24' : ''
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 space-y-5">
        <nav aria-label="Breadcrumb" className="text-xs text-[#475569] flex flex-wrap items-center gap-1.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="hover:text-[#2563EB] transition-colors"
          >
            Home
          </a>
          <span aria-hidden="true">/</span>
          {seoCategory ? (
            <>
              <a
                href="/parts"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/parts');
                }}
                className="hover:text-[#2563EB] transition-colors"
              >
                Spare Parts
              </a>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F172A]">{seoCategory.label}</span>
            </>
          ) : (
            <span className="font-semibold text-[#0F172A]">Spare Parts</span>
          )}
        </nav>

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

        {/* Search with suggestions + Price + Stock + Saved + Sort */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div ref={searchContainerRef} className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2}
                aria-hidden="true"
              />
              <input
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchFocused && searchSuggestions.length > 0}
                aria-controls="parts-search-suggestions"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchFocused(false);
                  }
                }}
                placeholder="Search Arduino, ESP32, Ultrasonic, Servo..."
                aria-label="Search spare parts and components"
                className="w-full h-11 sm:h-10 pl-10 pr-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl text-sm text-[#0F172A] placeholder:text-[#475569] outline-hidden transition-colors"
              />

              {searchFocused && searchSuggestions.length > 0 && (
                <div
                  id="parts-search-suggestions"
                  role="listbox"
                  aria-label={searchQuery.trim() ? 'Matching parts' : 'Popular searches'}
                  className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#E5E7EB] rounded-xl shadow-xl overflow-hidden"
                >
                  <div className="px-3 py-1.5 bg-[#F8FAFC] border-b border-[#E5E7EB] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    {searchQuery.trim() ? 'Matching parts' : 'Popular searches'}
                  </div>
                  <div className={searchQuery.trim() ? 'divide-y divide-[#F1F5F9]' : 'p-2 flex flex-wrap gap-1.5'}>
                    {searchSuggestions.map((suggestion) =>
                      suggestion.kind === 'popular' ? (
                        <button
                          key={suggestion.label}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSearchQuery(suggestion.query);
                            setSearchFocused(false);
                          }}
                          className="min-h-[40px] sm:min-h-[32px] px-3 rounded-lg bg-[#F1F5F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-xs font-bold text-[#0F172A] cursor-pointer transition-colors"
                        >
                          {suggestion.label}
                        </button>
                      ) : (
                        <button
                          key={suggestion.slug || suggestion.label}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSearchFocused(false);
                            if (suggestion.slug) {
                              navigate(`/product/${suggestion.slug}`);
                            } else {
                              setSearchQuery(suggestion.query);
                            }
                          }}
                          className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-semibold text-[#0F172A] truncate">
                            {suggestion.label}
                          </span>
                          {suggestion.price !== undefined && (
                            <span className="text-xs font-mono font-bold text-[#475569] tabular-nums shrink-0">
                              {formatDisplayPrice(suggestion.price)}
                            </span>
                          )}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <select
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value as PriceRangeKey)}
                aria-label="Filter by price range"
                className="h-11 sm:h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl text-xs font-bold text-[#0F172A] outline-hidden cursor-pointer"
              >
                {PRICE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setInStockOnly((v) => !v)}
                aria-pressed={inStockOnly}
                className={`h-11 sm:h-10 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  inStockOnly
                    ? 'bg-[#ECFDF5] border-[#10B981]/50 text-[#065F46]'
                    : 'bg-white border-[#E5E7EB] text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                In Stock
              </button>

              <button
                type="button"
                onClick={() => setSavedOnly((v) => !v)}
                aria-pressed={savedOnly}
                className={`h-11 sm:h-10 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  savedOnly
                    ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                    : 'bg-white border-[#E5E7EB] text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 shrink-0 ${savedOnly ? 'fill-[#DC2626] text-[#DC2626]' : ''}`}
                  aria-hidden="true"
                />
                <span>Saved ({savedPartsCount})</span>
              </button>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PartsSortKey)}
                aria-label="Sort components"
                className="h-11 sm:h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl text-xs font-bold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
              >
                <option value="newest">Newest</option>
                <option value="price-low">Price Low to High</option>
                <option value="price-high">Price High to Low</option>
                <option value="name-asc">Name: A–Z</option>
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  aria-label="Reset all filters"
                  className="h-11 sm:h-10 px-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-bold text-[#2563EB] whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={() => void refresh(true)}
                disabled={refreshing}
                className="h-11 w-11 sm:h-10 sm:w-10 bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 active:scale-[0.97] rounded-xl text-[#475569] hover:text-[#2563EB] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                title="Refresh Parts"
                aria-label="Refresh Parts"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          {limitNotice && (
            <div
              role="status"
              aria-live="polite"
              className="px-3.5 py-2 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1E40AF]"
            >
              {limitNotice}
            </div>
          )}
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
                showCompare
              />
            ))}
          </div>
        ) : (
          <div className="max-w-lg mx-auto py-8">
            <EmptyState
              icon={savedOnly ? Heart : Cpu}
              title={
                parts.length === 0
                  ? 'Spare Parts inventory updating'
                  : savedOnly && savedPartsCount === 0
                    ? 'No saved parts yet'
                    : seoCategory && !hasFilters
                      ? `No ${seoCategory.label} stocked right now`
                      : 'No matching parts found'
              }
              description={
                parts.length === 0
                  ? 'Standalone electronic components are being stocked for our new store. Explore complete Project Kits in the meantime.'
                  : savedOnly && savedPartsCount === 0
                    ? 'Tap the heart icon on any spare part to save it locally on this device for later.'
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
                  resetAllFilters();
                } else if (seoCategory) {
                  navigate('/parts');
                } else {
                  navigate('/kits');
                }
              }}
            />
          </div>
        )}

        <RecentlyViewedStrip products={parts} navigate={navigate} />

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

      {/* Floating Compare Parts Bar */}
      {compareProducts.length > 0 && (
        <div
          role="region"
          aria-label="Parts comparison bar"
          className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-2xl bg-[#0F172A] text-white rounded-2xl shadow-2xl border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GitCompareArrows className="w-4 h-4 text-[#C4F82A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-bold leading-tight">
                Compare ({compareProducts.length}/{MAX_COMPARE_PARTS})
              </div>
              <div className="text-[11px] text-[#CBD5E1] truncate">
                {compareProducts.map((p) => p.name).join(' · ')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={clearCompareParts}
              aria-label="Clear selected comparison parts"
              className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C4F82A]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#C4F82A] hover:bg-[#B4E81A] text-[#0F172A] text-xs font-extrabold whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Compare Now
            </button>
          </div>
        </div>
      )}

      <PartCompareModal
        open={compareModalOpen}
        products={compareProducts}
        onClose={() => setCompareModalOpen(false)}
        onRemove={removeComparePart}
        onClear={() => {
          clearCompareParts();
          setCompareModalOpen(false);
        }}
        navigate={navigate}
      />
    </div>
  );
};
