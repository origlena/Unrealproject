import React from 'react';
import { Home, Layers, Cpu, BookOpen, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { shouldHideMobileBottomNav } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';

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

  const searchTab = new URLSearchParams(currentSearch).get('tab');

  const isKitsRoute =
    currentPath.startsWith('/kits') ||
    currentPath.startsWith('/projects') ||
    (currentPath === '/shop' && searchTab !== 'parts');

  const isPartsRoute =
    currentPath.startsWith('/parts') ||
    currentPath.startsWith('/products') ||
    currentPath.startsWith('/product/') ||
    (currentPath === '/shop' && searchTab === 'parts');

  const tabs = [
    { label: 'Home', path: '/', icon: Home, active: currentPath === '/' },
    {
      label: 'Kits',
      path: '/kits',
      icon: Layers,
      active: isKitsRoute,
    },
    {
      label: 'Parts',
      path: '/parts',
      icon: Cpu,
      active: isPartsRoute,
    },
    {
      label: 'Learn',
      path: '/learn',
      icon: BookOpen,
      active: currentPath.startsWith('/learn') || currentPath.startsWith('/lab/'),
    },
    {
      label: 'Account',
      path: currentUser ? '/account' : '/login',
      icon: User,
      active:
        currentPath.startsWith('/account') ||
        currentPath === '/login' ||
        currentPath === '/signup',
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#E1EAE1] shadow-[0_-4px_16px_-4px_rgba(13,92,35,0.06)] z-40 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="relative grid grid-cols-5 items-center h-[64px] px-1">
        {tabs.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => navigate(tab.path)}
            {...getPrefetchHandlers(tab.path)}
            aria-current={tab.active ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center h-full gap-1 active:scale-[0.95] transition-transform duration-150 cursor-pointer min-w-0"
          >
            <span
              className={`flex items-center justify-center px-3.5 py-1 rounded-full transition-colors duration-200 ${
                tab.active ? 'bg-[#E3F4E0]' : 'bg-transparent'
              }`}
            >
              <tab.icon
                className={`w-[19px] h-[19px] transition-colors ${
                  tab.active
                    ? 'stroke-[2.25] text-[#0D5C23]'
                    : 'stroke-[1.7] text-[#5B6B60]'
                }`}
              />
            </span>
            <span
              className={`text-[10px] leading-none tracking-tight ${
                tab.active ? 'font-bold text-[#0D5C23]' : 'font-medium text-[#5B6B60]'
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
