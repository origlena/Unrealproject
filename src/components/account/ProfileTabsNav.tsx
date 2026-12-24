import React from 'react';
import { LayoutDashboard, Package, Award, Heart, ShoppingCart, UserCog, Sparkles, GraduationCap } from 'lucide-react';
import { FEATURES } from '../../config/features';

export type AccountTabKey =
  | 'dashboard'
  | 'classrooms'
  | 'showcase'
  | 'orders'
  | 'certificates'
  | 'wishlist'
  | 'cart'
  | 'edit-profile';

interface ProfileTabsNavProps {
  activeTab: AccountTabKey;
  onSelectTab: (tab: AccountTabKey) => void;
  ordersCount: number;
  certificatesCount: number;
  wishlistCount: number;
  cartCount: number;
  showcasesCount?: number;
  classroomsCount?: number;
}

export const ProfileTabsNav: React.FC<ProfileTabsNavProps> = ({
  activeTab,
  onSelectTab,
  ordersCount,
  certificatesCount,
  wishlistCount,
  cartCount,
  showcasesCount = 0,
  classroomsCount = 0,
}) => {
  const allTabs = [
    { key: 'dashboard' as AccountTabKey, label: 'Hub', icon: LayoutDashboard, badge: null, enabled: true },
    { key: 'classrooms' as AccountTabKey, label: 'Classrooms', icon: GraduationCap, badge: classroomsCount, enabled: FEATURES.ENABLE_EDUCATOR_PORTAL },
    { key: 'showcase' as AccountTabKey, label: 'Portfolio', icon: Sparkles, badge: showcasesCount, enabled: FEATURES.ENABLE_MAKER_PROFILES },
    { key: 'orders' as AccountTabKey, label: 'Orders', icon: Package, badge: ordersCount, enabled: true },
    { key: 'certificates' as AccountTabKey, label: 'Certificates', icon: Award, badge: certificatesCount, enabled: true },
    { key: 'wishlist' as AccountTabKey, label: 'Wishlist', icon: Heart, badge: wishlistCount, enabled: true },
    { key: 'cart' as AccountTabKey, label: 'Cart', icon: ShoppingCart, badge: cartCount, enabled: true },
    { key: 'edit-profile' as AccountTabKey, label: 'Settings', icon: UserCog, badge: null, enabled: true },
  ];

  const tabs = allTabs.filter((t) => t.enabled);

  return (
    <div className="sticky top-14 z-30 bg-[#F7F7F5]/95 backdrop-blur-xs -mx-4 px-4 sm:mx-0 sm:px-0 py-1 border-b border-[#E4E4DF]">
      <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar" aria-label="Account sections">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              className={`relative h-10 px-3 inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 rounded-lg ${
                isActive
                  ? 'text-[#111111] bg-white border border-[#E4E4DF]'
                  : 'text-[#5C5C56] hover:text-[#111111] border border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#FF4D00]' : 'text-[#5C5C56]'}`} />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="text-[10px] font-mono font-bold text-[#5C5C56] bg-[#F4F4F1] border border-[#E4E4DF] px-1.5 rounded">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
