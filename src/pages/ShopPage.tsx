import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, Layers, Package, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { KitCard } from '../components/shop/KitCard';
import { PartCard } from '../components/shop/PartCard';
import { EmptyState } from '../components/common/EmptyState';
import { getInitialQueryParam } from '../utils/storefront';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';
import { matchesFuzzyQuery } from '../utils/search';
import { applyCollectionStructuredData } from '../utils/seoManager';

interface ShopPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
}

type ShopTab = 'kits' | 'parts';

function resolveTabFromSearch(search: string): ShopTab {
  const param = getInitialQueryParam(search, 'tab').toLowerCase();
  return param === 'parts' ? 'parts' : 'kits';
}

export const ShopPage: React.FC<ShopPageProps> = ({ navigate, currentSearch }) => {
  const { kits, parts, partCategories, kitCategories, loading, refreshing, refresh } = useCatalog();
  const activeSearch =
    currentSearch !== undefined
      ? currentSearch
      : typeof window !== 'undefined'
      ? window.location.search
      : '';

  const [activeTab, setActiveTab] = useState<ShopTab>(() => resolveTabFromSearch(activeSearch));
  const [searchQuery, setSearchQuery] = useState(() => getInitialQueryParam(activeSearch, 'q'));
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-low' | 'price-high'>('newest');

  const urlQueryParam = getInitialQueryParam(activeSearch, 'q');
  const urlTabParam = getInitialQueryParam(activeSearch, 'tab');

  useEffect(() => {
    setSearchQuery(urlQueryParam);
  }, [urlQueryParam]);

  useEffect(() => {
    if (urlTabParam === 'kits' || urlTabParam === 'parts') {
      setActiveTab((prev) => {
        if (prev !== urlTabParam) {
          setSelectedCategory('all');
        }
        return urlTabParam;
      });
    }
  }, [urlTabParam]);

  const handleSwitchTab = (tab: ShopTab) => {
    setActiveTab(tab);
    setSelectedCategory('all');
    const params = new URLSearchParams(activeSearch);
    params.set('tab', tab);
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    } else {
      params.delete('q');
    }
    const nextUrl = `/shop?${params.toString()}`;
    window.history.replaceState({}, '', nextUrl);
  };

  const filteredKits = useMemo(() => {
    const q = safeString(searchQuery).trim().toLowerCase();
    const selCatLower = safeString(selectedCategory, 'all').toLowerCase();

    const list = (Array.isArray(kits) ? kits : []).filter((kit) => {
      if (!kit || typeof kit !== 'object') return false;
      const matchesQ =
        !q ||
        matchesFuzzyQuery(
          [
            kit.title,
            kit.shortDescription,
            kit.category,
            ...(Array.isArray(kit.tags) ? kit.tags : []),
          ],
          q
        );

      const matchesCat =
        selectedCategory === 'all' || safeString(kit.category).toLowerCase() === selCatLower;

      return matchesQ && matchesCat;
    });

    if (sortBy === 'price-low') {
      return [...list].sort(
        (a, b) => safeNumber(a.price, 999999) - safeNumber(b.price, 999999)
      );
    }
    if (sortBy === 'price-high') {
      return [...list].sort((a, b) => safeNumber(b.price, 0) - safeNumber(a.price, 0));
    }
    return [...list].sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
  }, [kits, searchQuery, selectedCategory, sortBy]);

  const filteredParts = useMemo(() => {
    const q = safeString(searchQuery).trim().toLowerCase();
    const selCatLower = safeString(selectedCategory, 'all').toLowerCase();
    const selCatPrefixLower = selCatLower.startsWith('name:') ? selCatLower.slice(5) : '';

    const list = (Array.isArray(parts) ? parts : []).filter((part) => {
      if (!part || typeof part !== 'object') return false;
      const catNameLower = safeString(part.categoryName).toLowerCase();
      const catId = safeString(part.categoryId);

      const matchesQ =
        !q ||
        matchesFuzzyQuery(
          [
            part.name,
            part.shortDescription,
            part.categoryName,
            part.sku,
            ...(Array.isArray(part.tags) ? part.tags : []),
          ],
          q
        );

      const matchesCat =
        selectedCategory === 'all' ||
        catId === selectedCategory ||
        (Boolean(selCatPrefixLower) && catNameLower === selCatPrefixLower) ||
        catNameLower === selCatLower;

      return matchesQ && matchesCat;
    });

    if (sortBy === 'price-low') {
      return [...list].sort((a, b) => safeNumber(a.price, 0) - safeNumber(b.price, 0));
    }
    if (sortBy === 'price-high') {
      return [...list].sort((a, b) => safeNumber(b.price, 0) - safeNumber(a.price, 0));
    }
    return [...list].sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
  }, [parts, searchQuery, selectedCategory, sortBy]);

  const activeCategories = activeTab === 'kits' ? kitCategories : partCategories;
  const activeCount = activeTab === 'kits' ? filteredKits.length : filteredParts.length;
  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'all');

  useEffect(() => {
    const combined = [
      ...(Array.isArray(kits) ? kits : []).slice(0, 10).map((k) => ({
        name: k.title,
        urlPath: k.source === 'project' ? `/projects/${k.slug}` : `/product/${k.slug}`,
        image: k.image,
        price: safeNumber(k.price, 0) || undefined,
      })),
      ...(Array.isArray(parts) ? parts : []).slice(0, 10).map((p) => ({
        name: p.name,
        urlPath: `/product/${p.slug || p.id}`,
        image: p.thumbnail || p.images?.[0],
        price: safeNumber(p.price, 0) || undefined,
      })),
    ];
    if (combined.length === 0) return;
    applyCollectionStructuredData({
      path: '/shop',
      collectionName: 'CraftoLearn Hardware Catalog',
      description:
        'Browse CraftoLearn complete STEM project kits, microcontrollers, sensors, actuators & bench-tested spare parts.',
      items: combined,
    });
  }, [kits, parts]);

  return (
    <div className="bg-[#F7FAF6] min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 space-y-5">
        {/* Header + Animated Segmented Store Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E1EAE1]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-1 h-6 rounded-full bg-[#0D5C23] shrink-0" aria-hidden="true" />
              <h1 className="text-xl sm:text-2xl font-bold text-[#111C15] tracking-[-0.02em]">
                Hardware Store
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#5B6B60] pl-3.5">
              Switch between complete Project Kits and individual electronic parts.
            </p>
          </div>

          {/* Segmented Control with GPU Sliding Indicator */}
          <div
            role="tablist"
            aria-label="Storefront section switcher"
            className="relative grid grid-cols-2 p-1 rounded-xl bg-white border border-[#E1EAE1] shadow-2xs w-full sm:w-[340px] shrink-0"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[#0D5C23] transition-transform duration-200 ease-out will-change-transform"
              style={{
                transform: activeTab === 'parts' ? 'translateX(100%)' : 'translateX(0%)',
              }}
            />

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kits'}
              onClick={() => handleSwitchTab('kits')}
              className={`relative z-10 h-8.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                activeTab === 'kits' ? 'text-white' : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Project Kits ({kits.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'parts'}
              onClick={() => handleSwitchTab('parts')}
              className={`relative z-10 h-8.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                activeTab === 'parts' ? 'text-white' : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Parts ({parts.length})</span>
            </button>
          </div>
        </div>

        {/* Search + Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'kits'
                  ? 'Search Project Kits...'
                  : 'Search microcontrollers, sensors, jumper wires...'
              }
              aria-label="Filter hardware store items"
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-2 focus:ring-[#0D5C23]/10 rounded-xl text-sm text-[#111C15] placeholder:text-[#8A998E] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono font-semibold text-[#5B6B60] tabular-nums hidden sm:inline">
              {activeCount} {activeCount === 1 ? 'result' : 'results'}
            </span>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort items"
              className="h-10 px-3 bg-white border border-[#E1EAE1] focus:border-[#0D5C23] rounded-xl text-xs font-semibold text-[#111C15] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-white border border-[#E1EAE1] hover:border-[#0D5C23]/40 active:scale-[0.97] rounded-xl text-[#5B6B60] hover:text-[#0D5C23] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh"
              aria-label="Refresh Store"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Non-empty Dynamic Category Strip (only when >= 2 categories exist) */}
        {activeCategories.length >= 2 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#0D5C23] text-white border-[#0D5C23] shadow-2xs'
                  : 'bg-white text-[#5B6B60] border-[#E1EAE1] hover:border-[#0D5C23]/40 hover:text-[#111C15]'
              }`}
            >
              All ({activeTab === 'kits' ? kits.length : parts.length})
            </button>
            {activeCategories.map((c) => {
              const target = activeTab === 'kits' ? c.name : c.id;
              const isActive =
                selectedCategory === target ||
                selectedCategory.toLowerCase() === c.name.toLowerCase();
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(target)}
                  className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#0D5C23] text-white border-[#0D5C23] shadow-2xs'
                      : 'bg-white text-[#5B6B60] border-[#E1EAE1] hover:border-[#0D5C23]/40 hover:text-[#111C15]'
                  }`}
                >
                  {c.name} ({c.count})
                </button>
              );
            })}

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="h-8 px-2.5 text-xs font-bold text-[#0D5C23] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Active Tab Grid */}
        {loading && kits.length === 0 && parts.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="bg-white border border-[#E1EAE1] rounded-2xl overflow-hidden shadow-botanical">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 w-3/4 skeleton-shimmer rounded" />
                  <div className="h-2.5 w-1/2 skeleton-shimmer rounded" />
                  <div className="h-8 w-full skeleton-shimmer rounded-xl mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === 'kits' ? (
          filteredKits.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {filteredKits.map((kit) => (
                <KitCard key={kit.key} kit={kit} navigate={navigate} />
              ))}
            </div>
          ) : (
            <div className="max-w-lg mx-auto py-8">
              <EmptyState
                icon={Layers}
                title={
                  filteredParts.length > 0 && searchQuery.trim()
                    ? `No Project Kits for "${searchQuery.trim()}"`
                    : 'No matching Project Kits'
                }
                description={
                  filteredParts.length > 0
                    ? `Found ${filteredParts.length} matching component(s) in Spare Parts & Components.`
                    : 'Try another search query or browse individual electronic components.'
                }
                actionText={
                  filteredParts.length > 0 ? `View ${filteredParts.length} Parts` : 'Switch to Parts'
                }
                onAction={() => handleSwitchTab('parts')}
              />
            </div>
          )
        ) : filteredParts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 content-auto-grid">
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
              icon={Package}
              title={
                filteredKits.length > 0 && searchQuery.trim()
                  ? `No Spare Parts for "${searchQuery.trim()}"`
                  : 'No matching Spare Parts'
              }
              description={
                filteredKits.length > 0
                  ? `Found ${filteredKits.length} matching Project Kit(s).`
                  : 'Inventory is updating. Explore our complete guided Project Kits.'
              }
              actionText={
                filteredKits.length > 0 ? `View ${filteredKits.length} Kits` : 'Switch to Kits'
              }
              onAction={() => handleSwitchTab('kits')}
            />
          </div>
        )}
      </div>
    </div>
  );
};
