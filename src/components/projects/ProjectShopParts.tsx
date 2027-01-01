import React, { useEffect, useState } from 'react';
import { ShoppingBag, CheckCircle2, AlertCircle, ArrowRight, Layers, PackageCheck, ShoppingCart } from 'lucide-react';
import { Project, Product, MappedComponentPart } from '../../types';
import { productService } from '../../services/productService';
import { projectShopIntegrationService } from '../../services/projectShopIntegrationService';
import { useCart } from '../../context/CartContext';

interface ProjectShopPartsProps {
  project: Project;
  navigate: (path: string) => void;
}

export const ProjectShopParts: React.FC<ProjectShopPartsProps> = ({ project, navigate }) => {
  const { addToCart } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [addedSuccessMsg, setAddedSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadProducts = async () => {
      try {
        const published = await productService.getPublishedProducts();
        if (isMounted) {
          setProducts(published || []);
        }
      } catch (e) {
        console.error('Error fetching products for BOM mapping:', e);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadProducts();
    return () => {
      isMounted = false;
    };
  }, []);

  const mappedParts: MappedComponentPart[] = projectShopIntegrationService.getProjectMappedComponents(
    project,
    products
  );

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-stone-200/80 p-6 space-y-4 skeleton-shimmer">
        <div className="h-6 bg-stone-200 rounded w-1/3"></div>
        <div className="h-4 bg-stone-100 rounded w-2/3"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div className="h-24 bg-stone-100 rounded-xl"></div>
          <div className="h-24 bg-stone-100 rounded-xl"></div>
        </div>
      </div>
    );
  }

  if (mappedParts.length === 0) {
    return null;
  }

  const availableParts = mappedParts.filter((p) => p.matchedProduct && p.matchedProduct.stock > 0);
  const availableCount = availableParts.length;

  const handleAddAllAvailable = () => {
    let addedCount = 0;
    availableParts.forEach((part) => {
      if (part.matchedProduct) {
        const qty = typeof part.quantity === 'number' ? Math.max(1, part.quantity) : 1;
        addToCart(part.matchedProduct, qty);
        addedCount++;
      }
    });

    if (addedCount > 0) {
      setAddedSuccessMsg(`Added ${addedCount} available component${addedCount > 1 ? 's' : ''} to your cart!`);
      setTimeout(() => setAddedSuccessMsg(null), 4000);
    }
  };

  const handleAddSingle = (part: MappedComponentPart) => {
    if (!part.matchedProduct || part.matchedProduct.stock <= 0) return;
    const qty = typeof part.quantity === 'number' ? Math.max(1, part.quantity) : 1;
    const res = addToCart(part.matchedProduct, qty);
    if (res.success) {
      setAddedSuccessMsg(`Added ${part.matchedProduct.name} to cart.`);
      setTimeout(() => setAddedSuccessMsg(null), 3000);
    }
  };

  return (
    <div id="project-components-shop" className="bg-white rounded-xl border border-stone-200/90 p-6 sm:p-8 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-100">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#F1F5F9] border border-[#C6E6D0] text-[#0F172A] text-xs font-bold uppercase tracking-wider mb-2">
            <Layers className="w-3.5 h-3.5 text-teal-600" />
            Hardware BOM & Shop Availability
          </div>
          <h3 className="text-xl font-bold text-stone-900">Components & Spare Parts</h3>
          <p className="text-stone-600 text-xs sm:text-sm mt-1">
            Build with official CraftoLearn hardware. Source spare parts individually or get the full pre-packed kit.
          </p>
        </div>

        {availableCount > 0 && (
          <button
            type="button"
            onClick={handleAddAllAvailable}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-all shadow-xs cursor-pointer active:scale-98 shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Add Available Parts ({availableCount})</span>
          </button>
        )}
      </div>

      {/* Success Notification */}
      {addedSuccessMsg && (
        <div className="mt-4 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{addedSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="underline font-bold text-emerald-900 hover:text-emerald-950 ml-3 shrink-0 cursor-pointer"
          >
            View Cart &rarr;
          </button>
        </div>
      )}

      {/* Parts List Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-6">
        {mappedParts.map((part, idx) => {
          const product = part.matchedProduct;
          const inStock = product && product.stock > 0;

          return (
            <div
              key={idx}
              className="p-4 rounded-xl border border-stone-200/70 bg-[#FAFAF8] hover:bg-white hover:border-[#E5E7EB] transition-all flex flex-col justify-between gap-3 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {product?.thumbnail ? (
                    <img
                      src={product.thumbnail}
                      alt={part.componentName}
                      width={48}
                      height={48}
                      className="w-12 h-12 rounded-lg object-cover border border-stone-200 shrink-0 bg-white"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shrink-0">
                      <Layers className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-stone-900 truncate">
                        {part.componentName}
                      </span>
                      {part.quantity && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-stone-200 text-stone-700">
                          Qty: {part.quantity}
                        </span>
                      )}
                    </div>

                    {product ? (
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">
                        Shop: <span className="font-medium text-stone-700">{product.name}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Included in standard complete project kit
                      </p>
                    )}
                  </div>
                </div>

                {/* Stock Tag */}
                <div className="shrink-0 text-right">
                  {product ? (
                    inStock ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100/80 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        In Stock (₹{product.price})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100/80 text-amber-800 border border-amber-200">
                        <AlertCircle className="w-3 h-3 text-amber-600" />
                        Out of Stock
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                      <PackageCheck className="w-3 h-3 text-stone-500" />
                      Kit Pre-packed
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              {product && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-200/50 text-xs">
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${product.slug}`)}
                    className="text-stone-600 hover:text-[#0F172A] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>View Component Details</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>

                  {inStock && (
                    <button
                      type="button"
                      onClick={() => handleAddSingle(part)}
                      className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-teal-100 text-[#0F172A] border border-[#E5E7EB] font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-3 h-3 text-[#0F172A]" />
                      <span>Add Part</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Info Notice */}
      <div className="mt-6 p-4 rounded-xl bg-stone-50 border border-stone-200/80 flex items-start gap-3">
        <PackageCheck className="w-4 h-4 text-[#0F172A] shrink-0 mt-0.5" />
        <p className="text-xs text-stone-600 leading-relaxed">
          <strong className="text-stone-800">Pro Tip:</strong> All CraftoLearn full kits include every sensor, microcontroller, wire set, and tested circuit board required for 100% completion. You can also purchase single components if you need replacements.
        </p>
      </div>
    </div>
  );
};
