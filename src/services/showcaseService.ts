import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import {
  ProjectShowcase,
  ShowcaseModerationStatus,
  ShowcaseVisibility,
  EligibleShowcaseProject,
} from '../types';
import { projectService } from './projectService';
import { learningService } from './learningService';
import { certificateService } from './certificateService';

const SHOWCASES_COLLECTION = 'showcases';

const mapShowcase = (data: any): ProjectShowcase => ({
  id: data.id,
  userId: data.userId || '',
  makerDisplayName: data.makerDisplayName || 'Maker',
  makerUsername: data.makerUsername,
  makerAvatarColor: data.makerAvatarColor || 'teal',
  projectId: data.projectId || '',
  projectTitle: data.projectTitle || '',
  projectSlug: data.projectSlug || '',
  projectCategory: data.projectCategory || '',
  projectDifficulty: data.projectDifficulty || '',
  title: data.title || '',
  description: data.description || '',
  whatIBuilt: data.whatIBuilt || '',
  skills: Array.isArray(data.skills) ? data.skills : [],
  componentsUsed: Array.isArray(data.componentsUsed) ? data.componentsUsed : [],
  challenges: data.challenges || '',
  lessonsLearned: data.lessonsLearned || '',
  media: Array.isArray(data.media) ? data.media : [],
  videoUrl: data.videoUrl || '',
  visibility: data.visibility || 'draft',
  moderationStatus: data.moderationStatus || 'pending_review',
  rejectionReason: data.rejectionReason,
  isFeatured: Boolean(data.isFeatured),
  certificateId: data.certificateId,
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
  publishedAt: data.publishedAt,
});

