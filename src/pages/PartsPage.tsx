import React, { useMemo, useState, useEffect } from 'react';
import { Cpu, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { PartCard } from '../components/shop/PartCard';
import { EmptyState } from '../components/common/EmptyState';
import { getInitialQueryParam } from '../utils/storefront';
import { getPrefetchHandlers } from '../utils/prefetch';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';
import { matchesFuzzyQuery } from '../utils/search';
import { applyCollectionStructuredData } from '../utils/seoManager';

interface PartsPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
}

export const PartsPage: React.FC<PartsPageProps> = ({ navigate, currentSearch }) => {
  const { parts, partCategories, loading, refreshing, refresh } = useCatalog();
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
    if (urlCategoryParam) {
      setSelectedCategory(urlCategoryParam);
    }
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

      const matchesStock = !inStockOnly || safeNumber(part.stock, 0) > 0;

      return matchesQuery && matchesCategory && matchesStock;
    });

    if (sortBy === 'newest') {
      return [...list].sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
    }
    if (sortBy === 'price-low') {
      return [...list].sort((a, b) => safeNumber(a.price, 0) - safeNumber(b.price, 0));
    }
    return [...list].sort((a, b) => safeNumber(b.price, 0) - safeNumber(a.price, 0));
  }, [parts, searchQuery, selectedCategory, inStockOnly, sortBy]);

  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'all' || inStockOnly);

  useEffect(() => {
    if (!Array.isArray(parts) || parts.length === 0) return;
    applyCollectionStructuredData({
      path: '/parts',
      collectionName: 'Spare Parts & Electronic Components',
      description:
        'Buy genuine Arduino, ESP32 boards, ultrasonic & IR sensors, L298N motor drivers, breadboards & jumper wires across India.',
      items: parts.slice(0, 20).map((part) => ({
        name: part.name,
        urlPath: `/product/${part.slug || part.id}`,
        image: part.thumbnail || part.images?.[0],
        price: safeNumber(part.price, 0) || undefined,
      })),
    });
  }, [parts]);

  return (
    <div className="bg-white min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#EAECEB]">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-[#111613] tracking-[-0.02em]">
              Spare Parts &amp; Components
            </h1>
            <p className="text-xs sm:text-sm text-[#647068]">
              Microcontrollers, sensors, motor drivers &amp; wires — 1-tap add with live stock.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/kits')}
              {...getPrefetchHandlers('/kits')}
              className="h-8 px-3 rounded-lg bg-[#EEF6F1] hover:bg-[#E1F0E7] text-[#0B5D2A] text-xs font-semibold transition-colors cursor-pointer"
            >
              Browse Kits →
            </button>
            <span className="text-xs font-mono font-semibold text-[#647068] tabular-nums">
              {filteredParts.length} {filteredParts.length === 1 ? 'part' : 'parts'}
            </span>
          </div>
        </div>

        {/* Search + In Stock + Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ESP32, ultrasonic sensor, L298N, jumper wires..."
              aria-label="Search spare parts and components"
              className="w-full h-10 pl-10 pr-3 bg-[#F6F7F6] border border-[#EAECEB] focus:border-[#0B5D2A] focus:bg-white rounded-lg text-sm text-[#111613] placeholder:text-[#8A948E] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInStockOnly((v) => !v)}
              aria-pressed={inStockOnly}
              className={`h-10 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                inStockOnly
                  ? 'bg-[#EEF6F1] border-[#0B5D2A]/40 text-[#0B5D2A]'
                  : 'bg-[#F6F7F6] border-[#EAECEB] text-[#647068] hover:text-[#111613]'
              }`}
            >
              In Stock Only
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort components"
              className="h-10 px-3 bg-[#F6F7F6] border border-[#EAECEB] focus:border-[#0B5D2A] focus:bg-white rounded-lg text-xs font-semibold text-[#111613] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-[#F6F7F6] border border-[#EAECEB] hover:border-[#0B5D2A]/40 active:scale-[0.97] rounded-lg text-[#647068] hover:text-[#0B5D2A] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh Parts"
              aria-label="Refresh Parts"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Non-empty dynamic category pills (only when >= 2 categories exist) */}
        {partCategories.length >= 2 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                  : 'bg-[#F6F7F6] text-[#647068] border-[#EAECEB] hover:border-[#0B5D2A]/40 hover:text-[#111613]'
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
                  className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                      : 'bg-[#F6F7F6] text-[#647068] border-[#EAECEB] hover:border-[#0B5D2A]/40 hover:text-[#111613]'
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
                  setInStockOnly(false);
                }}
                className="h-8 px-2.5 text-xs font-bold text-[#0B5D2A] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Dense 2-col mobile / 4-col desktop grid */}
        {loading && parts.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="bg-white border border-[#EAECEB] rounded-xl overflow-hidden">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 w-3/4 skeleton-shimmer rounded" />
                  <div className="h-2.5 w-1/2 skeleton-shimmer rounded" />
                  <div className="h-8 w-full skeleton-shimmer rounded-lg mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredParts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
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
              title={parts.length === 0 ? 'Spare Parts inventory updating' : 'No matching parts found'}
              description={
                parts.length === 0
                  ? 'Standalone electronic components are being stocked. Explore complete Project Kits in the meantime.'
                  : 'Try clearing your search query or toggling off filters.'
              }
              actionText={hasFilters ? 'Reset Filters' : 'Explore Project Kits'}
              onAction={() => {
                if (hasFilters) {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setInStockOnly(false);
                } else {
                  navigate('/kits');
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
