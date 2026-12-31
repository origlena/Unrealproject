import {
  Order,
  Product,
  Project,
  UserProfile,
  UserProjectProgress,
  ProjectSubmission,
  Certificate,
  Category,
} from '../types';
import { projectShopIntegrationService } from './projectShopIntegrationService';
import { isTestOrder } from '../utils/v76Guardrails';

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';

export interface DateRangeFilter {
  preset: DateRangePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
}

/**
 * Validates if a date string falls inside the active date filter window.
 */
export function isDateInRange(
  dateIso: string | undefined | null,
  filter: DateRangeFilter
): boolean {
  if (!dateIso) return false;
  if (filter.preset === 'all') return true;

  const targetTime = new Date(dateIso).getTime();
  if (isNaN(targetTime)) return false;

  const now = new Date();

  if (filter.preset === 'today') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return targetTime >= startOfToday;
  }
  if (filter.preset === '7d') {
    const past7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).getTime();
    return targetTime >= past7;
  }
  if (filter.preset === '30d') {
    const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).getTime();
    return targetTime >= past30;
  }
  if (filter.preset === '90d') {
    const past90 = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).getTime();
    return targetTime >= past90;
  }
  if (filter.preset === 'year') {
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
    return targetTime >= startOfYear;
  }
  if (filter.preset === 'custom') {
    if (filter.startDate) {
      const start = new Date(filter.startDate + 'T00:00:00').getTime();
      if (!isNaN(start) && targetTime < start) return false;
    }
    if (filter.endDate) {
      const end = new Date(filter.endDate + 'T23:59:59').getTime();
      if (!isNaN(end) && targetTime > end) return false;
    }
    return true;
  }
  return true;
}

/**
 * Returns human-friendly text describing the active date range.
 */
export function getDateRangeLabel(filter: DateRangeFilter): string {
  switch (filter.preset) {
    case 'today':
      return 'Today (Midnight to Now)';
    case '7d':
      return 'Last 7 Days';
    case '30d':
      return 'Last 30 Days';
    case '90d':
      return 'Last 90 Days';
    case 'year':
      return `Calendar Year ${new Date().getFullYear()}`;
    case 'all':
      return 'All Time (Full History)';
    case 'custom':
      if (filter.startDate && filter.endDate) {
        return `${filter.startDate} to ${filter.endDate}`;
      }
      return 'Custom Date Range';
    default:
      return 'Selected Period';
  }
}

/**
 * STRICT RULE: Only verified or paid non-test orders are eligible for verified revenue.
 * Excludes pending, unverified, rejected, failed, cancelled, and tagged test orders.
 */
export function isOrderVerified(order: Order): boolean {
  if (order.orderStatus === 'cancelled') return false;
  if (isTestOrder(order as Order & Record<string, any>)) return false;
  return order.paymentStatus === 'verified' || order.paymentStatus === 'paid';
}

/**
 * Checks if an order is awaiting admin payment verification.
 */
export function isOrderPendingVerification(order: Order): boolean {
  if (order.orderStatus === 'cancelled') return false;
  return order.paymentStatus === 'verification_pending';
}

export interface ExecutiveKPIs {
  // Period metrics
  totalOrders: number;
  verifiedOrders: number;
  pendingVerificationOrders: number;
  rejectedOrders: number;
  cancelledOrders: number;
  totalVerifiedRevenue: number;
  averageOrderValue: number;
  activeStudents: number;
  completedProjectsCount: number;
  submissionsCount: number;
  certificatesIssuedCount: number;
  // All-time context
  allTimeVerifiedRevenue: number;
  allTimeVerifiedOrders: number;
  allTimeTotalOrders: number;
  allTimeActiveStudents: number;
  pendingVerificationAmount: number;
}

export interface ProjectAnalyticsSummary {
  project: Project;
  totalOrdersCount: number;
  verifiedPurchasesCount: number;
  verifiedRevenue: number;
  wishlistCount: number;
  learningStartsCount: number;
  learningCompletedCount: number;
  submissionsCount: number;
  certificatesIssuedCount: number;
  completionRate: number; // 0-100%
  hasBottleneck: boolean; // High purchases, low completion
}

