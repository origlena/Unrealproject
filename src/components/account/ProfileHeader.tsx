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
    <div className="bg-white rounded-xl border border-[#E4E4DF] overflow-hidden">
      {/* Compact Profile Strip */}
      <div className="px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#111111] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-[#111111] truncate">
                {userProfile?.name || 'Maker'}
              </h1>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F4F4F1] border border-[#E4E4DF] text-[10px] font-mono font-semibold text-[#111111] shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D00]" />
                  Admin
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-[#5C5C56] truncate">
              {currentUser.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold text-[#111111] bg-[#F4F4F1] border border-[#E4E4DF] hover:border-[#C8C8C0] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF4D00]" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold text-[#5C5C56] hover:text-rose-600 bg-white border border-[#E4E4DF] hover:border-rose-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Single-Row Horizontal Metrics Bar (~56px) */}
      <div className="grid grid-cols-4 border-t border-[#E4E4DF] divide-x divide-[#E4E4DF] bg-[#F7F7F5]">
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
              <span className={`text-sm sm:text-base font-mono font-bold tabular-nums leading-none ${isActive ? 'text-[#FF4D00]' : 'text-[#111111]'}`}>
                {m.value}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5C5C56] mt-1">
                {m.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
