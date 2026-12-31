import React, { useEffect, useState, useMemo } from 'react';
import {
  Product,
  Project,
  Order,
  Category,
  UserProjectProgress,
  ProjectSubmission,
  Certificate,
  UserProfile,
} from '../../types';
import { productService } from '../../services/productService';
import { projectService } from '../../services/projectService';
import { orderService } from '../../services/orderService';
import { categoryService } from '../../services/categoryService';
import { learningService } from '../../services/learningService';
import { certificateService } from '../../services/certificateService';
import { userService } from '../../services/userService';
import {
  adminAnalyticsService,
  DateRangeFilter,
  isOrderVerified,
  isOrderPendingVerification,
} from '../../services/adminAnalyticsService';
import { getPendingDispatchAgeHours } from '../../utils/v76Guardrails';
import { AnalyticsDateFilterBar } from './analytics/AnalyticsDateFilterBar';
import { AnalyticsKpiCards } from './analytics/AnalyticsKpiCards';
import { PaymentOperationsQueue } from './analytics/PaymentOperationsQueue';
import { RevenueOrdersAnalytics } from './analytics/RevenueOrdersAnalytics';
import { ProjectFunnelAnalytics } from './analytics/ProjectFunnelAnalytics';
import { LearningCertificatesAnalytics } from './analytics/LearningCertificatesAnalytics';
import { InventoryShopAnalytics } from './analytics/InventoryShopAnalytics';
import {
  Package,
  BookOpen,
  ShoppingBag,
  IndianRupee,
  AlertTriangle,
  Plus,
  ArrowRight,
  RefreshCw,
  Boxes,
  Layers,
  Sparkles,
  TrendingUp,
  Clock,
  ShieldCheck,
  CheckCircle2,
  BarChart3,
  Award,
} from 'lucide-react';

interface AdminDashboardViewProps {
  onNavigateTab: (tab: any) => void;
  onNewProduct: () => void;
  onNewProject: () => void;
}

