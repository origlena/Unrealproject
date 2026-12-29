import { apiRequest } from '../lib/api';
import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import { UserProjectProgress, ProjectSubmission, SubmissionStatus, CurriculumStep } from '../types';
import { GuideStep, guideStepsToLegacyCurriculumSteps } from '../utils/guideSteps';
import { isOrderItemPureSparePart } from '../utils/orderLab';
import { orderService } from './orderService';

const PROGRESS_COLLECTION = 'user_progress';
const SUBMISSIONS_COLLECTION = 'submissions';
const ENTITLEMENTS_COLLECTION = 'user_entitlements';

const mapProgressDoc = (data: any, fallbackUserId = '', fallbackProjectId = ''): UserProjectProgress => ({
  id: data.id || `${data.userId || fallbackUserId}_${data.projectId || fallbackProjectId}`,
  userId: data.userId || fallbackUserId,
  projectId: data.projectId || fallbackProjectId,
  projectSlug: data.projectSlug || '',
  completedSteps: Array.isArray(data.completedSteps) ? data.completedSteps : [],
  completedModules: Array.isArray(data.completedModules) ? data.completedModules : [],
  totalSteps: Number(data.totalSteps) || 0,
  isCompleted: Boolean(data.isCompleted),
  lastAccessedAt: data.lastAccessedAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

const mapSubmissionDoc = (data: any): ProjectSubmission => ({
  id: data.id,
  userId: data.userId || '',
  userEmail: data.userEmail || '',
  userName: data.userName || '',
  projectId: data.projectId || '',
  projectTitle: data.projectTitle || '',
  projectSlug: data.projectSlug || '',
  photoUrls: Array.isArray(data.photoUrls) ? data.photoUrls : [],
  videoUrl: data.videoUrl || '',
  description: data.description || '',
  codeUrl: data.codeUrl || '',
  reflection: data.reflection || '',
  status: (data.status as SubmissionStatus) || 'pending',
  feedback: data.feedback || '',
  reviewedAt: data.reviewedAt || undefined,
  approvedAt: data.approvedAt || undefined,
  approvedBy: data.approvedBy || undefined,
  certificateId: data.certificateId || undefined,
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

export const learningService = {
  /**
   * Securely verifies whether a specific user has purchased a project kit.
   * Authority: server-written user_entitlements doc OR verified/paid non-cancelled orders.
   */
  async verifyProjectAccess(
    userId: string,
    project: { id: string; slug: string; productId?: string }
  ): Promise<boolean> {
    if (!userId || !project) return false;
    try {
      const entData = await storeGet<any>(ENTITLEMENTS_COLLECTION, userId, { authRequired: true });
      if (entData) {
        const projectIds = Array.isArray(entData.projectIds) ? entData.projectIds : [];
        if (
          projectIds.includes(project.id) ||
          projectIds.includes(project.slug) ||
          (project.productId && projectIds.includes(project.productId))
        ) {
          return true;
        }
        const projectsMap = entData.projects || {};
        if (
          projectsMap[project.id]?.granted === true ||
          projectsMap[project.slug]?.granted === true ||
          (project.productId && projectsMap[project.productId]?.granted === true)
        ) {
          return true;
        }
      }

      const orders = await orderService.getUserOrders(userId);
      return orders.some(
        (order) =>
          order.orderStatus !== 'cancelled' &&
          (order.paymentStatus === 'verified' || order.paymentStatus === 'paid') &&
          order.items.some((item) => {
            if (isOrderItemPureSparePart(item)) return false;
            return (
              item.productId === project.productId ||
              item.product_id === project.productId ||
              item.productId === project.id ||
              item.product_id === project.id ||
              item.projectId === project.id ||
              item.project_id === project.id ||
              item.productSlug === project.slug ||
              item.projectSlug === project.slug ||
              item.project_slug === project.slug ||
              item.linkedProjectSlug === project.slug
            );
          })
      );
    } catch (error) {
      console.error('Error verifying project learning access:', error);
      return false;
    }
  },

  /**
   * Retrieves all purchased/unlocked project IDs for a given user.
   */
  async getPurchasedProjectIdentifiers(userId: string): Promise<Set<string>> {
    const identifiers = new Set<string>();
    if (!userId) return identifiers;
    try {
      const entData = await storeGet<any>(ENTITLEMENTS_COLLECTION, userId, { authRequired: true });
      if (entData) {
        if (Array.isArray(entData.projectIds)) {
          entData.projectIds.forEach((id: string) => identifiers.add(id));
        }
        if (entData.projects && typeof entData.projects === 'object') {
          Object.entries(entData.projects).forEach(([key, val]: [string, any]) => {
            if (val?.granted === true) identifiers.add(key);
          });
        }
      }

      const orders = await orderService.getUserOrders(userId);
      for (const order of orders) {
        if (
          order.orderStatus !== 'cancelled' &&
          (order.paymentStatus === 'verified' || order.paymentStatus === 'paid')
        ) {
          for (const item of order.items) {
            if (isOrderItemPureSparePart(item)) continue;
            if (item.productId) identifiers.add(item.productId);
            if (item.product_id) identifiers.add(item.product_id);
            if (item.projectId) identifiers.add(item.projectId);
            if (item.project_id) identifiers.add(item.project_id);
            if (item.productSlug) identifiers.add(item.productSlug);
            if (item.projectSlug) identifiers.add(item.projectSlug);
            if (item.project_slug) identifiers.add(item.project_slug);
            if (item.linkedProjectSlug) identifiers.add(item.linkedProjectSlug);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching purchased project identifiers:', error);
    }
    return identifiers;
  },

  /**
   * Loads real learning progress for a specific project.
   */
  async getUserProgress(userId: string, projectId: string): Promise<UserProjectProgress | null> {
    if (!userId || !projectId) return null;
    try {
      const docId = `${userId}_${projectId}`;
      const data = await storeGet<any>(PROGRESS_COLLECTION, docId, { authRequired: true });
      return data ? mapProgressDoc(data, userId, projectId) : null;
    } catch (error) {
      console.error('Error loading user progress:', error);
      return null;
    }
  },

  /**
   * Retrieves all progress records for a user.
   */
  async getAllUserProgress(userId: string): Promise<Record<string, UserProjectProgress>> {
    const result: Record<string, UserProjectProgress> = {};
    if (!userId) return result;
    try {
      const items = await storeList<any>(PROGRESS_COLLECTION, { authRequired: true });
      items
        .filter((d) => d.userId === userId)
        .forEach((d) => {
          const mapped = mapProgressDoc(d, userId, d.projectId);
          result[mapped.projectId] = mapped;
        });
    } catch (error) {
      console.error('Error loading all user progress:', error);
    }
    return result;
  },

  /**
   * Retrieves all student learning progress records across all projects (Admin analytics).
   */
  async getAllLearningProgress(): Promise<UserProjectProgress[]> {
    try {
      const items = await storeList<any>(PROGRESS_COLLECTION, { authRequired: true });
      return items.map((d) => mapProgressDoc(d));
    } catch (error) {
      console.error('Error loading all learning progress:', error);
      return [];
    }
  },

  /**
   * Persists user learning progress in Supabase.
   */
  async saveProgress(
    userId: string,
    projectId: string,
    payload: {
      completedSteps?: string[];
      completedModules?: string[];
      totalSteps?: number;
      isCompleted?: boolean;
      projectSlug?: string;
    }
  ): Promise<void> {
    if (!userId || !projectId) return;
    const docId = `${userId}_${projectId}`;
    const nowIso = new Date().toISOString();
    await storeSet(
      PROGRESS_COLLECTION,
      docId,
      {
        userId,
        projectId,
        ...(payload.projectSlug && { projectSlug: payload.projectSlug }),
        ...(payload.completedSteps !== undefined && { completedSteps: payload.completedSteps }),
        ...(payload.completedModules !== undefined && { completedModules: payload.completedModules }),
        ...(payload.totalSteps !== undefined && { totalSteps: payload.totalSteps }),
        ...(payload.isCompleted !== undefined && { isCompleted: payload.isCompleted }),
        lastAccessedAt: nowIso,
        updatedAt: nowIso,
      },
      true
    );
  },

  /**
   * Submits a completed project for review.
   */
  async submitProject(
    data: Omit<ProjectSubmission, 'id' | 'createdAt' | 'updatedAt' | 'status'>
  ): Promise<string> {
    const nowIso = new Date().toISOString();
    const created = await storeCreate<ProjectSubmission>(SUBMISSIONS_COLLECTION, {
      ...data,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return created.id;
  },

  /**
   * Retrieves submissions made by a specific user.
   */
  async getUserSubmissions(userId: string): Promise<ProjectSubmission[]> {
    if (!userId) return [];
    try {
      const items = await storeList<any>(SUBMISSIONS_COLLECTION, { authRequired: true });
      return items
        .filter((d) => d.userId === userId)
        .map(mapSubmissionDoc)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting user submissions:', error);
      return [];
    }
  },

  /**
   * Retrieves submission for a specific user and project.
   */
  async getProjectSubmission(userId: string, projectId: string): Promise<ProjectSubmission | null> {
    if (!userId || !projectId) return null;
    try {
      const items = await storeList<any>(SUBMISSIONS_COLLECTION, { authRequired: true });
      const found = items.find((d) => d.userId === userId && d.projectId === projectId);
      return found ? mapSubmissionDoc(found) : null;
    } catch (error) {
      console.error('Error checking project submission:', error);
      return null;
    }
  },

  /**
   * Retrieves all student submissions across all projects for admin/educator review.
   */
  async getAllSubmissions(): Promise<ProjectSubmission[]> {
    try {
      const items = await storeList<any>(SUBMISSIONS_COLLECTION, { authRequired: true });
      return items
        .map(mapSubmissionDoc)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting all submissions:', error);
      return [];
    }
  },

  /**
   * Updates review status, feedback, and audit fields for a student project submission.
   */
  async updateSubmissionStatus(
    submissionId: string,
    status: SubmissionStatus,
    feedback?: string,
    auditData?: {
      reviewedAt?: string;
      approvedAt?: string;
      approvedBy?: string;
      certificateId?: string;
    }
  ): Promise<void> {
    if (!submissionId) return;
    const payload: Record<string, any> = {
      status,
      updatedAt: new Date().toISOString(),
    };
    if (feedback !== undefined) {
      payload.feedback = feedback;
    }
    if (auditData) {
      if (auditData.reviewedAt) payload.reviewedAt = auditData.reviewedAt;
      if (auditData.approvedAt) payload.approvedAt = auditData.approvedAt;
      if (auditData.approvedBy) payload.approvedBy = auditData.approvedBy;
      if (auditData.certificateId) payload.certificateId = auditData.certificateId;
    }
    await storeUpdate(SUBMISSIONS_COLLECTION, submissionId, payload);
  },

  /**
   * Deletes a student submission by ID from Supabase.
   */
  async deleteSubmission(submissionId: string): Promise<void> {
    if (!submissionId) return;
    await storeDelete(SUBMISSIONS_COLLECTION, submissionId);
  },

  /**
   * Updates all learning modules for a given project.
   */
  async saveProjectModules(projectId: string, modules: any[]): Promise<void> {
    if (!projectId) return;
    await storeUpdate('projects', projectId, {
      modules,
      labEnabled: modules.length > 0,
      updatedAt: new Date().toISOString(),
    });
  },

  /**
   * Saves V9 ordered curriculumSteps[] for a project kit (Single Source of Truth).
   */
  async saveProjectCurriculumSteps(projectId: string, curriculumSteps: CurriculumStep[]): Promise<void> {
    if (!projectId) return;
    const ordered = curriculumSteps.map((step, idx) => ({ ...step, order: idx + 1 }));
    await storeUpdate('projects', projectId, {
      curriculumSteps: ordered,
      labEnabled: ordered.length > 0,
      updatedAt: new Date().toISOString(),
    });
  },

  /**
   * Saves clean 5-step guideSteps[] and mirrors them to legacy curriculumSteps[] for backward compatibility.
   */
  async saveProjectGuideSteps(projectId: string, guideSteps: GuideStep[]): Promise<void> {
    if (!projectId) return;
    const mirroredCurriculum = guideStepsToLegacyCurriculumSteps(guideSteps);
    await storeUpdate('projects', projectId, {
      guideSteps,
      curriculumSteps: mirroredCurriculum,
      labEnabled: guideSteps.length > 0,
      updatedAt: new Date().toISOString(),
    });
  },

  /**
   * Fetches authoritative Learn Hub payload (kits, unlockedSlugs, step progress, submission status, certificateId).
   */
  async fetchStudentLearnHub(): Promise<{
    kits: Array<{
      id: string;
      slug: string;
      title: string;
      shortDescription: string;
      coverImage: string;
      difficulty: string;
      buildTime: string;
      productId: string | null;
      unlocked: boolean;
      orderStatus: string | null;
      stepProgress: {
        completedSteps: number[];
        completedCount: number;
        totalSteps: number;
        percent: number;
        isCompleted: boolean;
      };
      submissionStatus: string | null;
      certificateId: string | null;
    }>;
    unlockedSlugs: string[];
    unlockedLabSlugs: string[];
    totalUnlocked: number;
    totalKits: number;
  }> {
    const res = await apiRequest<{ ok: boolean; data: any }>('/api/learn', {
      authRequired: true,
    });
    return res.data;
  },

  /**
   * Fetches 5-step Project Guide payload (guideSteps, submission status, certificate).
   */
  async fetchStudentLearnLab(slug: string): Promise<{
    project: Record<string, any>;
    isUnlocked: boolean;
    guideSteps?: GuideStep[];
    curriculumSteps: CurriculumStep[];
    totalSteps: number;
    submission: any | null;
    certificate: any | null;
  }> {
    const res = await apiRequest<{ ok: boolean; data: any }>(
      `/api/learn/${encodeURIComponent(slug)}`,
      { authRequired: true }
    );
    return res.data;
  },

  /**
   * Uploads a compressed build photo (<= 1.5 MB) to private expiring storage.
   */
  async submitBuildPhoto(
    slug: string,
    payload: { fileBase64: string; contentType: string; buildNote?: string }
  ): Promise<any> {
    const res = await apiRequest<{ ok: boolean; data: any }>(
      `/api/learn/${encodeURIComponent(slug)}/submit`,
      {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  /**
   * Admin: fetches expiring build photo submissions queue with 30-min signed preview URLs.
   */
  async fetchAdminSubmissions(status: string = 'all'): Promise<any[]> {
    const res = await apiRequest<{ ok: boolean; data: any[] }>(
      `/api/admin/submissions?status=${encodeURIComponent(status)}`,
      { authRequired: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  /**
   * Admin: approves (issues CL-CERT-* dual-signature cert) or rejects (requests re-upload) a submission.
   */
  async reviewAdminSubmission(
    submissionId: string,
    action: 'approve' | 'reject',
    note?: string
  ): Promise<{ submission: any; certificate: any | null }> {
    const res = await apiRequest<{ ok: boolean; data: any }>(
      `/api/admin/submissions/${encodeURIComponent(submissionId)}/review`,
      {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({ action, note: note || '' }),
      }
    );
    return res.data;
  },
};
