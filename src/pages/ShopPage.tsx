import React, { useEffect, useState, useMemo } from 'react';
import { Product, Category } from '../types';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { ProductCard } from '../components/shop/ProductCard';
import { EmptyState } from '../components/common/EmptyState';
import { getInitialQueryParam } from '../utils/storefront';
import { Search, Package, RefreshCw } from 'lucide-react';

interface ShopPageProps {
  navigate: (path: string) => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({ navigate }) => {
  const [products, setProducts] = useState<Product[]>(
    () => productService.getCachedPublishedProducts() || []
  );
  const [categories, setCategories] = useState<Category[]>(
    () => categoryService.getCachedCategories() || []
  );
  const [loading, setLoading] = useState(
    () => !productService.getCachedPublishedProducts()
  );

  const [searchQuery, setSearchQuery] = useState(() => getInitialQueryParam(window.location.search, 'q'));
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-low' | 'price-high'>('newest');

  const urlQueryParam = getInitialQueryParam(window.location.search, 'q');
  useEffect(() => {
    setSearchQuery(urlQueryParam);
  }, [urlQueryParam]);

  const loadData = async (forceRefresh = false) => {
    try {
      if (forceRefresh || !productService.getCachedPublishedProducts()) {
        setLoading(true);
      }
      const [prods, cats] = await Promise.all([
        productService.getPublishedProducts({ forceRefresh }),
        categoryService.getCategories({ forceRefresh }),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      console.error('Error loading shop data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(false);
  }, []);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q) ||
          p.categoryName?.toLowerCase().includes(q)
      );
    }

    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categoryId === selectedCategory);
    }

    if (selectedDifficulty !== 'all') {
      list = list.filter((p) => p.difficulty === selectedDifficulty);
    }

    if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sortBy === 'price-low') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-high') {
      list.sort((a, b) => b.price - a.price);
    }

    return list;
  }, [products, searchQuery, selectedCategory, selectedDifficulty, sortBy]);

  const hasFilters = Boolean(searchQuery || selectedCategory !== 'all' || selectedDifficulty !== 'all');

  return (
    <div className="bg-[#F5F7F6] min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-9 space-y-5">
        {/* Header */}
        <div className="flex items-end justify-between gap-3 pb-4 border-b border-[#E2E8E4]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-1 h-6 rounded-full bg-[#0B5D2A] shrink-0" />
              <h1 className="text-xl sm:text-3xl font-extrabold text-[#111814] tracking-tight">
                Shop Hardware &amp; Kits
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#5A655E] pl-3.5">
              Tested microcontrollers, sensors, enclosures, and replacement components.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#5A655E] tabular-nums shrink-0">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {/* Search + Controls */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter components, boards, sensors..."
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
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'price-low' | 'price-high')}
              aria-label="Sort products"
              className="h-10 px-3 bg-white border border-[#E2E8E4] focus:border-[#0B5D2A] rounded-xl text-xs font-semibold text-[#111814] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={() => void loadData(true)}
              className="h-10 w-10 bg-white border border-[#E2E8E4] hover:border-[#0B5D2A]/40 active:scale-[0.97] rounded-xl text-[#5A655E] hover:text-[#0B5D2A] flex items-center justify-center transition-[border-color,color,transform] duration-150 cursor-pointer shrink-0"
              title="Refresh"
              aria-label="Refresh Products"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Category Strip */}
        {categories.length > 0 && (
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
              All ({products.length})
            </button>
            {categories.map((c) => {
              const isActive = selectedCategory === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(c.id)}
                  className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                      : 'bg-white text-[#5A655E] border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:text-[#111814]'
                  }`}
                >
                  {c.name}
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

        {/* Grid (2-col mobile, 4-col desktop) */}
        {loading ? (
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
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onView={(slug) => navigate(`/product/${slug}`)}
              />
            ))}
          </div>
        ) : (
          <div className="max-w-lg mx-auto py-8">
            <EmptyState
              icon={Package}
              title={products.length === 0 ? 'Catalog is updating' : 'No matching kits found'}
              description={
                products.length === 0
                  ? 'Inventory is being refreshed. Check back soon or explore our Digital Lab guides.'
                  : 'Try clearing your search term or switching categories to see available hardware.'
              }
              actionText={hasFilters ? 'Reset Filters' : 'Explore Projects'}
              onAction={() => {
                if (hasFilters) {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                } else {
                  navigate('/projects');
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
