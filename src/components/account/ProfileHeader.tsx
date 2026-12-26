import React from 'react';
import { UserProfile } from '../../types';
import { ShieldCheck, LogOut } from 'lucide-react';
import { AccountTabKey } from './ProfileTabsNav';

interface ProfileHeaderProps {
  currentUser: { email?: string | null; uid: string };
  userProfile: UserProfile | null;
  isAdmin: boolean;
  ordersCount: number;
  certificatesCount: number;
  wishlistCount: number;
  cartCount: number;
  activeTab: AccountTabKey;
  onSelectTab: (tab: AccountTabKey) => void;
  onLogout: () => void;
  navigate: (path: string) => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  currentUser,
  userProfile,
  isAdmin,
  ordersCount,
  certificatesCount,
  wishlistCount,
  cartCount,
  activeTab,
  onSelectTab,
  onLogout,
  navigate,
}) => {
  const initial = userProfile?.name?.charAt(0).toUpperCase() || currentUser.email?.charAt(0).toUpperCase() || 'M';

  const metrics: Array<{ label: string; value: number; tab: AccountTabKey }> = [
    { label: 'Orders', value: ordersCount, tab: 'orders' },
    { label: 'Cart', value: cartCount, tab: 'cart' },
    { label: 'Certs', value: certificatesCount, tab: 'certificates' },
    { label: 'Saved', value: wishlistCount, tab: 'wishlist' },
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8E4] overflow-hidden">
      <div className="px-4 py-4 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#0B5D2A] text-white font-extrabold text-base flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-[#111814] truncate">
                {userProfile?.name || 'Maker'}
              </h1>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F5EC] text-[10px] font-bold text-[#0B5D2A] shrink-0">
                  Admin
                </span>
              )}
            </div>
            <p className="text-xs text-[#5A655E] truncate">{currentUser.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="h-9 px-3 rounded-xl text-xs font-bold text-[#0B5D2A] bg-[#E8F5EC] hover:bg-[#D5EEDD] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="h-9 px-3 rounded-xl text-xs font-bold text-[#DC2626] bg-[#FEE2E2]/70 hover:bg-[#FEE2E2] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 border-t border-[#E2E8E4] divide-x divide-[#E2E8E4] bg-[#F5F7F6]">
        {metrics.map((m) => {
          const isActive = activeTab === m.tab;
          return (
            <button
              key={m.label}
              type="button"
              onClick={() => onSelectTab(m.tab)}
              className={`h-14 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                isActive ? 'bg-white' : 'hover:bg-white/70'
              }`}
            >
              <span
                className={`text-sm sm:text-base font-extrabold tabular-nums leading-none ${
                  isActive ? 'text-[#0B5D2A]' : 'text-[#111814]'
                }`}
              >
                {m.value}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A655E] mt-1">
                {m.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
