import React, { useState } from 'react';
import { Heart } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';

interface WishlistButtonProps {
  type: 'project' | 'product';
  id: string;
  variant?: 'icon' | 'pill' | 'button';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  itemTitle?: string;
}

export const WishlistButton: React.FC<WishlistButtonProps> = ({
  type,
  id,
  variant = 'icon',
  size = 'md',
  className = '',
  itemTitle = 'Item',
}) => {
  const { isInWishlist, toggleWishlist } = useWishlist();
  const [isAnimating, setIsAnimating] = useState(false);
  const isSaved = isInWishlist(type, id);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsAnimating(true);
    await toggleWishlist(type, id);
    setTimeout(() => setIsAnimating(false), 400);
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  const sizeClass = iconSizes[size];

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label={isSaved ? `Remove ${itemTitle} from Wishlist` : `Save ${itemTitle} to Wishlist`}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shadow-2xs ${
          isSaved
            ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            : 'bg-white/90 hover:bg-white text-stone-700 border border-stone-200 hover:text-rose-600'
        } ${className}`}
      >
        <Heart
          className={`${sizeClass} ${
            isSaved ? 'fill-rose-600 text-rose-600' : 'text-stone-500'
          } ${isAnimating ? 'scale-125' : ''} transition-transform`}
        />
        <span>{isSaved ? 'Saved' : 'Save for Later'}</span>
      </button>
    );
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label={isSaved ? `Remove ${itemTitle} from Wishlist` : `Save ${itemTitle} to Wishlist`}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
          isSaved
            ? 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 shadow-xs'
            : 'bg-white border border-stone-200 text-stone-700 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50/50 shadow-2xs'
        } ${className}`}
      >
        <Heart
          className={`${sizeClass} ${
            isSaved ? 'fill-rose-600 text-rose-600' : 'text-stone-500'
          } ${isAnimating ? 'scale-125' : ''} transition-transform`}
        />
        <span>{isSaved ? 'Saved in Wishlist' : 'Add to Wishlist'}</span>
      </button>
    );
  }

  // Default 'icon' mode (used on cards and compact overlays)
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isSaved ? `Remove ${itemTitle} from Wishlist` : `Save ${itemTitle} to Wishlist`}
      title={isSaved ? 'Remove from Wishlist' : 'Save to Wishlist'}
      className={`p-2 rounded-full backdrop-blur-xs transition-all cursor-pointer flex items-center justify-center shadow-xs ${
        isSaved
          ? 'bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 ring-1 ring-rose-300'
          : 'bg-white/90 hover:bg-white text-stone-600 hover:text-rose-600 border border-stone-200/80 hover:border-rose-300'
      } ${className}`}
    >
      <Heart
        className={`${sizeClass} ${
          isSaved ? 'fill-rose-600 text-rose-600' : 'text-stone-600'
        } ${isAnimating ? 'scale-125' : ''} transition-transform`}
      />
    </button>
  );
};
