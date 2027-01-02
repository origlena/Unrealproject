import React, { useMemo, useState, useEffect } from 'react';
import { BookOpen, ChevronDown, Layers, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { KitCard } from '../components/shop/KitCard';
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
} from '../config/seoCategories';
import { matchesPrimarySeoCategory } from '../config/productDepth';
import {
  getRelevantComparisonGuidesForCategory,
  SEO_COMPARISON_GUIDES,
} from '../config/seoComparisonGuides';

interface KitsPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
  categorySlug?: string;
}

export const KitsPage: React.FC<KitsPageProps> = ({ navigate, currentSearch, categorySlug }) => {
  const seoCategory = useMemo(
    () => (categorySlug ? getSeoCategoryBySlug('kit', categorySlug) : undefined),
    [categorySlug]
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { kits, kitCategories, loading, refreshing, refresh } = useCatalog();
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
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price-low' | 'price-high'>(
    'featured'
  );

  const urlQueryParam = getInitialQueryParam(activeSearch, 'q');
  const urlCategoryParam = getInitialQueryParam(activeSearch, 'category');

  useEffect(() => {
    setSearchQuery(urlQueryParam);
  }, [urlQueryParam]);

  useEffect(() => {
    if (urlCategoryParam) {
      setSelectedCategory(urlCategoryParam);
    }
  }, [urlCategoryParam]);

  const filteredKits = useMemo(() => {
    const q = safeString(searchQuery).trim().toLowerCase();
    const selCatLower = safeString(selectedCategory, 'all').toLowerCase();
    const selDiffLower = safeString(selectedDifficulty, 'all').toLowerCase();

    const list = (Array.isArray(kits) ? kits : []).filter((kit) => {
      if (!kit || typeof kit !== 'object') return false;
      const matchesQuery =
        !q ||
        matchesFuzzyQuery(
          [
            kit.title,
            kit.shortDescription,
            kit.description,
            kit.category,
            ...(Array.isArray(kit.tags) ? kit.tags : []),
          ],
          q
        );

      const matchesCategory =
        selectedCategory === 'all' || safeString(kit.category).toLowerCase() === selCatLower;

      const matchesSeo =
        !seoCategory ||
        matchesPrimarySeoCategory(
          {
            slug: kit.slug,
            id: kit.id,
            title: kit.title,
            category: kit.category,
            productType: 'kit',
          },
          seoCategory,
          'kit'
        );

      const matchesDifficulty =
        selectedDifficulty === 'all' || safeString(kit.difficulty).toLowerCase() === selDiffLower;

      return matchesQuery && matchesCategory && matchesSeo && matchesDifficulty;
    });

    if (sortBy === 'featured') {
      return [...list].sort((a, b) => {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt);
      });
    }
    if (sortBy === 'newest') {
      return [...list].sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
    }
    if (sortBy === 'price-low') {
      return [...list].sort(
        (a, b) => safeNumber(a.price, 999999) - safeNumber(b.price, 999999)
      );
    }
    return [...list].sort((a, b) => safeNumber(b.price, 0) - safeNumber(a.price, 0));
  }, [kits, searchQuery, selectedCategory, selectedDifficulty, sortBy, seoCategory]);

  const activeKitSeoCategories = useMemo(() => {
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
    searchQuery.trim() || selectedCategory !== 'all' || selectedDifficulty !== 'all'
  );

  useEffect(() => {
    if (seoCategory) {
      const isEmpty = !loading && filteredKits.length === 0;
      if (isEmpty) {
        applySeoSettings(
          undefined,
          seoCategory.title,
          seoCategory.metaDescription,
          undefined,
          {
            canonicalPath: seoCategory.path,
            robotsDirective: 'noindex, follow',
          }
        );
      } else {
        applySeoSettings(
          undefined,
          seoCategory.title,
          seoCategory.metaDescription,
          undefined,
          {
            canonicalPath: seoCategory.path,
            noindex: false,
          }
        );
      }
      applyCollectionStructuredData({
        path: seoCategory.path,
        collectionName: seoCategory.h1,
        description: seoCategory.metaDescription,
        parentBreadcrumb: { name: 'Complete Project Kits', path: '/kits' },
        faqs: seoCategory.faqs,
        items: filteredKits.slice(0, 20).map((kit) => ({
          name: kit.title,
          urlPath: `/product/${kit.slug}`,
          image: kit.image,
          price: safeNumber(kit.price, 0) || undefined,
        })),
      });
      return;
    }
    if (!Array.isArray(filteredKits) || filteredKits.length === 0) return;
    applyCollectionStructuredData({
      path: '/kits',
      collectionName: 'Complete Project Kits',
      description:
        'All-in-one pre-tested Arduino & ESP32 IoT project kits with 5-Step Learn wiring guides, working code & QR-verified STEM certificates across India.',
      items: filteredKits.slice(0, 20).map((kit) => ({
        name: kit.title,
        urlPath: `/product/${kit.slug}`,
        image: kit.image,
        price: safeNumber(kit.price, 0) || undefined,
      })),
    });
  }, [loading, filteredKits, seoCategory]);

  return (
    <div className="bg-[#F7F8FA] min-h-screen animate-fade-slide-in">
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
                href="/kits"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/kits');
                }}
                className="hover:text-[#2563EB] transition-colors"
              >
                Project Kits
              </a>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F172A]">{seoCategory.label}</span>
            </>
          ) : (
            <span className="font-semibold text-[#0F172A]">Project Kits</span>
          )}
        </nav>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-[-0.025em]">
                {seoCategory ? seoCategory.h1 : 'Project Kits'}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#64748B] pl-4 max-w-2xl">
              {seoCategory
                ? seoCategory.metaDescription
                : 'Complete hardware boxes paired with tested source code, wiring, and 5-Step Learn guides.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/parts')}
              {...getPrefetchHandlers('/parts')}
              className="btn-tactile-midnight h-8 px-3 rounded-xl text-xs font-bold cursor-pointer"
            >
              Need Spare Parts?
            </button>
            <span className="text-xs font-mono font-bold text-[#64748B] tabular-nums">
              {filteredKits.length} {filteredKits.length === 1 ? 'kit' : 'kits'}
            </span>
          </div>
        </div>

        {/* SEO Sub-Category Links */}
        <nav aria-label="Kit categories" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <a
            href="/kits"
            onClick={(e) => {
              e.preventDefault();
              navigate('/kits');
            }}
            className={`h-8 px-3 rounded-xl text-xs font-bold whitespace-nowrap border inline-flex items-center transition-colors shrink-0 ${
              !seoCategory
                ? 'bg-[#0F172A] text-[#C4F82A] border-[#0F172A]'
                : 'bg-white text-[#0F172A] border-[#E5E7EB] hover:border-[#2563EB]/40'
            }`}
          >
            All Kits
          </a>
          {activeKitSeoCategories.map((cat) => {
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

        {/* Search + Difficulty + Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search kits by project name, Arduino, ESP32..."
              aria-label="Search project kits"
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 rounded-xl text-sm text-[#0F172A] placeholder:text-[#64748B] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              aria-label="Filter by difficulty"
              className="h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-xl text-xs font-bold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="all">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort project kits"
              className="h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-xl text-xs font-bold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="featured">Recommended</option>
              <option value="newest">Newest</option>
              <option value="price-low">Price Low to High</option>
              <option value="price-high">Price High to Low</option>
            </select>

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 active:scale-[0.97] rounded-xl text-[#64748B] hover:text-[#2563EB] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh Kits"
              aria-label="Refresh Kits"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Non-empty dynamic category filters */}
        {kitCategories.length >= 2 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#2563EB] text-white border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF]'
                  : 'bg-white text-[#334155] border-[#E5E7EB] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
              }`}
            >
              All Kits ({kits.length})
            </button>

            {kitCategories.map((cat) => {
              const isActive =
                safeString(selectedCategory).toLowerCase() === safeString(cat.name).toLowerCase();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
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

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                }}
                className="h-8 px-2.5 text-xs font-bold text-[#2563EB] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Grid */}
        {loading && kits.length === 0 ? (
          <ShimmerCardSkeleton count={8} />
        ) : filteredKits.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 content-auto">
            {filteredKits.map((kit) => (
              <KitCard key={kit.key} kit={kit} navigate={navigate} />
            ))}
          </div>
        ) : (
          <div className="max-w-lg mx-auto py-8">
            <EmptyState
              icon={hasFilters ? Layers : BookOpen}
              title={kits.length === 0 ? 'Project Kits coming soon' : 'No matching kits found'}
              description={
                kits.length === 0
                  ? 'Browse our individual components or check 5-Step Learn guides while new kits are published.'
                  : 'Try clearing your search term or switching difficulty levels.'
              }
              actionText={hasFilters ? 'Reset Filters' : 'Browse Spare Parts'}
              onAction={() => {
                if (hasFilters) {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                } else {
                  navigate('/parts');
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
                  return (
                    <div key={idx} className="py-3">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-3 text-left text-sm font-bold text-[#0F172A] cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={2}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-2 text-xs sm:text-sm text-[#334155] leading-relaxed">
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
        {/* Choose the Right Kit Cross-Link Strip */}
        <section className="mt-8 bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-studio">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                Choose the Right Kit
              </h2>
              <p className="text-xs sm:text-sm text-[#334155]">
                Compare boards, voltage safety, and student fit before ordering.
              </p>
            </div>
            <a
              href="/parts"
              onClick={(e) => {
                e.preventDefault();
                navigate('/parts');
              }}
              className="text-xs font-bold text-[#2563EB] hover:underline shrink-0"
            >
              Need individual spare parts? →
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(seoCategory
              ? getRelevantComparisonGuidesForCategory(seoCategory.path)
              : SEO_COMPARISON_GUIDES.slice(0, 3)
            ).map((guide) => (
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
        </section>
      </div>
    </div>
  );
};
