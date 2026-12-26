import React from 'react';
import { Home, LayoutGrid, BookOpen, Package, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { buildAuthUrl, shouldHideMobileBottomNav } from '../../utils/storefront';

interface MobileBottomNavProps {
  currentPath: string;
  currentSearch?: string;
  navigate: (path: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentPath,
  currentSearch = '',
  navigate,
}) => {
  const { currentUser } = useAuth();

  if (shouldHideMobileBottomNav(currentPath)) {
    return null;
  }

  const isOrdersRoute =
    currentPath.startsWith('/account/orders') ||
    currentPath.startsWith('/orders/') ||
    currentPath.startsWith('/order/') ||
    (currentPath === '/account' && new URLSearchParams(currentSearch).get('tab') === 'orders');

  const tabs = [
    { label: 'Home', path: '/', icon: Home, active: currentPath === '/' },
    {
      label: 'Categories',
      path: '/shop',
      icon: LayoutGrid,
      active:
        currentPath.startsWith('/shop') ||
        currentPath.startsWith('/products') ||
        currentPath.startsWith('/product/') ||
        currentPath.startsWith('/projects'),
    },
    {
      label: 'Learn',
      path: '/learn',
      icon: BookOpen,
      active: currentPath.startsWith('/learn') || currentPath.startsWith('/lab/'),
    },
    {
      label: 'Orders',
      path: currentUser ? '/account?tab=orders' : buildAuthUrl('/login', '/account?tab=orders'),
      icon: Package,
      active: isOrdersRoute,
    },
    {
      label: 'Account',
      path: currentUser ? '/account' : '/login',
      icon: User,
      active:
        !isOrdersRoute &&
        (currentPath.startsWith('/account') || currentPath === '/login' || currentPath === '/signup'),
    },
  ];

  const activeIndex = tabs.findIndex((t) => t.active);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#E2E8E4] z-40 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(17,24,20,0.05)]"
    >
      <div className="relative grid grid-cols-5 items-center h-[60px]">
        {/* Sliding GPU translateX active indicator */}
        {activeIndex >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-1/5 flex justify-center transition-transform duration-200 ease-out will-change-transform"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          >
            <span className="w-8 h-[3px] rounded-b-full bg-[#0B5D2A]" />
          </div>
        )}

        {tabs.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => navigate(tab.path)}
            aria-current={tab.active ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center h-full gap-1 active:scale-[0.95] transition-transform duration-150 cursor-pointer min-w-0"
          >
            <tab.icon
              className={`w-[20px] h-[20px] transition-colors ${
                tab.active
                  ? 'stroke-[2.2] text-[#0B5D2A] fill-[#E8F5EC]'
                  : 'stroke-[1.7] text-[#5A655E]'
              }`}
            />
            <span
              className={`text-[10px] leading-none tracking-tight ${
                tab.active ? 'font-bold text-[#0B5D2A]' : 'font-medium text-[#5A655E]'
              }`}
            >
              {tab.label}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
};
