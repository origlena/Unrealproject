import React from 'react';
import { Home, Layers, BookOpen, ShoppingBag, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

interface MobileBottomNavProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentPath, navigate }) => {
  const { currentUser } = useAuth();
  const { itemCount } = useCart();

  const tabs = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'Projects', path: '/projects', icon: Layers },
    { label: 'Learn', path: '/learn', icon: BookOpen },
    { label: 'Shop', path: '/shop', icon: ShoppingBag, badge: itemCount },
    { label: 'Account', path: currentUser ? '/account' : '/login', icon: User },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-[#E4E4DF] z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="flex justify-around items-center h-14 px-1">
        {tabs.map((tab) => {
          const isActive =
            tab.path === '/'
              ? currentPath === '/'
              : currentPath.startsWith(tab.path) && (tab.path !== '/login' || currentPath === '/login');

          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => navigate(tab.path)}
              className={`relative flex flex-col items-center justify-center w-full h-full gap-0.5 transition-colors cursor-pointer ${
                isActive ? 'text-[#111111]' : 'text-[#5C5C56] hover:text-[#111111]'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-4 right-4 h-[2px] bg-[#FF4D00]" />
              )}

              <div className="relative">
                <tab.icon
                  className={`w-[18px] h-[18px] ${
                    isActive ? 'stroke-[2.2] text-[#111111]' : 'stroke-[1.7]'
                  }`}
                />
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-[#FF4D00] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] tracking-tight ${isActive ? 'font-bold text-[#111111]' : 'font-medium text-[#5C5C56]'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
