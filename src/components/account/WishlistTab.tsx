import React, { useEffect, useState, useMemo } from 'react';
import {
  Heart,
  ShoppingCart,
  Trash2,
  ArrowRight,
  BookOpen,
  Layers,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Project, Product } from '../../types';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import { projectService } from '../../services/projectService';
import { productService } from '../../services/productService';

interface WishlistTabProps {
  navigate: (path: string) => void;
}

export const WishlistTab: React.FC<WishlistTabProps> = ({ navigate }) => {
  const { projectIds, productIds, removeFromWishlist, clearWishlist, totalCount } = useWishlist();
  const { addToCart } = useCart();

  const [activeSubTab, setActiveSubTab] = useState<'all' | 'projects' | 'products'>('all');
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadCatalogData = async () => {
      try {
        setIsLoading(true);
        const [projects, products] = await Promise.all([
          projectService.getPublishedProjects(),
          productService.getPublishedProducts(),
        ]);
        if (isMounted) {
          setAllProjects(projects || []);
          setAllProducts(products || []);
        }
      } catch (err) {
        console.error('Error loading wishlist catalog data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadCatalogData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Match saved IDs to live items
  const savedProjects = useMemo(() => {
    return projectIds.map((id) => {
      const found = allProjects.find((p) => p.id === id || p.slug === id);
      return { id, item: found || null };
    });
  }, [projectIds, allProjects]);

  const savedProducts = useMemo(() => {
    return productIds.map((id) => {
      const found = allProducts.find((p) => p.id === id || p.slug === id);
      return { id, item: found || null };
    });
  }, [productIds, allProducts]);

  const handleAddToCart = (product: Product) => {
    const res = addToCart(product, 1);
    if (res.success) {
      setAddedToast(`Added ${product.name} to cart!`);
      setTimeout(() => setAddedToast(null), 3000);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 bg-stone-200 rounded w-1/4"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <div className="h-48 bg-stone-100 rounded-xl"></div>
          <div className="h-48 bg-stone-100 rounded-xl"></div>
          <div className="h-48 bg-stone-100 rounded-xl"></div>
        </div>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="bg-white rounded-xl border border-stone-200/90 p-8 sm:p-12 text-center space-y-6 shadow-xs">
        <div className="w-16 h-16 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mx-auto">
          <Heart className="w-8 h-8" />
        </div>

        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-xl font-bold text-stone-900">Your Wishlist is Empty</h3>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Save interesting STEM project kits and hardware components while browsing so you can easily find and order them later.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/projects')}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#111111] hover:bg-[#262626] text-white transition-colors cursor-pointer shadow-xs"
          >
            Explore Projects &rarr;
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 transition-colors cursor-pointer border border-stone-200"
          >
            Browse Components Shop
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="wishlist-tab" className="bg-white rounded-xl border border-stone-200/90 p-6 sm:p-8 space-y-6 shadow-xs">
      {/* Toast Notification */}
      {addedToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{addedToast}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="underline font-bold text-emerald-900 hover:text-emerald-950 ml-3 shrink-0 cursor-pointer"
          >
            Go to Cart &rarr;
          </button>
        </div>
      )}

      {/* Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100">
        <div>
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-600 fill-rose-600" />
            <h3 className="text-xl font-bold text-stone-900">Saved for Later</h3>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            {totalCount} {totalCount === 1 ? 'item' : 'items'} saved in your personalized wishlist.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Sub Tab Filter */}
          <div className="flex items-center p-1 bg-stone-100 rounded-xl text-xs font-bold text-stone-600">
            <button
              type="button"
              onClick={() => setActiveSubTab('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeSubTab === 'all' ? 'bg-white text-stone-900 shadow-2xs' : 'hover:text-stone-900'
              }`}
            >
              All ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('projects')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeSubTab === 'projects' ? 'bg-white text-stone-900 shadow-2xs' : 'hover:text-stone-900'
              }`}
            >
              Projects ({savedProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('products')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeSubTab === 'products' ? 'bg-white text-stone-900 shadow-2xs' : 'hover:text-stone-900'
              }`}
            >
              Shop ({savedProducts.length})
            </button>
          </div>

          <button
            type="button"
            onClick={clearWishlist}
            className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            title="Clear all wishlist items"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Grid of Saved Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Render Saved Projects */}
        {(activeSubTab === 'all' || activeSubTab === 'projects') &&
          savedProjects.map(({ id, item: project }) => {
            if (!project) {
              return (
                <div
                  key={id}
                  className="p-4 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-500 flex items-center justify-between"
                >
                  <span>Project is no longer available</span>
                  <button
                    type="button"
                    onClick={() => removeFromWishlist('project', id)}
                    className="text-rose-600 hover:underline font-bold"
                  >
                    Remove
                  </button>
                </div>
              );
            }

            return (
              <div
                key={project.id}
                className="rounded-xl border border-stone-200/80 bg-[#FAFAF8] hover:bg-white hover:border-rose-200 transition-all flex flex-col justify-between overflow-hidden shadow-2xs group"
              >
                <div>
                  <div className="relative aspect-16/9 bg-stone-100 overflow-hidden border-b border-stone-200/60">
                    {project.coverImage || project.thumbnail ? (
                      <img
                        src={project.coverImage || project.thumbnail}
                        alt={project.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-400">
                        <BookOpen className="w-8 h-8" />
                      </div>
                    )}

                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-800 text-white shadow-xs">
                      STEM Project Kit
                    </span>

                    <button
                      type="button"
                      onClick={() => removeFromWishlist('project', project.id)}
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/90 hover:bg-rose-50 text-rose-600 hover:text-rose-700 shadow-xs cursor-pointer transition-colors"
                      title="Remove from Wishlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-stone-500">
                      <span>{project.difficulty}</span>
                      {typeof project.price === 'number' && (
                        <span className="font-extrabold text-stone-900 text-sm">₹{project.price}</span>
                      )}
                    </div>

                    <h4 className="font-bold text-stone-900 text-sm line-clamp-1 group-hover:text-[#111111] transition-colors">
                      {project.title}
                    </h4>

                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {project.shortDescription || project.description}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-2 border-t border-stone-200/60 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.slug}`)}
                    className="text-xs font-bold text-[#111111] hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Project Kit</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/order-kit/${project.slug}`)}
                    className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#262626] text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                  >
                    Order Kit
                  </button>
                </div>
              </div>
            );
          })}

        {/* Render Saved Shop Products */}
        {(activeSubTab === 'all' || activeSubTab === 'products') &&
          savedProducts.map(({ id, item: product }) => {
            if (!product) {
              return (
                <div
                  key={id}
                  className="p-4 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-500 flex items-center justify-between"
                >
                  <span>Component is no longer available</span>
                  <button
                    type="button"
                    onClick={() => removeFromWishlist('product', id)}
                    className="text-rose-600 hover:underline font-bold"
                  >
                    Remove
                  </button>
                </div>
              );
            }

            const inStock = product.stock > 0;

            return (
              <div
                key={product.id}
                className="rounded-xl border border-stone-200/80 bg-[#FAFAF8] hover:bg-white hover:border-rose-200 transition-all flex flex-col justify-between overflow-hidden shadow-2xs group"
              >
                <div>
                  <div className="relative aspect-16/9 bg-stone-100 overflow-hidden border-b border-stone-200/60">
                    {product.thumbnail ? (
                      <img
                        src={product.thumbnail}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-400">
                        <Layers className="w-8 h-8" />
                      </div>
                    )}

                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-stone-800 text-white shadow-xs">
                      Shop Component
                    </span>

                    <button
                      type="button"
                      onClick={() => removeFromWishlist('product', product.id)}
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/90 hover:bg-rose-50 text-rose-600 hover:text-rose-700 shadow-xs cursor-pointer transition-colors"
                      title="Remove from Wishlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-500">{product.categoryName || 'Component'}</span>
                      <span className="font-extrabold text-stone-900 text-sm">₹{product.price}</span>
                    </div>

                    <h4 className="font-bold text-stone-900 text-sm line-clamp-1 group-hover:text-[#111111] transition-colors">
                      {product.name}
                    </h4>

                    <div className="flex items-center gap-1.5">
                      {inStock ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          In Stock ({product.stock} available)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                          <AlertCircle className="w-3 h-3 text-amber-600" />
                          Out of Stock
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-2 border-t border-stone-200/60 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => navigate(`/products/${product.slug}`)}
                    className="text-xs font-bold text-[#111111] hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Component</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  {inStock && (
                    <button
                      type="button"
                      onClick={() => handleAddToCart(product)}
                      className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#262626] text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Add to Cart</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
};
