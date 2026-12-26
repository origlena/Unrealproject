import React from 'react';
import { Home, Layers, BookOpen, ShoppingBag, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { shouldHideMobileBottomNav } from '../../utils/storefront';

interface MobileBottomNavProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentPath, navigate }) => {
  const { currentUser } = useAuth();
  const { itemCount } = useCart();

  if (shouldHideMobileBottomNav(currentPath)) {
    return null;
  }

  const tabs = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'Projects', path: '/projects', icon: Layers },
    { label: 'Learn', path: '/learn', icon: BookOpen },
    { label: 'Shop', path: '/shop', icon: ShoppingBag, badge: itemCount },
    { label: 'Account', path: currentUser ? '/account' : '/login', icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] z-40 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.04)]"
    >
      <div className="flex justify-around items-center h-[60px] px-1.5">
        {tabs.map((tab) => {
          const isActive =
            tab.path === '/'
              ? currentPath === '/'
              : tab.path === '/shop'
              ? currentPath.startsWith('/shop') || currentPath.startsWith('/products') || currentPath.startsWith('/product/')
              : tab.path === '/login'
              ? currentPath === '/login' || currentPath === '/signup'
              : currentPath.startsWith(tab.path);

          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => navigate(tab.path)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center flex-1 h-full gap-0.5 transition-colors cursor-pointer min-w-[56px]"
            >
              <div
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                  isActive ? 'bg-[#EFF6FF]' : 'bg-transparent'
                }`}
              >
                <tab.icon
                  className={`w-[18px] h-[18px] transition-colors ${
                    isActive ? 'stroke-[2.2] text-[#1D4ED8]' : 'stroke-[1.7] text-[#64748B]'
                  }`}
                />
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span className="absolute -top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-none tracking-tight ${
                  isActive ? 'font-bold text-[#1D4ED8]' : 'font-medium text-[#64748B]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
