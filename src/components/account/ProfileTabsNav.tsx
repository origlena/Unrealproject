import React from 'react';
import {
  LayoutDashboard,
  Package,
  Cpu,
  MapPin,
  Heart,
  Award,
  ShoppingCart,
  UserCog,
  Bell,
} from 'lucide-react';

export type AccountTabKey =
  | 'dashboard'
  | 'orders'
  | 'labs'
  | 'addresses'
  | 'certificates'
  | 'wishlist'
  | 'notifications'
  | 'cart'
  | 'edit-profile';

interface ProfileTabsNavProps {
  activeTab: AccountTabKey;
  onSelectTab: (tab: AccountTabKey) => void;
  ordersCount: number;
  certificatesCount: number;
  wishlistCount: number;
  cartCount: number;
}

export const ProfileTabsNav: React.FC<ProfileTabsNavProps> = ({
  activeTab,
  onSelectTab,
  ordersCount,
  certificatesCount,
  wishlistCount,
  cartCount,
}) => {
  const tabs = [
    { key: 'dashboard' as AccountTabKey, label: 'Overview', icon: LayoutDashboard, badge: null },
    { key: 'orders' as AccountTabKey, label: 'Orders', icon: Package, badge: ordersCount },
    { key: 'labs' as AccountTabKey, label: 'Digital Labs', icon: Cpu, badge: null },
    { key: 'addresses' as AccountTabKey, label: 'Addresses', icon: MapPin, badge: null },
    { key: 'wishlist' as AccountTabKey, label: 'Wishlist', icon: Heart, badge: wishlistCount },
    { key: 'notifications' as AccountTabKey, label: 'Notifications', icon: Bell, badge: null },
    { key: 'certificates' as AccountTabKey, label: 'Certificates', icon: Award, badge: certificatesCount },
    { key: 'cart' as AccountTabKey, label: 'Cart', icon: ShoppingCart, badge: cartCount },
    { key: 'edit-profile' as AccountTabKey, label: 'Profile & Security', icon: UserCog, badge: null },
  ];

  return (
    <div className="bg-[#F7FAF6]/95 py-1 border-b border-[#E1EAE1]">
      <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" aria-label="Account sections">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 rounded-full border ${
                isActive
                  ? 'text-white bg-[#0D5C23] border-[#0D5C23]'
                  : 'text-[#5B6B60] bg-white border-[#E1EAE1] hover:text-[#0D5C23] hover:border-[#0D5C23]/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#EEF4EE] text-[#111C15]'
                  }`}
                >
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
