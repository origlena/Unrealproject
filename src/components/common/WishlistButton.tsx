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
        className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shadow-botanical ${
          isSaved
            ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#F8C9C9] hover:bg-[#fbd5d5]'
            : 'bg-white/95 hover:bg-white text-[#0F172A] border border-[#E5E7EB] hover:text-[#DC2626]'
        } ${className}`}
      >
        <Heart
          className={`${sizeClass} ${
            isSaved ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#334155]'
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
        className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
          isSaved
            ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#F8C9C9] hover:bg-[#fbd5d5] shadow-botanical'
            : 'bg-white border border-[#E5E7EB] text-[#0F172A] hover:border-[#F8C9C9] hover:text-[#DC2626] hover:bg-[#FEF2F2] shadow-botanical'
        } ${className}`}
      >
        <Heart
          className={`${sizeClass} ${
            isSaved ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#334155]'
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
      className={`p-2 rounded-full backdrop-blur-xs transition-all cursor-pointer flex items-center justify-center shadow-[0_2px_8px_rgba(15, 23, 42,0.1)] ${
        isSaved
          ? 'bg-white text-[#DC2626] border border-[#F8C9C9] hover:bg-[#FEF2F2]'
          : 'bg-white/95 hover:bg-white text-[#334155] hover:text-[#DC2626] border border-[#E5E7EB] hover:border-[#F8C9C9]'
      } ${className}`}
    >
      <Heart
        className={`${sizeClass} ${
          isSaved ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#334155]'
        } ${isAnimating ? 'scale-125' : ''} transition-transform`}
      />
    </button>
  );
};
