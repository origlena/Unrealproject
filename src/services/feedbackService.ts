import {
  storeCreate,
  storeDelete,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import { FeedbackItem, SiteStats } from '../types';

const FEEDBACK = 'feedback';

export const DEFAULT_FEEDBACK_ITEMS: FeedbackItem[] = [];

const normalizeFeedback = (f: any): FeedbackItem => {
  const time = f.timestamp || f.createdAt || new Date().toISOString();
  const parsedRating =
    typeof f.rating === 'number' && Number.isFinite(f.rating) && f.rating > 0
      ? f.rating
      : f.rating && Number(f.rating) > 0
      ? Number(f.rating)
      : undefined;
  return {
    id: f.id || `fb-${Date.now()}`,
    message: (f.message || '').trim(),
    rating: parsedRating,
    userId: f.userId || undefined,
    userEmail: f.userEmail || f.email || undefined,
    name: f.name || 'Anonymous Builder',
    subject: f.subject || undefined,
    inquiryType: f.inquiryType || (parsedRating ? 'review' : 'feedback'),
    projectName: f.projectName || undefined,
    isFeatured: f.isFeatured === true,
    isApproved: f.isApproved === true,
    verifiedBuyer: f.verifiedBuyer === true,
    adminReply: f.adminReply || undefined,
    timestamp: time,
    createdAt: time,
    updatedAt: f.updatedAt || undefined,
  };
};

export const feedbackService = {
  getFeedback(): FeedbackItem[] {
    return [];
  },

  getFeedbacks(): FeedbackItem[] {
    return [];
  },

  async clearAllFeedbacks(): Promise<boolean> {
    const all = await this.getFeedbacksAsync();
    await Promise.all(all.map((f) => storeDelete(FEEDBACK, f.id)));
    return true;
  },

  async getUserReview(identifier: {
    userId?: string;
    userEmail?: string;
  }): Promise<FeedbackItem | null> {
    const targetEmail = identifier.userEmail?.trim().toLowerCase();
    const targetUid = identifier.userId?.trim();
    if (!targetEmail && !targetUid) return null;

    const list = await this.getFeedbacksAsync();
    return (
      list.find((item) => {
        const docEmail = (item.userEmail || '').trim().toLowerCase();
        const docUid = (item.userId || '').trim();
        return (
          Boolean(targetEmail && docEmail && docEmail === targetEmail) ||
          Boolean(targetUid && docUid && docUid === targetUid)
        );
      }) || null
    );
  },

  async getFeedbacksAsync(): Promise<FeedbackItem[]> {
    try {
      const items = (await storeList(FEEDBACK)).map(normalizeFeedback);
      return items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (err) {
      console.warn('Error fetching feedback:', err);
      return [];
    }
  },

  async getApprovedReviews(): Promise<FeedbackItem[]> {
    const all = await this.getFeedbacksAsync();
    const approved = all.filter(
      (f) => f.isApproved === true && (f.rating || f.inquiryType === 'review')
    );
    const seen = new Set<string>();
    const deduplicated: FeedbackItem[] = [];
    for (const item of approved) {
      const key = (item.userId || item.userEmail || item.id).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduplicated.push(item);
      }
    }
    return deduplicated;
  },

  async getFeaturedReviews(): Promise<FeedbackItem[]> {
    const all = await this.getApprovedReviews();
    const featured = all.filter((f) => f.isFeatured);
    return featured.length > 0 ? featured : all.slice(0, 6);
  },

  async submitFeedback(data: {
    message: string;
    rating?: number;
    name?: string;
    userId?: string;
    userEmail?: string;
    subject?: string;
    projectName?: string;
    inquiryType?: string;
    verifiedBuyer?: boolean;
  }): Promise<{ item: FeedbackItem; isUpdate: boolean }> {
    const now = new Date().toISOString();
    const existing = await this.getUserReview({
      userId: data.userId,
      userEmail: data.userEmail,
    });

    if (existing) {
      const updated = await storeUpdate(FEEDBACK, existing.id, {
        message: data.message.trim(),
        rating: data.rating !== undefined ? Number(data.rating) : existing.rating,
        name: data.name?.trim() || existing.name || 'Anonymous Builder',
        subject: data.subject?.trim() || existing.subject,
        projectName: data.projectName?.trim() || existing.projectName,
        inquiryType: data.inquiryType || existing.inquiryType || 'review',
        updatedAt: now,
      });
      return { item: normalizeFeedback(updated), isUpdate: true };
    }

    const created = await storeCreate(FEEDBACK, {
      message: data.message.trim(),
      rating: data.rating !== undefined ? Number(data.rating) : undefined,
      name: data.name?.trim() || 'Anonymous Builder',
      userId: data.userId,
      userEmail: data.userEmail,
      subject: data.subject?.trim(),
      projectName: data.projectName?.trim(),
      inquiryType: data.inquiryType || (data.rating ? 'review' : 'feedback'),
      verifiedBuyer: false,
      isApproved: false,
      isFeatured: false,
      timestamp: now,
    });
    return { item: normalizeFeedback(created), isUpdate: false };
  },

  async submitInquiry(data: {
    name: string;
    email: string;
    inquiryType: string;
    subject: string;
    message: string;
    userId?: string;
    rating?: number;
    projectName?: string;
  }): Promise<FeedbackItem> {
    const res = await this.submitFeedback({
      name: data.name,
      userId: data.userId,
      userEmail: data.email,
      inquiryType: data.inquiryType,
      subject: data.subject,
      message: data.message,
      rating: data.rating,
      projectName: data.projectName,
    });
    return res.item;
  },

  async updateFeedback(id: string, data: Partial<FeedbackItem>): Promise<void> {
    await storeUpdate(FEEDBACK, id, data);
  },

  async clearFeedback(id: string): Promise<boolean> {
    await storeDelete(FEEDBACK, id);
    return true;
  },

  async deleteFeedback(id: string): Promise<boolean> {
    return this.clearFeedback(id);
  },

  async seedDefaultFeedbacks(): Promise<void> {
    if (import.meta.env?.PROD) {
      throw new Error('Sample feedback seeding is disabled in production.');
    }
    if (DEFAULT_FEEDBACK_ITEMS.length === 0) {
      return;
    }
    const existing = await this.getFeedbacksAsync();
    if (existing.length > 0) {
      throw new Error('Refusing to seed feedback: table is not empty.');
    }
    for (const item of DEFAULT_FEEDBACK_ITEMS) {
      await storeSet(FEEDBACK, item.id, item, false);
    }
  },

  async getRealStats(): Promise<SiteStats> {
    try {
      const [feedbacks, projects, categories] = await Promise.all([
        this.getFeedbacksAsync(),
        storeList('projects').catch(() => []),
        storeList('categories').catch(() => []),
      ]);
      const approvedFeedbacks = feedbacks.filter((f) => f.isApproved === true);
      const ratings = approvedFeedbacks.filter(
        (f) => typeof f.rating === 'number' && f.rating >= 1 && f.rating <= 5
      );
      const calculatedRating =
        ratings.length > 0
          ? Number(
              (ratings.reduce((acc, curr) => acc + (curr.rating || 0), 0) / ratings.length).toFixed(1)
            )
          : 0;
      return {
        averageRating: calculatedRating,
        totalReviews: ratings.length,
        happyCustomers: approvedFeedbacks.length,
        projectsBuilt: projects.length,
        projectCategories: categories.length,
      };
    } catch {
      return {
        averageRating: 0,
        totalReviews: 0,
        happyCustomers: 0,
        projectsBuilt: 0,
        projectCategories: 0,
      };
    }
  },
};
