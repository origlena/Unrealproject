import React, { useEffect, useState, useMemo } from 'react';
import { Product, Category } from '../types';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { ProductCard } from '../components/shop/ProductCard';
import { getInitialQueryParam } from '../utils/storefront';
import { Search, Package, RefreshCw } from 'lucide-react';

interface ShopPageProps {
  navigate: (path: string) => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({ navigate }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState(() => getInitialQueryParam(window.location.search, 'q'));
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-low' | 'price-high'>('newest');

  const loadData = async () => {
    try {
      setLoading(true);
      const [prods, cats] = await Promise.all([
        productService.getPublishedProducts(),
        categoryService.getCategories(),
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
    loadData();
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
    <div className="bg-[#F8FAFC] min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10 space-y-5">
        {/* Tight Left-Aligned Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              Hardware &amp; Spares
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Tested microcontrollers, sensors, enclosures, and replacement components.
            </p>
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'ITEM' : 'ITEMS'}
          </span>
        </div>

        {/* Single Compact Search + Controls Row */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter components, boards, sensors..."
              className="w-full h-10 pl-9 pr-3 bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl text-sm text-[#0F172A] placeholder:text-[#64748B] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              aria-label="Filter by difficulty"
              className="h-10 px-3 bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl text-xs font-mono font-semibold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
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
              className="h-10 px-3 bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl text-xs font-mono font-semibold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="newest">Newest</option>
              <option value="price-low">Price ↑</option>
              <option value="price-high">Price ↓</option>
            </select>

            <button
              type="button"
              onClick={loadData}
              className="h-10 w-10 bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-xl text-[#64748B] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Refresh"
              aria-label="Refresh Products"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Category Strip */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                  : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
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
                  className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                      : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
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
                className="h-8 px-2.5 text-xs font-mono font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="bg-white border border-[#E4E4DF] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#F4F4F1] border-b border-[#E4E4DF]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-16 bg-[#F4F4F1] rounded" />
                  <div className="h-4 w-3/4 bg-[#F4F4F1] rounded" />
                  <div className="h-3 w-full bg-[#F4F4F1] rounded" />
                  <div className="pt-3 border-t border-[#E4E4DF] flex justify-between items-center">
                    <div className="h-5 w-14 bg-[#F4F4F1] rounded" />
                    <div className="h-9 w-16 bg-[#F4F4F1] rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onView={(slug) => navigate(`/products/${slug}`)}
              />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center bg-white border border-[#E4E4DF] rounded-xl p-6 max-w-md mx-auto space-y-3">
            <div className="w-10 h-10 rounded-lg bg-[#F4F4F1] border border-[#E4E4DF] flex items-center justify-center mx-auto text-[#5C5C56]">
              <Package className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#111111]">No components found</h3>
            <p className="text-xs text-[#5C5C56]">
              {products.length === 0
                ? 'Inventory is being updated. Check back soon for new hardware.'
                : 'No parts match your current filters.'}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                }}
                className="px-5 py-2 bg-[#111111] hover:bg-[#262626] text-white rounded-lg font-semibold text-xs cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
