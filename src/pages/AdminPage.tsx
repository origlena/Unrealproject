import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { clearCatalogLocalCache, useCatalog } from '../context/CatalogContext';
import { loadMonoFont } from '../utils/lazyFonts';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { orderService } from '../services/orderService';
import { Category, Product, Project, Order } from '../types';
import { AdminSidebar, AdminTab } from '../components/admin/AdminSidebar';
import { AdminDashboardView } from '../components/admin/AdminDashboardView';
import { AdminProductsView } from '../components/admin/AdminProductsView';
import { AdminProductModal } from '../components/admin/AdminProductModal';
import { AdminCategoriesView } from '../components/admin/AdminCategoriesView';
import { AdminProjectsView } from '../components/admin/AdminProjectsView';
import { AdminProjectKitModal } from '../components/admin/AdminProjectKitModal';
import { AdminLearningView } from '../components/admin/AdminLearningView';
import { AdminOrdersView } from '../components/admin/AdminOrdersView';
import { AdminInventoryView } from '../components/admin/AdminInventoryView';
import { AdminContentFaqView } from '../components/admin/AdminContentFaqView';
import { AdminCouponsView } from '../components/admin/AdminCouponsView';
import { AdminFeedbackView } from '../components/admin/AdminFeedbackView';
import { AdminCertificateSettingsView } from '../components/admin/AdminCertificateSettingsView';
import { AdminSeoSettingsView } from '../components/admin/AdminSeoSettingsView';
import { AdminNotificationsView } from '../components/admin/AdminNotificationsView';
import { AdminUsersView } from '../components/admin/AdminUsersView';
import { AdminAiCopilot } from '../components/admin/AdminAiCopilot';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  RefreshCw,
  Menu,
  ExternalLink,
  Package,
  Boxes,
  Layers,
  Ticket,
  Image as ImageIcon,
  MessageSquare,
  Award,
  Sparkles,
} from 'lucide-react';

interface AdminPageProps {
  navigate: (path: string) => void;
  initialTab?: string;
}

type CatalogSubTab = 'products' | 'projects' | 'inventory';
type StorefrontSubTab = 'coupons' | 'content' | 'categories' | 'seo';
type CommunitySubTab = 'feedback' | 'certificates';

type LearningSubTab = 'editor' | 'submissions';

function resolveTabAlias(raw?: string): {
  tab: AdminTab;
  catalogSub?: CatalogSubTab;
  storefrontSub?: StorefrontSubTab;
  communitySub?: CommunitySubTab;
  learningSub?: LearningSubTab;
} {
  switch ((raw || '').toLowerCase()) {
    case 'orders':
      return { tab: 'orders' };
    case 'users':
    case 'customers':
      return { tab: 'users' };
    case 'catalog':
    case 'products':
      return { tab: 'catalog', catalogSub: 'products' };
    case 'projects':
      return { tab: 'catalog', catalogSub: 'projects' };
    case 'inventory':
      return { tab: 'catalog', catalogSub: 'inventory' };
    case 'learning':
      return { tab: 'learning', learningSub: 'editor' };
    case 'submissions':
    case 'verifications':
      return { tab: 'learning', learningSub: 'submissions' };
    case 'storefront':
    case 'coupons':
      return { tab: 'storefront', storefrontSub: 'coupons' };
    case 'content':
      return { tab: 'storefront', storefrontSub: 'content' };
    case 'categories':
      return { tab: 'storefront', storefrontSub: 'categories' };
    case 'seo':
      return { tab: 'storefront', storefrontSub: 'seo' };
    case 'notifications':
      return { tab: 'notifications' };
    case 'community-ops':
    case 'feedback':
      return { tab: 'community-ops', communitySub: 'feedback' };
    case 'certificates':
      return { tab: 'community-ops', communitySub: 'certificates' };
    default:
      return { tab: 'dashboard' };
  }
}

