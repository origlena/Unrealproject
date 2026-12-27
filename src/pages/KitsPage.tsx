import React, { useMemo, useState, useEffect } from 'react';
import { BookOpen, Layers, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { KitCard } from '../components/shop/KitCard';
import { EmptyState } from '../components/common/EmptyState';
import { getInitialQueryParam } from '../utils/storefront';
import { getPrefetchHandlers } from '../utils/prefetch';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';

interface KitsPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
}

export const KitsPage: React.FC<KitsPageProps> = ({ navigate, currentSearch }) => {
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
        safeString(kit.title).toLowerCase().includes(q) ||
        safeString(kit.shortDescription).toLowerCase().includes(q) ||
        safeString(kit.description).toLowerCase().includes(q) ||
        safeString(kit.category).toLowerCase().includes(q) ||
        (Array.isArray(kit.tags) && kit.tags.some((t) => safeString(t).toLowerCase().includes(q)));

      const matchesCategory =
        selectedCategory === 'all' || safeString(kit.category).toLowerCase() === selCatLower;

      const matchesDifficulty =
        selectedDifficulty === 'all' || safeString(kit.difficulty).toLowerCase() === selDiffLower;

      return matchesQuery && matchesCategory && matchesDifficulty;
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
  }, [kits, searchQuery, selectedCategory, selectedDifficulty, sortBy]);

  const hasFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'all' || selectedDifficulty !== 'all'
  );

  return (
    <div className="bg-[#F5F7F6] min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-9 space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E2E8E4]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-1 h-6 rounded-full bg-[#0B5D2A] shrink-0" />
              <h1 className="text-xl sm:text-3xl font-extrabold text-[#111814] tracking-tight">
                Complete Project Kits
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#5A655E] pl-3.5">
              All-in-one hardware boxes paired with tested source code, circuit wiring, and interactive Digital Lab guides.
            </p>
          </div>
          <div className="flex items-center gap-2 pl-3.5 sm:pl-0 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/parts')}
              {...getPrefetchHandlers('/parts')}
              className="h-8 px-3 rounded-full bg-[#E8F5EC] hover:bg-[#D5ECDC] text-[#0B5D2A] text-xs font-bold transition-colors cursor-pointer"
            >
              Need Spare Parts? →
            </button>
            <span className="text-xs font-semibold text-[#5A655E] tabular-nums">
              {filteredKits.length} {filteredKits.length === 1 ? 'kit' : 'kits'}
            </span>
          </div>
        </div>

        {/* Search + Difficulty + Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search kits by project name, Arduino, ESP32, robotics..."
              aria-label="Search project kits"
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-sm text-[#111814] placeholder:text-[#8A948E] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              aria-label="Filter by difficulty"
              className="h-10 px-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-xs font-semibold text-[#111814] outline-hidden cursor-pointer flex-1 sm:flex-none"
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
              className="h-10 px-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-xs font-semibold text-[#111814] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="featured">Recommended</option>
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-white border border-[#E2E8E4] hover:border-[#0B5D2A]/40 active:scale-[0.97] rounded-xl text-[#5A655E] hover:text-[#0B5D2A] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh Kits"
              aria-label="Refresh Kits"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Non-empty dynamic category filters */}
        {kitCategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                  : 'bg-white text-[#5A655E] border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:text-[#111814]'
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
                  className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                      : 'bg-white text-[#5A655E] border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:text-[#111814]'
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
                className="h-8 px-2.5 text-xs font-bold text-[#0B5D2A] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Grid */}
        {loading && kits.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white border border-[#E2E8E4] rounded-2xl overflow-hidden">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-3.5 space-y-2">
                  <div className="h-3.5 w-3/4 skeleton-shimmer rounded" />
                  <div className="h-2.5 w-1/2 skeleton-shimmer rounded" />
                  <div className="h-9 w-full skeleton-shimmer rounded-xl mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredKits.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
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
                  ? 'Browse our individual components or check Digital Lab guides while new kits are published.'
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
      </div>
    </div>
  );
};
