import React from 'react';
import { MessageCircle } from 'lucide-react';
import { getWhatsAppHref } from '../../config/brand';
import { useCart } from '../../context/CartContext';
import {
  shouldHideMobileBottomNav,
  shouldShowMiniCart,
  shouldShowWhatsAppFab,
} from '../../utils/storefront';

interface WhatsAppFabProps {
  currentPath: string;
  navigate: (path: string) => void;
}

const DEFAULT_WHATSAPP_MESSAGE =
  'Hi CraftoLearn! I need help choosing a DIY STEM hardware kit.';

export const WhatsAppFab: React.FC<WhatsAppFabProps> = ({ currentPath, navigate }) => {
  const { itemCount } = useCart();

  if (!shouldShowWhatsAppFab(currentPath)) {
    return null;
  }

  const href = getWhatsAppHref(DEFAULT_WHATSAPP_MESSAGE);
  const normalizedPath = (currentPath || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const isProductDetail =
    normalizedPath.startsWith('/products/') || normalizedPath.startsWith('/product/');
  const hasBottomNav = !shouldHideMobileBottomNav(currentPath);
  const hasMiniCartBar = itemCount > 0 && shouldShowMiniCart(currentPath);
  const mobileBottomClass = isProductDetail
    ? 'bottom-[140px]'
    : hasMiniCartBar
    ? 'bottom-[142px]'
    : hasBottomNav
    ? 'bottom-[76px]'
    : 'bottom-5';

  const fabClasses =
    `fixed z-40 ${mobileBottomClass} right-4 md:bottom-6 md:right-6 w-12 h-12 rounded-full bg-[#0D5C23] hover:bg-[#084218] text-white shadow-[0_8px_24px_rgba(11,93,42,0.32)] flex items-center justify-center transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C23] cursor-pointer`;

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with CraftoLearn on WhatsApp"
        title="WhatsApp Support"
        className={fabClasses}
      >
        <MessageCircle className="w-5 h-5" />
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => navigate('/contact')}
      aria-label="Contact CraftoLearn Support"
      title="Support"
      className={fabClasses}
    >
      <MessageCircle className="w-5 h-5" />
    </button>
  );
};
