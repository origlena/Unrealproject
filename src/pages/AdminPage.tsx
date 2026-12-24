import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services/userService';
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
import { AdminAiProjectModal } from '../components/admin/AdminAiProjectModal';
import { AdminOrdersView } from '../components/admin/AdminOrdersView';
import { AdminInventoryView } from '../components/admin/AdminInventoryView';
import { AdminContentFaqView } from '../components/admin/AdminContentFaqView';
import { AdminCouponsView } from '../components/admin/AdminCouponsView';
import { AdminFeedbackView } from '../components/admin/AdminFeedbackView';
import { AdminCertificateSettingsView } from '../components/admin/AdminCertificateSettingsView';
import { AdminCommunityModerationView } from '../components/admin/AdminCommunityModerationView';
import { AdminClassroomsView } from '../components/admin/AdminClassroomsView';
import { AdminSeoSettingsView } from '../components/admin/AdminSeoSettingsView';
import { EmptyState } from '../components/common/EmptyState';
import { ShieldAlert, ShieldCheck, Lock, User, RefreshCw } from 'lucide-react';

interface AdminPageProps {
  navigate: (path: string) => void;
  initialTab?: string;
}

export const AdminPage: React.FC<AdminPageProps> = ({ navigate, initialTab }) => {
  const { currentUser, userProfile, isAdmin, loading: authLoading, refreshProfile, loginWithGoogle } = useAuth();
  
  const validTabs: AdminTab[] = [
    'dashboard',
    'projects',
    'products',
    'learning',
    'community',
    'classrooms',
    'certificates',
    'orders',
    'inventory',
    'categories',
    'coupons',
    'feedback',
    'content',
    'seo'
  ];

  const getInitialTab = (): AdminTab => {
    if (initialTab && validTabs.includes(initialTab as AdminTab)) {
      return initialTab as AdminTab;
    }
    return 'dashboard';
  };

  const [currentTab, setCurrentTab] = useState<AdminTab>(getInitialTab);
  const [focusedProjectId, setFocusedProjectId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (initialTab && validTabs.includes(initialTab as AdminTab)) {
      setCurrentTab(initialTab as AdminTab);
    }
  }, [initialTab]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Quick modals
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);

  // Admin Claim State
  const [claiming, setClaiming] = useState(false);

  const loadAllAdminResources = async () => {
    try {
      setLoadingInitial(true);
      const [cats, prods, projs, ords] = await Promise.all([
        categoryService.getCategories(),
        productService.getAllProducts(),
        projectService.getAllProjects(),
        orderService.getAllOrders(),
      ]);
      setCategories(cats);
      setProducts(prods);
      setProjects(projs);
      setOrders(ords);
    } catch (err) {
      console.warn('Error fetching initial admin resources:', err);
    } finally {
      setLoadingInitial(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadAllAdminResources();
    }
  }, [isAdmin]);

  // 0. Wait for Firebase Auth to restore session
  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#111111]" />
        <span className="text-xs font-medium text-[#5C5C56]">Verifying administrator session...</span>
      </div>
    );
  }

  // 1. Not Authenticated
  if (!currentUser && !userProfile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 border border-stone-200 bg-stone-100 text-stone-800 flex items-center justify-center mx-auto rounded-2xl shadow-2xs">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900 tracking-tight">
            Administrator Portal Access
          </h1>
          <p className="text-xs text-stone-500">
            Sign in with administrator credentials to manage STEM project kits, learning lab content, and store orders.
          </p>
        </div>

        <div className="p-6 border border-stone-200 bg-white rounded-2xl shadow-sm space-y-4">
          <div className="p-4 border border-amber-200 bg-amber-50 rounded-xl text-left space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-800" />
              <h4 className="text-xs font-bold text-amber-950">Authorized Admin Sign In</h4>
            </div>
            <p className="text-[11px] text-stone-700">
              Sign in with your authorized administrator Google account to access the management suite.
            </p>
            <button
              type="button"
              disabled={claiming}
              onClick={async () => {
                try {
                  setClaiming(true);
                  await loginWithGoogle();
                  await refreshProfile();
                } catch (e: any) {
                  console.error(e);
                  navigate('/login');
                } finally {
                  setClaiming(false);
                }
              }}
              className="w-full py-2.5 px-4 bg-stone-900 hover:bg-stone-800 active:bg-black text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer rounded-xl shadow-xs disabled:opacity-50"
            >
              {claiming ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="flex-1 py-2.5 px-4 border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 rounded-xl cursor-pointer"
            >
              Go to Login Page
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="py-2.5 px-4 text-xs font-bold text-stone-500 hover:text-stone-900 cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated but NOT Admin
  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <div className="p-8 border border-stone-200 bg-white rounded-2xl shadow-sm text-center space-y-4">
          <div className="w-12 h-12 border border-stone-200 bg-stone-50 text-amber-800 flex items-center justify-center mx-auto rounded-2xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900 tracking-tight">
            Administrator Privileges Required
          </h1>
          <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
            Your account (<strong>{currentUser.email}</strong>) is currently registered as a standard customer member. The CraftoLearn admin management suite is restricted to authorized instructors.
          </p>

          <div className="pt-4">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="text-xs font-bold text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              Explore STEM Project Kits →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Authenticated and IS Admin
  const lowStockCount = products.filter((p) => p.stock <= (p.lowStockThreshold || 5)).length;
  const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'pending').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="flex flex-col md:flex-row gap-8 items-start">
        {/* Left Sidebar */}
        <AdminSidebar
          currentTab={currentTab}
          setTab={setCurrentTab}
          navigate={navigate}
          pendingOrdersCount={pendingOrdersCount}
          lowStockCount={lowStockCount}
        />

        {/* Right Tab Content */}
        <main className="flex-1 w-full min-w-0">
          {(currentTab === 'dashboard' || currentTab === 'analytics') && (
            <AdminDashboardView
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onNewProduct={() => setIsProductModalOpen(true)}
              onNewProject={() => setIsProjectModalOpen(true)}
            />
          )}

          {currentTab === 'projects' && (
            <AdminProjectsView
              products={products}
              navigate={navigate}
              onOpenLearnHub={(projectId) => {
                setFocusedProjectId(projectId);
                setCurrentTab('learning');
              }}
              onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
            />
          )}

          {currentTab === 'learning' && (
            <AdminLearningView
              initialProjectId={focusedProjectId}
              navigate={navigate}
              onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
            />
          )}

          {currentTab === 'certificates' && <AdminCertificateSettingsView />}

          {currentTab === 'products' && (
            <AdminProductsView
              categories={categories}
              projects={projects}
              navigate={navigate}
            />
          )}

          {currentTab === 'orders' && <AdminOrdersView />}

          {currentTab === 'inventory' && <AdminInventoryView />}

          {currentTab === 'categories' && <AdminCategoriesView />}

          {currentTab === 'coupons' && <AdminCouponsView />}

          {currentTab === 'feedback' && <AdminFeedbackView />}

          {currentTab === 'community' && (
            <AdminCommunityModerationView navigate={navigate} />
          )}

          {currentTab === 'classrooms' && (
            <AdminClassroomsView navigate={navigate} />
          )}

          {currentTab === 'content' && <AdminContentFaqView />}

          {currentTab === 'seo' && <AdminSeoSettingsView />}
        </main>
      </div>

      {/* Direct modals from dashboard quick actions */}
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

      {/* Advanced AI Project Assistant Modal */}
      {isAiAssistantOpen && (
        <AdminAiProjectModal
          isOpen={isAiAssistantOpen}
          onClose={() => setIsAiAssistantOpen(false)}
          onSuccess={loadAllAdminResources}
          products={products}
        />
      )}
    </div>
  );
};