export interface FunnelStageData {
  stage: string;
  count: number;
  percentageOfInitial: number;
  dropOffRate?: number;
  description: string;
}

export interface ProductAnalyticsSummary {
  product: Product;
  unitsSold: number;
  verifiedOrdersCount: number;
  verifiedRevenue: number;
  stock: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
  isProjectKit: boolean;
}

export interface ComponentDemandSummary {
  componentName: string;
  requiredByProjects: string[];
  totalProjectDemand: number;
  matchedProduct?: Product;
  availableStock: number;
  isRisk: boolean; // Required by projects but low stock
}

export interface TimeSeriesPoint {
  date: string;
  label: string;
  verifiedRevenue: number;
  orderCount: number;
  submissionCount: number;
  certificateCount: number;
}

export const adminAnalyticsService = {
  /**
   * Calculates top-level Executive KPIs respecting date filter.
   */
  calculateExecutiveKPIs(
    orders: Order[],
    progressList: UserProjectProgress[],
    submissions: ProjectSubmission[],
    certificates: Certificate[],
    users: UserProfile[],
    filter: DateRangeFilter
  ): ExecutiveKPIs {
    // 1. Period filtered datasets
    const periodOrders = orders.filter((o) => isDateInRange(o.createdAt, filter));
    const periodVerifiedOrders = periodOrders.filter(isOrderVerified);
    const periodPendingVerification = periodOrders.filter(isOrderPendingVerification);
    const periodRejectedOrders = periodOrders.filter((o) => o.paymentStatus === 'rejected');
    const periodCancelledOrders = periodOrders.filter((o) => o.orderStatus === 'cancelled');

    const totalVerifiedRevenue = periodVerifiedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const averageOrderValue =
      periodVerifiedOrders.length > 0
        ? Math.round(totalVerifiedRevenue / periodVerifiedOrders.length)
        : 0;

    // Period progress
    const periodProgress = progressList.filter(
      (p) => isDateInRange(p.updatedAt || p.lastAccessedAt, filter)
    );
    const completedProjectsCount = periodProgress.filter((p) => p.isCompleted).length;

    // Period submissions & certificates
    const periodSubmissions = submissions.filter((s) => isDateInRange(s.createdAt, filter));
    const periodCerts = certificates.filter(
      (c) => c.status !== 'revoked' && isDateInRange(c.issuedAt || c.createdAt, filter)
    );

    // Active students in period: distinct userIds with progress, submissions, or orders
    const activeStudentIds = new Set<string>();
    periodProgress.forEach((p) => {
      if (p.userId) activeStudentIds.add(p.userId);
    });
    periodSubmissions.forEach((s) => {
      if (s.userId) activeStudentIds.add(s.userId);
    });
    periodOrders.forEach((o) => {
      if (o.userId) activeStudentIds.add(o.userId);
    });

    // 2. All-time baseline
    const allTimeVerifiedOrders = orders.filter(isOrderVerified);
    const allTimeVerifiedRevenue = allTimeVerifiedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const allPendingOrders = orders.filter(isOrderPendingVerification);
    const pendingVerificationAmount = allPendingOrders.reduce((sum, o) => sum + (o.total || 0), 0);

    const allTimeActiveStudents = new Set([
      ...progressList.map((p) => p.userId),
      ...submissions.map((s) => s.userId),
      ...orders.map((o) => o.userId),
      ...users.filter((u) => u.role !== 'admin').map((u) => u.uid),
    ]).size;

    return {
      totalOrders: periodOrders.length,
      verifiedOrders: periodVerifiedOrders.length,
      pendingVerificationOrders: periodPendingVerification.length,
      rejectedOrders: periodRejectedOrders.length,
      cancelledOrders: periodCancelledOrders.length,
      totalVerifiedRevenue,
      averageOrderValue,
      activeStudents: activeStudentIds.size,
      completedProjectsCount,
      submissionsCount: periodSubmissions.length,
      certificatesIssuedCount: periodCerts.length,
      allTimeVerifiedRevenue,
      allTimeVerifiedOrders: allTimeVerifiedOrders.length,
      allTimeTotalOrders: orders.length,
      allTimeActiveStudents,
      pendingVerificationAmount,
    };
  },

  /**
   * Computes per-project detailed performance metrics.
   */
  calculateProjectPerformance(
    projects: Project[],
    orders: Order[],
    progressList: UserProjectProgress[],
    submissions: ProjectSubmission[],
    certificates: Certificate[],
    users: UserProfile[],
    filter: DateRangeFilter
  ): ProjectAnalyticsSummary[] {
    const periodOrders = orders.filter((o) => isDateInRange(o.createdAt, filter));
    const verifiedOrders = periodOrders.filter(isOrderVerified);

    return projects.map((proj) => {
      // 1. Matches for this project in orders
      let totalOrdersCount = 0;
      let verifiedPurchasesCount = 0;
      let verifiedRevenue = 0;

      // Scan items in verified orders
      verifiedOrders.forEach((order) => {
        order.items?.forEach((item) => {
          const isMatch =
            item.productId === proj.id ||
            item.productId === proj.productId ||
            item.productSlug === proj.slug ||
            item.productName.toLowerCase().includes(proj.title.toLowerCase());
          if (isMatch) {
            verifiedPurchasesCount += item.quantity || 1;
            verifiedRevenue += (item.price || 0) * (item.quantity || 1);
          }
        });
      });

      // Total orders regardless of verification
      periodOrders.forEach((order) => {
        order.items?.forEach((item) => {
          const isMatch =
            item.productId === proj.id ||
            item.productId === proj.productId ||
            item.productSlug === proj.slug ||
            item.productName.toLowerCase().includes(proj.title.toLowerCase());
          if (isMatch) {
            totalOrdersCount += item.quantity || 1;
          }
        });
      });

      // 2. Wishlist count (from user profiles)
      let wishlistCount = 0;
      users.forEach((u) => {
        const userWishlist = (u as any).wishlist;
        if (userWishlist && Array.isArray(userWishlist.projectIds)) {
          if (userWishlist.projectIds.includes(proj.id) || userWishlist.projectIds.includes(proj.slug)) {
            wishlistCount++;
          }
        }
      });

      // 3. Learning progress
      const projectProgress = progressList.filter(
        (p) =>
          (p.projectId === proj.id || p.projectSlug === proj.slug) &&
          isDateInRange(p.updatedAt || p.lastAccessedAt, filter)
      );
      const learningStartsCount = projectProgress.filter(
        (p) => (p.completedSteps?.length || 0) > 0 || (p.completedModules?.length || 0) > 0
      ).length;
      const learningCompletedCount = projectProgress.filter((p) => p.isCompleted).length;

      // 4. Submissions
      const projectSubmissions = submissions.filter(
        (s) =>
          (s.projectId === proj.id || s.projectSlug === proj.slug) &&
          isDateInRange(s.createdAt, filter)
      );

      // 5. Certificates
      const projectCerts = certificates.filter(
        (c) =>
          c.status !== 'revoked' &&
          (c.projectId === proj.id || c.projectSlug === proj.slug) &&
          isDateInRange(c.issuedAt || c.createdAt, filter)
      );

      // Completion rate %
      const completionRate =
        learningStartsCount > 0
          ? Math.round((learningCompletedCount / learningStartsCount) * 100)
          : 0;

      // Bottleneck warning: More than 2 verified purchases but 0 completion
      const hasBottleneck = verifiedPurchasesCount >= 2 && completionRate < 20;

      return {
        project: proj,
        totalOrdersCount,
        verifiedPurchasesCount,
        verifiedRevenue,
        wishlistCount,
        learningStartsCount,
        learningCompletedCount,
        submissionsCount: projectSubmissions.length,
        certificatesIssuedCount: projectCerts.length,
        completionRate,
        hasBottleneck,
      };
    });
  },

  /**
   * Generates Funnel stages based strictly on real measurable student events.
   */
  calculateFunnel(
    orders: Order[],
    progressList: UserProjectProgress[],
    submissions: ProjectSubmission[],
    certificates: Certificate[],
    filter: DateRangeFilter,
    selectedProjectId?: string
  ): FunnelStageData[] {
    const periodOrders = orders.filter((o) => isDateInRange(o.createdAt, filter));
    const verifiedOrders = periodOrders.filter(isOrderVerified);

    let purchasedCount = 0;
    verifiedOrders.forEach((o) => {
      o.items?.forEach((item) => {
        if (!selectedProjectId || item.productId === selectedProjectId) {
          purchasedCount += item.quantity || 1;
        }
      });
    });

    // Unlocked: In CraftoLearn, verified purchase unlocks access
    const unlockedCount = purchasedCount;

    // Started learning
    const relevantProgress = progressList.filter((p) => {
      if (selectedProjectId && p.projectId !== selectedProjectId) return false;
      return (
        isDateInRange(p.updatedAt || p.lastAccessedAt, filter) &&
        ((p.completedSteps?.length || 0) > 0 || (p.completedModules?.length || 0) > 0)
      );
    });
    const startedCount = relevantProgress.length;

    // Completed learning
    const completedCount = relevantProgress.filter((p) => p.isCompleted).length;

    // Submissions
    const relevantSubmissions = submissions.filter((s) => {
      if (selectedProjectId && s.projectId !== selectedProjectId) return false;
      return isDateInRange(s.createdAt, filter);
    });
    const submissionCount = relevantSubmissions.length;

    // Certificates
    const relevantCerts = certificates.filter((c) => {
      if (c.status === 'revoked') return false;
      if (selectedProjectId && c.projectId !== selectedProjectId) return false;
      return isDateInRange(c.issuedAt || c.createdAt, filter);
    });
    const certCount = relevantCerts.length;

    const baseCount = Math.max(purchasedCount, startedCount, 1);

    const stages: FunnelStageData[] = [
      {
        stage: 'Kit Purchased',
        count: purchasedCount,
        percentageOfInitial: 100,
        description: 'Verified kit orders placed by students or parents',
      },
      {
        stage: 'Lab Unlocked',
        count: unlockedCount,
        percentageOfInitial: Math.round((unlockedCount / baseCount) * 100),
        description: 'Verified students with full access to curriculum & AI lab',
      },
      {
        stage: 'Learning Started',
        count: startedCount,
        percentageOfInitial: Math.round((startedCount / baseCount) * 100),
        description: 'Students who completed at least one assembly or wiring step',
      },
      {
        stage: 'Curriculum Completed',
        count: completedCount,
        percentageOfInitial: Math.round((completedCount / baseCount) * 100),
        description: 'Students who finished all lab modules and test steps',
      },
      {
        stage: 'Project Submitted',
        count: submissionCount,
        percentageOfInitial: Math.round((submissionCount / baseCount) * 100),
        description: 'Evidence and build reflections submitted for faculty review',
      },
      {
        stage: 'Certificate Issued',
        count: certCount,
        percentageOfInitial: Math.round((certCount / baseCount) * 100),
        description: 'Official verified STEM credential registered with QR code',
      },
    ];

    // Compute drop-off rates
    for (let i = 0; i < stages.length; i++) {
      if (i === 0) {
        stages[i].dropOffRate = 0;
      } else {
        const prevCount = stages[i - 1].count;
        const currentCount = stages[i].count;
        stages[i].dropOffRate =
          prevCount > 0 ? Math.max(0, Math.round(((prevCount - currentCount) / prevCount) * 100)) : 0;
      }
    }

    return stages;
  },

  /**
   * Computes shop product performance and stock health.
   */
  calculateProductPerformance(
    products: Product[],
    orders: Order[],
    projects: Project[],
    filter: DateRangeFilter
  ): ProductAnalyticsSummary[] {
    const periodOrders = orders.filter((o) => isDateInRange(o.createdAt, filter));
    const verifiedOrders = periodOrders.filter(isOrderVerified);

    return products.map((prod) => {
      let unitsSold = 0;
      let verifiedOrdersCount = 0;
      let verifiedRevenue = 0;

      verifiedOrders.forEach((order) => {
        let matchedInOrder = false;
        order.items?.forEach((item) => {
          if (item.productId === prod.id || item.productSlug === prod.slug) {
            unitsSold += item.quantity || 1;
            verifiedRevenue += (item.price || 0) * (item.quantity || 1);
            matchedInOrder = true;
          }
        });
        if (matchedInOrder) verifiedOrdersCount++;
      });

      const isLowStock = prod.stock > 0 && prod.stock <= (prod.lowStockThreshold || 5);
      const isOutOfStock = prod.stock <= 0;
      const isProjectKit = Boolean(
        prod.projectId ||
        projects.some((p) => p.productId === prod.id || p.slug === prod.slug)
      );

      return {
        product: prod,
        unitsSold,
        verifiedOrdersCount,
        verifiedRevenue,
        stock: prod.stock,
        isLowStock,
        isOutOfStock,
        isProjectKit,
      };
    });
  },

  /**
   * Evaluates cross-project BOM component demand against shop inventory.
   */
  calculateCrossProjectDemand(
    projects: Project[],
    products: Product[]
  ): ComponentDemandSummary[] {
    const demandMap = new Map<string, { projects: string[]; count: number }>();

    projects.forEach((proj) => {
      const mapped = projectShopIntegrationService.getProjectMappedComponents(proj, products);
      mapped.forEach((item) => {
        const key = item.componentName.trim().toLowerCase();
        const existing = demandMap.get(key) || { projects: [], count: 0 };
        if (!existing.projects.includes(proj.title)) {
          existing.projects.push(proj.title);
        }
        existing.count += typeof item.quantity === 'number' ? item.quantity : 1;
        demandMap.set(key, existing);
      });
    });

    const results: ComponentDemandSummary[] = [];

    demandMap.forEach((val, compName) => {
      // Find matching product if available
      const matched = products.find(
        (p) =>
          p.name.toLowerCase().includes(compName) ||
          compName.includes(p.name.toLowerCase())
      );
      const stock = matched ? matched.stock : 0;
      const isRisk = val.projects.length >= 2 && stock <= 5;

      results.push({
        componentName: compName.toUpperCase(),
        requiredByProjects: val.projects,
        totalProjectDemand: val.count,
        matchedProduct: matched,
        availableStock: stock,
        isRisk,
      });
    });

    return results.sort((a, b) => b.requiredByProjects.length - a.requiredByProjects.length);
  },

  /**
   * Builds time-series data for daily/weekly trend graphs.
   */
  calculateTimeSeries(
    orders: Order[],
    submissions: ProjectSubmission[],
    certificates: Certificate[],
    filter: DateRangeFilter
  ): TimeSeriesPoint[] {
    const daysCount = filter.preset === 'today' ? 1 : filter.preset === '7d' ? 7 : filter.preset === '30d' ? 30 : 14;
    const pointsMap = new Map<string, TimeSeriesPoint>();

    const now = new Date();

    // Populate baseline days
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
      });
      pointsMap.set(key, {
        date: key,
        label,
        verifiedRevenue: 0,
        orderCount: 0,
        submissionCount: 0,
        certificateCount: 0,
      });
    }

    // Add orders
    orders.forEach((o) => {
      if (!o.createdAt) return;
      const key = o.createdAt.split('T')[0];
      if (pointsMap.has(key)) {
        const p = pointsMap.get(key)!;
        p.orderCount++;
        if (isOrderVerified(o)) {
          p.verifiedRevenue += o.total || 0;
        }
      }
    });

    // Add submissions
    submissions.forEach((s) => {
      if (!s.createdAt) return;
      const key = s.createdAt.split('T')[0];
      if (pointsMap.has(key)) {
        pointsMap.get(key)!.submissionCount++;
      }
    });

    // Add certificates
    certificates.forEach((c) => {
      if (c.status === 'revoked' || !c.issuedAt) return;
      const key = c.issuedAt.split('T')[0];
      if (pointsMap.has(key)) {
        pointsMap.get(key)!.certificateCount++;
      }
    });

    return Array.from(pointsMap.values());
  },
};
