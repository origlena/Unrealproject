import React from 'react';
import { Home, Layers, Cpu, BookOpen, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { shouldHideMobileBottomNav } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { usePartCompare } from '../../utils/partCompareStore';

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
  const { ids: compareIds } = usePartCompare();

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

  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.active)
  );
  const hasActive = tabs.some((tab) => tab.active);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] shadow-[0_-6px_20px_-8px_rgba(15,23,42,0.12)] z-40 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="relative grid grid-cols-5 items-center h-[62px] px-1">
        {hasActive && (
          <div
            aria-hidden="true"
            className="absolute top-0 left-1 h-[3px] rounded-b-full bg-[#2563EB] transition-transform duration-250 ease-out"
            style={{
              width: 'calc(20% - 1.6px)',
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />
        )}
        {tabs.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => navigate(tab.path)}
            {...getPrefetchHandlers(tab.path)}
            aria-current={tab.active ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center h-full gap-1 active:scale-[0.94] transition-transform duration-150 cursor-pointer min-w-0 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-[-4px] rounded-xl"
          >
            <span
              className={`relative flex items-center justify-center px-3.5 py-1 rounded-xl transition-colors duration-200 ${
                tab.active ? 'bg-[#EFF6FF]' : 'bg-transparent'
              }`}
            >
              <tab.icon
                className={`w-[19px] h-[19px] transition-colors ${
                  tab.active
                    ? 'stroke-[2.25] text-[#2563EB]'
                    : 'stroke-[1.75] text-[#475569]'
                }`}
              />
              {tab.label === 'Parts' && compareIds.length > 0 && (
                <span
                  aria-label={`${compareIds.length} parts selected to compare`}
                  className="absolute top-0.5 right-2 w-2 h-2 rounded-full bg-[#2563EB] ring-2 ring-white"
                />
              )}
            </span>
            <span
              className={`text-[10px] leading-none tracking-tight ${
                tab.active ? 'font-bold text-[#2563EB]' : 'font-semibold text-[#475569]'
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