export const showcaseService = {
  /**
   * Retrieves all published and approved community project showcases for public discovery.
   */
  async getPublicShowcases(options?: {
    category?: string;
    skill?: string;
    search?: string;
    sort?: 'newest' | 'featured';
  }): Promise<ProjectShowcase[]> {
    try {
      const items = await storeList<any>(SHOWCASES_COLLECTION, { authRequired: false });
      let list: ProjectShowcase[] = items
        .map(mapShowcase)
        .filter((s) => s.visibility === 'published' && s.moderationStatus === 'approved');

      if (options?.category && options.category !== 'all') {
        const catLower = options.category.toLowerCase();
        list = list.filter(
          (s) => s.projectCategory && s.projectCategory.toLowerCase().includes(catLower)
        );
      }

      if (options?.skill && options.skill !== 'all') {
        const skillLower = options.skill.toLowerCase();
        list = list.filter((s) =>
          s.skills.some((sk) => sk.toLowerCase().includes(skillLower))
        );
      }

      if (options?.search && options.search.trim()) {
        const queryTerm = options.search.toLowerCase().trim();
        list = list.filter(
          (s) =>
            s.title.toLowerCase().includes(queryTerm) ||
            s.description.toLowerCase().includes(queryTerm) ||
            s.whatIBuilt.toLowerCase().includes(queryTerm) ||
            s.projectTitle.toLowerCase().includes(queryTerm) ||
            s.makerDisplayName.toLowerCase().includes(queryTerm) ||
            s.skills.some((sk) => sk.toLowerCase().includes(queryTerm))
        );
      }

      if (options?.sort === 'featured') {
        list.sort((a, b) => {
          if (a.isFeatured && !b.isFeatured) return -1;
          if (!a.isFeatured && b.isFeatured) return 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
      } else {
        list.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }

      return list;
    } catch (error) {
      console.error('Error getting public showcases:', error);
      return [];
    }
  },

  /**
   * Retrieves a single showcase by ID.
   */
  async getShowcaseById(showcaseId: string): Promise<ProjectShowcase | null> {
    if (!showcaseId) return null;
    try {
      const data = await storeGet<any>(SHOWCASES_COLLECTION, showcaseId, {
        authRequired: false,
      });
      return data ? mapShowcase(data) : null;
    } catch (error) {
      console.error('Error fetching showcase by ID:', error);
      return null;
    }
  },

  /**
   * Retrieves all showcases created by a specific user.
   */
  async getUserShowcases(userId: string): Promise<ProjectShowcase[]> {
    if (!userId) return [];
    try {
      const items = await storeList<any>(SHOWCASES_COLLECTION, { authRequired: true });
      return items
        .map(mapShowcase)
        .filter((s) => s.userId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching user showcases:', error);
      return [];
    }
  },

  /**
   * Retrieves public approved showcases for a specific maker user.
   */
  async getPublicMakerShowcases(userId: string): Promise<ProjectShowcase[]> {
    if (!userId) return [];
    try {
      const items = await storeList<any>(SHOWCASES_COLLECTION, { authRequired: false });
      return items
        .map(mapShowcase)
        .filter(
          (s) =>
            s.userId === userId &&
            s.visibility === 'published' &&
            s.moderationStatus === 'approved'
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching maker public showcases:', error);
      return [];
    }
  },

  /**
   * Identifies all projects completed by a student that are eligible for showcase creation.
   */
  async getEligibleProjectsForShowcase(userId: string): Promise<EligibleShowcaseProject[]> {
    if (!userId) return [];
    try {
      const [allProjects, progressMap, userCertificates, userSubmissions, existingShowcases] =
        await Promise.all([
          projectService.getPublishedProjects(),
          learningService.getAllUserProgress(userId),
          certificateService.getUserCertificates(userId),
          learningService.getUserSubmissions(userId),
          this.getUserShowcases(userId),
        ]);

      const eligibleList: EligibleShowcaseProject[] = [];

      allProjects.forEach((proj) => {
        const progress = progressMap[proj.id] || progressMap[proj.slug];
        const cert = userCertificates.find(
          (c) => c.projectId === proj.id || c.projectSlug === proj.slug
        );
        const sub = userSubmissions.find(
          (s) => s.projectId === proj.id || s.projectSlug === proj.slug
        );
        const existing = existingShowcases.find((sh) => sh.projectId === proj.id);

        const totalSteps = proj.buildSteps?.length || progress?.totalSteps || 5;
        const completedStepsCount = progress?.completedSteps?.length || 0;
        const isProgressDone =
          progress?.isCompleted || (totalSteps > 0 && completedStepsCount >= totalSteps);

        const isApprovedSubmission = sub?.status === 'approved';
        const hasValidCert = Boolean(cert && cert.status === 'active');

        if (isProgressDone || isApprovedSubmission || hasValidCert) {
          eligibleList.push({
            project: proj,
            completedAt: cert?.issuedAt || sub?.approvedAt || progress?.updatedAt,
            certificate: cert,
            submission: sub,
            hasExistingShowcase: Boolean(existing),
            existingShowcaseId: existing?.id,
          });
        }
      });

      return eligibleList;
    } catch (error) {
      console.error('Error computing eligible showcase projects:', error);
      return [];
    }
  },

  /**
   * Creates a new project showcase.
   */
  async createShowcase(
    userId: string,
    data: {
      projectId: string;
      projectTitle: string;
      projectSlug: string;
      projectCategory?: string;
      projectDifficulty?: string;
      makerDisplayName: string;
      makerUsername?: string;
      makerAvatarColor?: string;
      title: string;
      description: string;
      whatIBuilt: string;
      skills: string[];
      componentsUsed?: string[];
      challenges?: string;
      lessonsLearned?: string;
      media: string[];
      videoUrl?: string;
      visibility: ShowcaseVisibility;
      certificateId?: string;
    }
  ): Promise<string> {
    if (!userId) throw new Error('You must be signed in to create a showcase.');
    if (!data.title.trim()) throw new Error('Showcase title is required.');
    if (!data.whatIBuilt.trim()) throw new Error('Please describe what you built.');
    if (data.media.length === 0 && !data.videoUrl?.trim()) {
      throw new Error('Please provide at least one photo or video demonstration.');
    }

    const eligibleProjects = await this.getEligibleProjectsForShowcase(userId);
    const isEligible = eligibleProjects.some((ep) => ep.project.id === data.projectId);
    if (!isEligible) {
      throw new Error(
        'You can only create a showcase for projects you have successfully completed and verified in the Learn Lab.'
      );
    }

    const now = new Date().toISOString();
    const moderationStatus: ShowcaseModerationStatus = 'pending_review';

    const payload: Omit<ProjectShowcase, 'id'> = {
      userId,
      makerDisplayName: data.makerDisplayName,
      makerUsername: data.makerUsername,
      makerAvatarColor: data.makerAvatarColor || 'teal',
      projectId: data.projectId,
      projectTitle: data.projectTitle,
      projectSlug: data.projectSlug,
      projectCategory: data.projectCategory || 'Robotics',
      projectDifficulty: data.projectDifficulty || 'Intermediate',
      title: data.title.trim(),
      description: data.description.trim(),
      whatIBuilt: data.whatIBuilt.trim(),
      skills: data.skills.map((s) => s.trim()).filter(Boolean),
      componentsUsed: data.componentsUsed || [],
      challenges: data.challenges?.trim(),
      lessonsLearned: data.lessonsLearned?.trim(),
      media: data.media,
      videoUrl: data.videoUrl?.trim(),
      visibility: data.visibility,
      moderationStatus,
      isFeatured: false,
      certificateId: data.certificateId,
      createdAt: now,
      updatedAt: now,
      publishedAt: data.visibility === 'published' ? now : undefined,
    };

    const created = await storeCreate<ProjectShowcase>(SHOWCASES_COLLECTION, payload);
    return created.id;
  },

  /**
   * Updates an existing showcase.
   */
  async updateShowcase(
    showcaseId: string,
    userId: string,
    updates: Partial<ProjectShowcase>,
    isAdmin: boolean = false
  ): Promise<void> {
    if (!showcaseId) throw new Error('Showcase ID is required.');
    const existing = await storeGet<ProjectShowcase>(SHOWCASES_COLLECTION, showcaseId, {
      authRequired: true,
    });
    if (!existing) throw new Error('Showcase not found.');
    if (existing.userId !== userId && !isAdmin) {
      throw new Error('You do not have permission to edit this showcase.');
    }

    const payload: Record<string, any> = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    if (!isAdmin && updates.visibility === 'published' && existing.moderationStatus === 'rejected') {
      payload.moderationStatus = 'pending_review';
      payload.rejectionReason = '';
    }

    await storeUpdate(SHOWCASES_COLLECTION, showcaseId, payload);
  },

  /**
   * Deletes a showcase.
   */
  async deleteShowcase(
    showcaseId: string,
    userId: string,
    isAdmin: boolean = false
  ): Promise<void> {
    if (!showcaseId) return;
    const existing = await storeGet<ProjectShowcase>(SHOWCASES_COLLECTION, showcaseId, {
      authRequired: true,
    });
    if (!existing) return;
    if (existing.userId !== userId && !isAdmin) {
      throw new Error('Unauthorized to delete this showcase.');
    }
    await storeDelete(SHOWCASES_COLLECTION, showcaseId);
  },

  /**
   * Admin: Retrieves all showcases across all statuses for moderation.
   */
  async getAllShowcasesForAdmin(): Promise<ProjectShowcase[]> {
    try {
      const items = await storeList<any>(SHOWCASES_COLLECTION, { authRequired: true });
      return items
        .map(mapShowcase)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting showcases for admin:', error);
      return [];
    }
  },

  /**
   * Admin: Updates moderation status (approve, reject, hide) with optional reason.
   */
  async moderateShowcase(
    showcaseId: string,
    status: ShowcaseModerationStatus,
    rejectionReason?: string
  ): Promise<void> {
    if (!showcaseId) return;
    const updates: Record<string, any> = {
      moderationStatus: status,
      updatedAt: new Date().toISOString(),
    };
    if (status === 'approved') {
      updates.visibility = 'published';
      updates.rejectionReason = '';
    }
    if (status === 'rejected' && rejectionReason) {
      updates.rejectionReason = rejectionReason;
    }
    await storeUpdate(SHOWCASES_COLLECTION, showcaseId, updates);
  },

  /**
   * Admin: Toggle featured status for homepage/community spotlights.
   */
  async toggleFeatured(showcaseId: string, isFeatured: boolean): Promise<void> {
    if (!showcaseId) return;
    await storeUpdate(SHOWCASES_COLLECTION, showcaseId, {
      isFeatured,
      updatedAt: new Date().toISOString(),
    });
  },
};
