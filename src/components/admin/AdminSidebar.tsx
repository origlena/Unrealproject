import React from 'react';
import {
  LayoutDashboard,
  Package,
  Layers,
  BookOpen,
  ShoppingBag,
  Boxes,
  HelpCircle,
  ArrowLeft,
  ShieldCheck,
  Ticket,
  MessageSquare,
  Award,
  Sparkles,
  GraduationCap,
} from 'lucide-react';
import { Logo } from '../common/Logo';

export type AdminTab =
  | 'dashboard'
  | 'analytics'
  | 'projects'
  | 'learning'
  | 'products'
  | 'orders'
  | 'inventory'
  | 'categories'
  | 'coupons'
  | 'certificates'
  | 'feedback'
  | 'community'
  | 'classrooms'
  | 'content'
  | 'seo';

interface AdminSidebarProps {
  currentTab: AdminTab;
  setTab: (tab: AdminTab) => void;
  navigate: (path: string) => void;
  pendingOrdersCount?: number;
  lowStockCount?: number;
}

interface NavSection {
  title: string;
  items: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeColor?: 'rose' | 'amber' | 'emerald';
  }[];
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentTab,
  setTab,
  navigate,
  pendingOrdersCount = 0,
  lowStockCount = 0,
}) => {
  const sections: NavSection[] = [
    {
      title: 'Commerce & Catalog',
      items: [
        { id: 'dashboard', label: 'Analytics & Overview', icon: LayoutDashboard },
        { id: 'projects', label: 'Projects (Full Kits)', icon: Boxes },
        { id: 'products', label: 'Shop (Parts & Kits)', icon: Package },
        {
          id: 'orders',
          label: 'Orders & Shipments',
          icon: ShoppingBag,
          badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
          badgeColor: 'rose',
        },
        {
          id: 'inventory',
          label: 'Inventory Control',
          icon: Layers,
          badge: lowStockCount > 0 ? lowStockCount : undefined,
          badgeColor: 'amber',
        },
      ],
    },
    {
      title: 'Lab & Education',
      items: [
        { id: 'learning', label: 'Learn Hub & Guides', icon: BookOpen },
        { id: 'classrooms', label: 'Classrooms & Batches', icon: GraduationCap },
        { id: 'community', label: 'Community Showcases', icon: Sparkles },
        { id: 'certificates', label: 'Certificate Settings', icon: Award },
        { id: 'feedback', label: 'Submissions & Feedback', icon: MessageSquare },
      ],
    },
    {
      title: 'Store Settings',
      items: [
        { id: 'categories', label: 'Categories & Tags', icon: Layers },
        { id: 'coupons', label: 'Discount Coupons', icon: Ticket },
        { id: 'content', label: 'Hero Banners & FAQs', icon: HelpCircle },
        { id: 'seo', label: 'SEO & Master Tags', icon: Sparkles },
      ],
    },
  ];

  return (
    <aside className="w-full md:w-68 bg-white p-4 sm:p-5 flex flex-col justify-between border border-stone-200/90 rounded-2xl shadow-xs shrink-0">
      <div className="space-y-6">
        {/* Brand & Portal Header */}
        <div className="space-y-2 pb-4 border-b border-stone-100">
          <Logo variant="horizontal" size="sm" onClick={() => navigate('/')} />
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-stone-100 rounded-lg text-stone-700 text-[11px] font-bold tracking-tight w-fit">
            <ShieldCheck className="w-3.5 h-3.5 text-orange-600 shrink-0" />
            <span>Administrator Console</span>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="space-y-5">
          {sections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              <span className="block px-3 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                {section.title}
              </span>
              <div className="space-y-0.5 pt-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTab(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                        isActive
                          ? 'bg-stone-900 text-white shadow-xs'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            isActive ? 'text-orange-400' : 'text-stone-400 group-hover:text-stone-600'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {item.badge !== undefined && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                            isActive
                              ? 'bg-orange-500 text-white'
                              : item.badgeColor === 'rose'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Return Action */}
      <div className="pt-6 mt-6 border-t border-stone-100">
        <button
          onClick={() => navigate('/shop')}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-700 hover:text-stone-900 transition-colors border border-stone-200/80 cursor-pointer shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4 text-stone-400" />
          <span>Exit to Marketplace</span>
        </button>
      </div>
    </aside>
  );
};
