import React from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  BookOpen,
  Ticket,
  Bell,
  MessageSquare,
  Users,
  ExternalLink,
  X,
} from 'lucide-react';
import { Logo } from '../common/Logo';

export type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'users'
  | 'catalog'
  | 'learning'
  | 'storefront'
  | 'notifications'
  | 'community-ops';

interface AdminSidebarProps {
  currentTab: AdminTab;
  setTab: (tab: AdminTab) => void;
  navigate: (path: string) => void;
  pendingOrdersCount?: number;
  lowStockCount?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentTab,
  setTab,
  navigate,
  pendingOrdersCount = 0,
  lowStockCount = 0,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: 'amber' | 'green';
  }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Orders',
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
      badgeTone: 'amber',
    },
    { id: 'users', label: 'Users', icon: Users },
    {
      id: 'catalog',
      label: 'Catalog',
      icon: Package,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
      badgeTone: 'amber',
    },
    { id: 'learning', label: 'Digital Labs', icon: BookOpen },
    { id: 'storefront', label: 'Storefront & Coupons', icon: Ticket },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'community-ops', label: 'Feedback & Certificates', icon: MessageSquare },
  ];

  const handleSelect = (id: AdminTab) => {
    setTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-white border border-[#E5E7EB] rounded-2xl p-4">
      <div className="space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5E7EB]">
          <div className="space-y-1">
            <Logo variant="horizontal" size="sm" onClick={() => navigate('/')} />
            <span className="inline-block px-2 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[10px] font-bold uppercase tracking-wider">
              CraftoLearn Admin
            </span>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-[#334155] hover:bg-[#F7F8FA] cursor-pointer"
              aria-label="Close admin menu"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 7 Clean Merchant Ops Tabs */}
        <nav className="space-y-1" aria-label="Admin sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : item.badgeTone === 'amber'
                        ? 'bg-[#FFFBEB] text-[#92400E]'
                        : 'bg-[#EFF6FF] text-[#2563EB]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-6 border-t border-[#E5E7EB]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full h-9 flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EFF6FF] text-xs font-bold text-[#0F172A] hover:text-[#2563EB] transition-colors cursor-pointer"
        >
          <span>View Store</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 sticky top-20">{sidebarContent}</aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-[70] flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full p-3 bg-[#F7F8FA]">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
