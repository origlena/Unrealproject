import React, { memo, useState } from 'react';
import { Product } from '../../types';
import { Minus, Package, Plus, ShoppingCart } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';

interface ProductCardProps {
  product: Product;
  onView: (slug: string) => void;
  badgeOverride?: 'TRENDING' | 'NEW' | null;
}

export const ProductCard: React.FC<ProductCardProps> = memo(({
  product,
  onView,
  badgeOverride,
}) => {
  const { items, addToCart, updateQuantity } = useCart();
  const [imgError, setImgError] = useState(false);

  const discountPercent = computeDiscountPercent(product.price, product.compareAtPrice);
  const hasDiscount = discountPercent > 0;
  const maxStock = Math.max(0, Math.floor(product.stock || 0));
  const isOutOfStock = maxStock <= 0;
  const cartItem = items.find((i) => i.product.id === product.id);
  const currentQty = cartItem?.quantity || 0;

  const topBadge = isOutOfStock
    ? { label: 'Out of Stock', className: 'bg-[#FDE6E6] text-[#C81E1E]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#FDE6E6] text-[#C81E1E]' }
    : badgeOverride === 'TRENDING'
    ? { label: 'Bestseller', className: 'bg-[#FEF3C7] text-[#B45309]' }
    : badgeOverride === 'NEW'
    ? { label: 'New', className: 'bg-[#E2F7D6] text-[#15803D]' }
    : null;

  const subtitleText =
    product.shortDescription || product.categoryName || product.difficulty || 'Tested electronics hardware';

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    addToCart(product, 1);
  };

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentQty <= 0) return;
    updateQuantity(product.id, currentQty - 1);
  };

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentQty >= maxStock) return;
    updateQuantity(product.id, currentQty + 1);
  };

  return (
    <article
      id={`product-card-${product.id}`}
      onClick={() => onView(product.slug)}
      {...getPrefetchHandlers(`/product/${product.slug}`, product.thumbnail)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E1EAE1] shadow-botanical hover:shadow-botanical-hover hover:border-[#0D5C23]/30 hover:-translate-y-0.5 transition-[border-color,box-shadow,transform] duration-200 overflow-hidden cursor-pointer h-full will-change-transform"
    >
      {/* Clean 4:3 Product Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F5F8F4] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={
              product.productType === 'part' || product.product_type === 'part'
                ? `${product.name} — Buy Electronic Components Online India | CraftoLearn`
                : `${product.name} — CraftoLearn DIY Electronics Kit India`
            }
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E1EAE1] flex items-center justify-center text-[#0D5C23] shadow-2xs">
              <Package className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A998E]">
              {product.categoryName || 'Hardware'}
            </span>
          </div>
        )}

        {topBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-tight ${topBadge.className}`}
          >
            {topBadge.label}
          </span>
        )}

        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={product.name}
            size="sm"
          />
        </div>
      </div>

      {/* Clean Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#111C15] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0D5C23] transition-colors">
          {product.name}
        </h3>

        <p className="text-[11px] text-[#5B6B60] line-clamp-1">
          {subtitleText}
        </p>

        <div className="pt-2.5 mt-auto flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            <span className="text-sm sm:text-[15px] font-mono font-extrabold text-[#0E6624] tabular-nums leading-none">
              {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && product.compareAtPrice && (
              <span className="text-[11px] font-mono text-[#8A998E] line-through tabular-nums leading-none">
                {product.currency || '₹'}{product.compareAtPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <div className="shrink-0">
            {currentQty > 0 ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center h-9 rounded-xl bg-[#0D5C23] text-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label={`Decrease quantity of ${product.name}`}
                  className="w-7 h-9 flex items-center justify-center hover:bg-[#084218] active:scale-95 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-5 text-center text-xs font-mono font-bold tabular-nums select-none">
                  {currentQty}
                </span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  disabled={currentQty >= maxStock}
                  aria-label={`Increase quantity of ${product.name}`}
                  className="w-7 h-9 flex items-center justify-center hover:bg-[#084218] disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                id={`add-to-cart-btn-${product.id}`}
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                aria-label={isOutOfStock ? `${product.name} is out of stock` : `Add ${product.name} to cart`}
                title={isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
                className={`h-9 min-w-[36px] px-2.5 rounded-xl text-xs font-bold transition-[background-color,transform] duration-150 inline-flex items-center justify-center whitespace-nowrap ${
                  isOutOfStock
                    ? 'bg-[#EEF4EE] text-[#8A998E] cursor-not-allowed'
                    : 'bg-[#0D5C23] hover:bg-[#084218] text-white active:scale-[0.95] cursor-pointer'
                }`}
              >
                {isOutOfStock ? (
                  <span className="text-[10px]">Sold</span>
                ) : (
                  <ShoppingCart className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

ProductCard.displayName = 'ProductCard';