type SubViewType = 'overview' | 'revenue' | 'funnel' | 'learning' | 'inventory';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onNavigateTab,
  onNewProduct,
  onNewProject,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [progressList, setProgressList] = useState<UserProjectProgress[]>([]);
  const [submissions, setSubmissions] = useState<ProjectSubmission[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Active date filter (Default: 30 days)
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>({ preset: '30d' });

  // Sub-view switcher
  const [activeSubView, setActiveSubView] = useState<SubViewType>('overview');

  // Funnel project filter
  const [selectedFunnelProjectId, setSelectedFunnelProjectId] = useState<string | undefined>();

  const loadData = async () => {
    try {
      setLoading(true);
      const [
        prods,
        projs,
        ords,
        cats,
        prog,
        subs,
        certs,
        allUsers,
      ] = await Promise.all([
        productService.getAllProducts().catch(() => []),
        projectService.getAllProjects().catch(() => []),
        orderService.getAllOrders().catch(() => []),
        categoryService.getCategories().catch(() => []),
        learningService.getAllLearningProgress().catch(() => []),
        learningService.getAllSubmissions().catch(() => []),
        certificateService.getAllCertificates().catch(() => []),
        userService.getAllUsers().catch(() => []),
      ]);

      setProducts(prods || []);
      setProjects(projs || []);
      setOrders(ords || []);
      setCategories(cats || []);
      setProgressList(prog || []);
      setSubmissions(subs || []);
      setCertificates(certs || []);
      setUsers(allUsers || []);
    } catch (err) {
      console.error('Error loading admin analytics dataset:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Calculated Analytics derived from real data
  const executiveKPIs = useMemo(() => {
    return adminAnalyticsService.calculateExecutiveKPIs(
      orders,
      progressList,
      submissions,
      certificates,
      users,
      dateFilter
    );
  }, [orders, progressList, submissions, certificates, users, dateFilter]);

  const projectSummaries = useMemo(() => {
    return adminAnalyticsService.calculateProjectPerformance(
      projects,
      orders,
      progressList,
      submissions,
      certificates,
      users,
      dateFilter
    );
  }, [projects, orders, progressList, submissions, certificates, users, dateFilter]);

  const funnelStages = useMemo(() => {
    return adminAnalyticsService.calculateFunnel(
      orders,
      progressList,
      submissions,
      certificates,
      dateFilter,
      selectedFunnelProjectId
    );
  }, [orders, progressList, submissions, certificates, dateFilter, selectedFunnelProjectId]);

  const productSummaries = useMemo(() => {
    return adminAnalyticsService.calculateProductPerformance(
      products,
      orders,
      projects,
      dateFilter
    );
  }, [products, orders, projects, dateFilter]);

  const demandSummaries = useMemo(() => {
    return adminAnalyticsService.calculateCrossProjectDemand(projects, products);
  }, [projects, products]);

  const timeSeries = useMemo(() => {
    return adminAnalyticsService.calculateTimeSeries(
      orders,
      submissions,
      certificates,
      dateFilter
    );
  }, [orders, submissions, certificates, dateFilter]);

  const lowStockProducts = products.filter(
    (p) => p.stock <= (p.lowStockThreshold || 5)
  );

  const subViewTabs: Array<{ id: SubViewType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Executive Summary', icon: Sparkles },
    { id: 'revenue', label: 'Revenue & Orders', icon: IndianRupee },
    { id: 'funnel', label: 'Project Funnel & Bottlenecks', icon: Boxes },
    { id: 'learning', label: 'Learning & Certificates', icon: Award },
    { id: 'inventory', label: 'Inventory & BOM Demand', icon: Layers },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-orange-100 text-orange-800 text-[11px] font-extrabold rounded-md uppercase tracking-wider">
              Admin Analytics & Intelligence
            </span>
            <span className="text-xs text-stone-400 font-mono">Live Data Sync</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Control Center & Business Insights
          </h1>
          <p className="text-xs text-stone-500 mt-0.5 max-w-2xl">
            Real-time verified revenue, payment verification queue, cross-project BOM inventory demand, and student completion metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2.5 bg-stone-50 hover:bg-stone-100 active:bg-stone-200 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh statistics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-orange-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onNewProduct}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-white text-stone-800 border border-stone-300 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5 text-orange-600" />
            <span>Add Shop Item</span>
          </button>

          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 text-orange-400" />
            <span>Create Project Kit</span>
          </button>
        </div>
      </div>

      {/* Global Date Filter Bar */}
      <AnalyticsDateFilterBar
        filter={dateFilter}
        onChangeFilter={setDateFilter}
        onRefresh={loadData}
        isLoading={loading}
      />

      {/* Operational Payment Verification Queue / Alert */}
      <PaymentOperationsQueue
        orders={orders}
        onNavigateTab={onNavigateTab}
      />

      {/* Top 6 Core Executive KPI Cards */}
      <AnalyticsKpiCards
        kpis={executiveKPIs}
        onNavigateTab={onNavigateTab}
      />

      {/* Analytics Section Nav Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-stone-200/80">
        {subViewTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubView(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-stone-900 text-white shadow-2xs'
                  : 'bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-50 border border-stone-200/70'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-orange-400' : 'text-stone-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Dynamic Sub-View Content */}
      {activeSubView === 'overview' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Revenue Over Time & Fulfillment Pipeline Mini-Dashboard */}
          <RevenueOrdersAnalytics
            orders={orders}
            timeSeries={timeSeries}
            filter={dateFilter}
          />

          {/* Quick Monitoring Grid: Recent Orders & Stock Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Orders */}
            <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-orange-600" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                    Recent Customer Orders
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders')}
                  className="text-xs font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                >
                  <span>View All Orders</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {loading ? (
                <div className="h-44 bg-stone-50 rounded-xl skeleton-shimmer" />
              ) : orders.length > 0 ? (
                <div className="divide-y divide-stone-100">
                  {orders.slice(0, 5).map((order) => {
                    const isVerified = isOrderVerified(order);
                    return (
                      <div
                        key={order.id}
                        onClick={() => onNavigateTab('orders')}
                        className="py-3 flex items-center justify-between gap-3 hover:bg-stone-50/80 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-stone-900 truncate max-w-[140px]">
                              #{order.id.slice(-8).toUpperCase()}
                            </span>
                            <span
                              className={`px-2 py-0.2 rounded-md text-[10px] font-bold uppercase ${
                                order.orderStatus === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.orderStatus === 'shipped'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-stone-100 text-stone-700'
                              }`}
                            >
                              {order.orderStatus || 'pending'}
                            </span>
                            <span
                              className={`px-2 py-0.2 rounded-md text-[10px] font-bold uppercase ${
                                isVerified
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.paymentStatus === 'rejected'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isVerified ? 'Paid' : 'Unpaid'}
                            </span>
                          </div>
                          <p className="text-xs text-stone-500 truncate mt-0.5">
                            {order.shippingAddress?.fullName || 'Customer'} • {order.items?.length || 0} item(s)
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-sm text-stone-900">
                            ₹{order.total?.toLocaleString() || 0}
                          </span>
                          <span className="block text-[10px] text-stone-400 font-mono">
                            {order.paymentMethod === 'qr_upi' ? 'Legacy UPI' : 'Instant UPI'}
                          </span>
                          {(() => {
                            const ageHours = getPendingDispatchAgeHours(order);
                            if (ageHours === null) return null;
                            const label = ageHours >= 24 ? `${Math.floor(ageHours / 24)}d pending dispatch` : `${ageHours}h pending dispatch`;
                            return (
                              <span className={`block text-[10px] font-bold ${ageHours >= 48 ? 'text-rose-600' : 'text-amber-700'}`}>
                                {label}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-stone-400 text-xs">
                  No orders recorded yet.
                </div>
              )}
            </div>

            {/* Warehouse Stock Alerts */}
            <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                    Low Stock & Warehouse Alerts
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory')}
                  className="text-xs font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                >
                  <span>Inventory Control</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {loading ? (
                <div className="h-44 bg-stone-50 rounded-xl skeleton-shimmer" />
              ) : lowStockProducts.length > 0 ? (
                <div className="space-y-2.5">
                  {lowStockProducts.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="p-3 bg-stone-50/80 border border-stone-200/70 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 truncate">{p.name}</p>
                        <span className="text-[11px] font-mono text-stone-500">
                          SKU: {p.sku || 'N/A'} • ₹{p.price}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-rose-100 text-rose-800 shrink-0 font-mono">
                        {p.stock} units left
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-stone-400 text-xs flex flex-col items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  <span>All warehouse stock levels are healthy!</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSubView === 'revenue' && (
        <div className="animate-fadeIn">
          <RevenueOrdersAnalytics
            orders={orders}
            timeSeries={timeSeries}
            filter={dateFilter}
          />
        </div>
      )}

      {activeSubView === 'funnel' && (
        <div className="animate-fadeIn">
          <ProjectFunnelAnalytics
            summaries={projectSummaries}
            funnelStages={funnelStages}
            onSelectProjectForFunnel={setSelectedFunnelProjectId}
            selectedProjectId={selectedFunnelProjectId}
          />
        </div>
      )}

      {activeSubView === 'learning' && (
        <div className="animate-fadeIn">
          <LearningCertificatesAnalytics
            progressList={progressList}
            submissions={submissions}
            certificates={certificates}
            filter={dateFilter}
            onNavigateTab={onNavigateTab}
          />
        </div>
      )}

      {activeSubView === 'inventory' && (
        <div className="animate-fadeIn">
          <InventoryShopAnalytics
            productSummaries={productSummaries}
            demandSummaries={demandSummaries}
            onNavigateTab={onNavigateTab}
          />
        </div>
      )}
    </div>
  );
};