export const AdminPage: React.FC<AdminPageProps> = ({ navigate, initialTab }) => {
  const { currentUser, userProfile, isAdmin, loading: authLoading } = useAuth();

  const initialResolved = resolveTabAlias(initialTab);
  const [currentTab, setCurrentTab] = useState<AdminTab>(initialResolved.tab);
  const [catalogSubTab, setCatalogSubTab] = useState<CatalogSubTab>(
    initialResolved.catalogSub || 'products'
  );
  const [storefrontSubTab, setStorefrontSubTab] = useState<StorefrontSubTab>(
    initialResolved.storefrontSub || 'coupons'
  );
  const [communitySubTab, setCommunitySubTab] = useState<CommunitySubTab>(
    initialResolved.communitySub || 'feedback'
  );
  const [learningSubTab, setLearningSubTab] = useState<LearningSubTab>(
    initialResolved.learningSub || 'editor'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusedProjectId, setFocusedProjectId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!initialTab) return;
    const resolved = resolveTabAlias(initialTab);
    setCurrentTab(resolved.tab);
    if (resolved.catalogSub) setCatalogSubTab(resolved.catalogSub);
    if (resolved.storefrontSub) setStorefrontSubTab(resolved.storefrontSub);
    if (resolved.communitySub) setCommunitySubTab(resolved.communitySub);
    if (resolved.learningSub) setLearningSubTab(resolved.learningSub);
  }, [initialTab]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [copilotSeedPrompt, setCopilotSeedPrompt] = useState<string | null>(null);
  const [copilotProviderReady, setCopilotProviderReady] = useState(false);

  const openCopilotWithPrompt = (seedPrompt?: string) => {
    if (seedPrompt && seedPrompt.trim()) {
      setCopilotSeedPrompt(seedPrompt.trim());
    }
    setIsCopilotOpen(true);
  };

  const { refresh: refreshGlobalCatalog } = useCatalog();

  useEffect(() => {
    loadMonoFont();
  }, []);

  const loadAllAdminResources = async () => {
    try {
      clearCatalogLocalCache();
      productService.invalidateCache();
      projectService.invalidateCache();
      const [cats, prods, projs, ords] = await Promise.all([
        categoryService.getCategories({ forceRefresh: true }),
        productService.getAllProducts(),
        projectService.getAllProjects(),
        orderService.getAllOrders(),
      ]);
      setCategories(cats);
      setProducts(prods);
      setProjects(projs);
      setOrders(ords);
      void refreshGlobalCatalog(true);
    } catch (err) {
      console.warn('Error fetching initial admin resources:', err);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAllAdminResources();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIsCopilotOpen((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !isEditable) {
        e.preventDefault();
        setIsCopilotOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape' && isCopilotOpen) {
        setIsCopilotOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdmin, isCopilotOpen]);

  const handleTabChange = (next: string) => {
    const resolved = resolveTabAlias(next);
    setCurrentTab(resolved.tab);
    if (resolved.catalogSub) setCatalogSubTab(resolved.catalogSub);
    if (resolved.storefrontSub) setStorefrontSubTab(resolved.storefrontSub);
    if (resolved.communitySub) setCommunitySubTab(resolved.communitySub);
    if (resolved.learningSub) setLearningSubTab(resolved.learningSub);
  };

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#2563EB]" />
        <span className="text-xs font-medium text-[#334155]">Verifying administrator session...</span>
      </div>
    );
  }

  if (!currentUser && !userProfile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 border border-[#E5E7EB] bg-[#F7F8FA] text-[#0F172A] flex items-center justify-center mx-auto rounded-2xl">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Administrator Portal Access
          </h1>
          <p className="text-xs text-[#334155]">
            Sign in with administrator credentials to manage project kits, spare parts, orders, and notifications.
          </p>
        </div>

        <div className="p-6 border border-[#E5E7EB] bg-white rounded-2xl space-y-4">
          <div className="p-4 border border-[#DCE9E1] bg-[#EFF6FF] rounded-xl text-left space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <h4 className="text-xs font-bold text-[#0F172A]">Authorized Admin Sign In</h4>
            </div>
            <p className="text-[11px] text-[#334155]">
              Sign in with your authorized administrator email and password to access the management suite.
            </p>
            <button
              type="button"
              onClick={() => navigate('/login?redirect=/admin')}
              className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer rounded-xl"
            >
              Sign in with Email &amp; Password
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-2.5 px-4 text-xs font-bold text-[#334155] hover:text-[#0F172A] cursor-pointer"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <div className="p-8 border border-[#E5E7EB] bg-white rounded-2xl text-center space-y-4">
          <div className="w-12 h-12 border border-[#E5E7EB] bg-[#F7F8FA] text-[#92400E] flex items-center justify-center mx-auto rounded-2xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Administrator Privileges Required
          </h1>
          <p className="text-xs text-[#334155] max-w-md mx-auto leading-relaxed">
            Your account (<strong>{currentUser.email}</strong>) is registered as a standard customer member. The CraftoLearn admin console is restricted to authorized team members.
          </p>
          <button
            type="button"
            onClick={() => navigate('/kits')}
            className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
          >
            Explore Project Kits →
          </button>
        </div>
      </div>
    );
  }

  const lowStockCount = products.filter((p) => p.stock <= 3).length;
  const pendingOrdersCount = orders.filter(
    (o) =>
      o.orderStatus === 'pending' ||
      o.paymentStatus === 'verification_pending'
  ).length;

  return (
    <div className="bg-[#F7F8FA] min-h-screen">
      {/* Compact Sticky Top Admin Bar */}
      <div className="sticky top-0 z-40 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-2 rounded-lg border border-[#E5E7EB] text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer"
            aria-label="Open admin navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="text-sm font-extrabold text-[#0F172A] truncate">
            CraftoLearn Admin
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCopilotOpen(true)}
            className="h-8 px-3 rounded-lg bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Open CraftoLearn AI Copilot (Ctrl+K)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Copilot</span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                copilotProviderReady ? 'bg-[#8AE842]' : 'bg-amber-300'
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-8 px-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EFF6FF] text-xs font-bold text-[#0F172A] hover:text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>View Store</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <AdminSidebar
            currentTab={currentTab}
            setTab={setCurrentTab}
            navigate={navigate}
            pendingOrdersCount={pendingOrdersCount}
            lowStockCount={lowStockCount}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          <main className="flex-1 w-full min-w-0 space-y-5">
            {currentTab === 'dashboard' && (
              <AdminDashboardView
                onNavigateTab={handleTabChange}
                onNewProduct={() => setIsProductModalOpen(true)}
                onNewProject={() => setIsProjectModalOpen(true)}
              />
            )}

            {currentTab === 'orders' && <AdminOrdersView />}

            {currentTab === 'users' && (
              <AdminUsersView
                projects={projects}
                currentAdminId={currentUser?.uid || userProfile?.uid || null}
              />
            )}

            {currentTab === 'catalog' && (
              <div className="space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-1.5 inline-flex flex-wrap gap-1">
                  {([
                    { id: 'products', label: 'All Kits & Parts', icon: Package },
                    { id: 'projects', label: 'Project Kits', icon: Boxes },
                    { id: 'inventory', label: 'Stock Control', icon: Layers },
                  ] as Array<{
                    id: CatalogSubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>).map((sub) => {
                    const Icon = sub.icon;
                    const active = catalogSubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCatalogSubTab(sub.id)}
                        className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>

                {catalogSubTab === 'products' && (
                  <AdminProductsView
                    categories={categories}
                    projects={projects}
                    navigate={navigate}
                    onCatalogChanged={loadAllAdminResources}
                    onAskAiAgent={openCopilotWithPrompt}
                  />
                )}
                {catalogSubTab === 'projects' && (
                  <AdminProjectsView
                    products={products}
                    navigate={navigate}
                    onOpenLearnHub={(projectId) => {
                      setFocusedProjectId(projectId);
                      setCurrentTab('learning');
                    }}
                    onOpenAiAssistant={openCopilotWithPrompt}
                    onCatalogChanged={loadAllAdminResources}
                  />
                )}
                {catalogSubTab === 'inventory' && (
                  <AdminInventoryView onCatalogChanged={loadAllAdminResources} />
                )}
              </div>
            )}

            {currentTab === 'learning' && (
              <AdminLearningView
                initialProjectId={focusedProjectId}
                initialSubTab={learningSubTab}
                navigate={navigate}
                onOpenAiAssistant={openCopilotWithPrompt}
              />
            )}

            {currentTab === 'storefront' && (
              <div className="space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-1.5 inline-flex flex-wrap gap-1">
                  {([
                    { id: 'coupons', label: 'Discount Coupons', icon: Ticket },
                    { id: 'content', label: 'Banners & FAQs', icon: ImageIcon },
                    { id: 'categories', label: 'Categories', icon: Layers },
                    { id: 'seo', label: 'SEO Settings', icon: Sparkles },
                  ] as Array<{
                    id: StorefrontSubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>).map((sub) => {
                    const Icon = sub.icon;
                    const active = storefrontSubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setStorefrontSubTab(sub.id)}
                        className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>

                {storefrontSubTab === 'coupons' && <AdminCouponsView />}
                {storefrontSubTab === 'content' && <AdminContentFaqView />}
                {storefrontSubTab === 'categories' && <AdminCategoriesView />}
                {storefrontSubTab === 'seo' && <AdminSeoSettingsView />}
              </div>
            )}

            {currentTab === 'notifications' && <AdminNotificationsView />}

            {currentTab === 'community-ops' && (
              <div className="space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-1.5 inline-flex flex-wrap gap-1">
                  {([
                    { id: 'feedback', label: 'Feedback & Inquiries', icon: MessageSquare },
                    { id: 'certificates', label: 'Certificates', icon: Award },
                  ] as Array<{
                    id: CommunitySubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>).map((sub) => {
                    const Icon = sub.icon;
                    const active = communitySubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCommunitySubTab(sub.id)}
                        className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>

                {communitySubTab === 'feedback' && <AdminFeedbackView />}
                {communitySubTab === 'certificates' && <AdminCertificateSettingsView />}
              </div>
            )}
          </main>
        </div>
      </div>

      {isProductModalOpen && (
        <AdminProductModal
          isOpen={isProductModalOpen}
          onClose={() => setIsProductModalOpen(false)}
          onSaved={loadAllAdminResources}
          categories={categories}
          projects={projects}
        />
      )}

      {isProjectModalOpen && (
        <AdminProjectKitModal
          isOpen={isProjectModalOpen}
          onClose={() => setIsProjectModalOpen(false)}
          onSaved={loadAllAdminResources}
          onOpenLearnHub={(projectId) => {
            setFocusedProjectId(projectId);
            setCurrentTab('learning');
          }}
        />
      )}

      <AdminAiCopilot
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        activeTab={currentTab === 'catalog' ? catalogSubTab : currentTab === 'storefront' ? storefrontSubTab : currentTab}
        seedPrompt={copilotSeedPrompt}
        onSeedPromptConsumed={() => setCopilotSeedPrompt(null)}
        onNavigateTab={(tab, entityId) => {
          handleTabChange(tab);
          if (tab === 'learning' && entityId) {
            setFocusedProjectId(entityId);
          }
          setIsCopilotOpen(false);
        }}
        onDataChanged={loadAllAdminResources}
        onProviderReadyChange={setCopilotProviderReady}
      />
    </div>
  );
};
