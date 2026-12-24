import React, { useState } from 'react';
import { Product } from '../../types';
import { ShoppingBag, Check, Package } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { WishlistButton } from '../common/WishlistButton';

interface ProductCardProps {
  product: Product;
  onView: (slug: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onView }) => {
  const { addToCart } = useCart();
  const [added, setAdded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const hasDiscount = product.compareAtPrice && product.compareAtPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round(((product.compareAtPrice! - product.price) / product.compareAtPrice!) * 100)
    : 0;

  const isOutOfStock = product.stock <= 0;
  const isLowStock = product.stock > 0 && product.stock <= 5;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    const res = addToCart(product, 1);
    if (res.success) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1600);
    }
  };

  return (
    <article
      id={`product-card-${product.id}`}
      onClick={() => onView(product.slug)}
      className="group flex flex-col bg-white rounded-xl border border-[#E4E4DF] hover:border-[#C8C8C0] transition-colors overflow-hidden cursor-pointer h-full"
    >
      {/* Media */}
      <div className="relative aspect-[4/3] w-full border-b border-[#E4E4DF] overflow-hidden technical-grid">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={product.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2">
            <div className="w-10 h-10 rounded-lg bg-white border border-[#E4E4DF] flex items-center justify-center text-[#5C5C56]">
              <Package className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#5C5C56]">
              {product.categoryName || 'HARDWARE PART'}
            </span>
          </div>
        )}

        {/* Top-Right Wishlist */}
        <div className="absolute top-2.5 right-2.5 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={product.name}
            size="sm"
            className="bg-white/95 border border-[#E4E4DF]"
          />
        </div>

        {/* Bottom-Left Spec / Discount */}
        {(hasDiscount || product.difficulty) && (
          <div className="absolute bottom-2.5 left-2.5 z-10 px-2 py-1 bg-[#111111]/80 backdrop-blur-xs text-white text-[10px] font-mono font-semibold tracking-wider rounded-md">
            {hasDiscount ? `-${discountPercent}%` : String(product.difficulty).toUpperCase()}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-4 gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#5C5C56] truncate">
            {product.categoryName || 'COMPONENT'}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#5C5C56] shrink-0">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            {isOutOfStock ? 'Out' : isLowStock ? `${product.stock} left` : 'In stock'}
          </span>
        </div>

        <h3 className="text-[15px] font-bold text-[#111111] leading-snug line-clamp-2 group-hover:text-[#FF4D00] transition-colors">
          {product.name}
        </h3>

        <p className="text-xs text-[#5C5C56] line-clamp-1 leading-relaxed">
          {product.shortDescription || product.description}
        </p>

        {/* Bottom Price & Action */}
        <div className="pt-3 mt-auto border-t border-[#E4E4DF] flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-base font-mono font-bold text-[#111111] tabular-nums">
              {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-[11px] font-mono text-[#5C5C56] line-through tabular-nums">
                {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <button
            type="button"
            id={`add-to-cart-btn-${product.id}`}
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className={`h-9 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0 ${
              isOutOfStock
                ? 'bg-[#F4F4F1] text-[#5C5C56] border border-[#E4E4DF] cursor-not-allowed'
                : added
                ? 'bg-[#FF4D00] text-white cursor-pointer'
                : 'bg-[#111111] hover:bg-[#262626] text-white cursor-pointer'
            }`}
          >
            {added ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Added
              </>
            ) : isOutOfStock ? (
              'Sold Out'
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" />
                Add
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
