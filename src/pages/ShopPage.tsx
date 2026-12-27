import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, Layers, Package, RefreshCw, Search } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { KitCard } from '../components/shop/KitCard';
import { PartCard } from '../components/shop/PartCard';
import { EmptyState } from '../components/common/EmptyState';
import { getInitialQueryParam } from '../utils/storefront';
import { safeNumber, safeString, safeTimestampMs } from '../utils/catalog';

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
        safeString(kit.title).toLowerCase().includes(q) ||
        safeString(kit.shortDescription).toLowerCase().includes(q) ||
        safeString(kit.category).toLowerCase().includes(q) ||
        (Array.isArray(kit.tags) && kit.tags.some((t) => safeString(t).toLowerCase().includes(q)));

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
        safeString(part.name).toLowerCase().includes(q) ||
        safeString(part.shortDescription).toLowerCase().includes(q) ||
        catNameLower.includes(q);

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

  return (
    <div className="bg-[#F5F7F6] min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-9 space-y-5">
        {/* Header + Animated Segmented Store Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-1 h-6 rounded-full bg-[#0B5D2A] shrink-0" />
              <h1 className="text-xl sm:text-3xl font-extrabold text-[#111814] tracking-tight">
                CraftoLearn Hardware Store
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#5A655E] pl-3.5">
              Switch seamlessly between full guided Project Kits and individual electronic parts.
            </p>
          </div>

          {/* Segmented Control with GPU Sliding Indicator */}
          <div
            role="tablist"
            aria-label="Storefront section switcher"
            className="relative grid grid-cols-2 p-1 rounded-2xl bg-[#EDF1EE] border border-[#E2E8E4] w-full sm:w-[360px] shrink-0"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-[#0B5D2A] shadow-xs transition-transform duration-200 ease-out will-change-transform"
              style={{
                transform: activeTab === 'parts' ? 'translateX(100%)' : 'translateX(0%)',
              }}
            />

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kits'}
              onClick={() => handleSwitchTab('kits')}
              className={`relative z-10 h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                activeTab === 'kits' ? 'text-white' : 'text-[#5A655E] hover:text-[#111814]'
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
              className={`relative z-10 h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                activeTab === 'parts' ? 'text-white' : 'text-[#5A655E] hover:text-[#111814]'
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
            <Search className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-sm text-[#111814] placeholder:text-[#8A948E] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#5A655E] tabular-nums hidden sm:inline">
              {activeCount} {activeCount === 1 ? 'result' : 'results'}
            </span>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort items"
              className="h-10 px-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-xs font-semibold text-[#111814] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              className="h-10 w-10 bg-white border border-[#E2E8E4] hover:border-[#0B5D2A]/40 active:scale-[0.97] rounded-xl text-[#5A655E] hover:text-[#0B5D2A] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh"
              aria-label="Refresh Store"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Non-empty Dynamic Category Strip */}
        {activeCategories.length > 0 && (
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
                      ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                      : 'bg-white text-[#5A655E] border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:text-[#111814]'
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
                className="h-8 px-2.5 text-xs font-bold text-[#0B5D2A] hover:underline whitespace-nowrap cursor-pointer shrink-0"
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
        ) : activeTab === 'kits' ? (
          filteredKits.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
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
