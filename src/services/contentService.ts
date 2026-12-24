import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import { BRAND } from '../config/brand';
import { FaqItem, SiteAnnouncement, SiteSettings, HeroBanner } from '../types';

const FAQS = 'faqs';
const ANNOUNCEMENTS = 'announcements';
const HERO_BANNERS = 'hero_banners';
const SITE_CONTENT = 'site_content';
const SETTINGS_DOC_ID = 'site_settings';
const HERO_META_DOC_ID = 'hero_banners_meta';

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'banner-studio-showcase',
    title: 'STEM Hardware Engineering Kits',
    imageUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1400&q=80',
    linkUrl: '/projects',
    isActive: true,
    order: 1,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'banner-arduino-robotics',
    title: '12-in-1 Robotics, Sensors & IoT Project Matrix',
    imageUrl: 'https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?auto=format&fit=crop&w=1400&q=80',
    linkUrl: '/projects',
    isActive: true,
    order: 2,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'banner-iot-automation',
    title: 'Connected IoT & Smart Hardware Kits',
    imageUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1400&q=80',
    linkUrl: '/shop',
    isActive: true,
    order: 3,
    createdAt: new Date().toISOString(),
  },
];

export const defaultSettings: SiteSettings = {
  storeName: BRAND.name,
  tagline: 'Build. Learn. Invent.',
  supportEmail: BRAND.supportEmail,
  supportPhone: BRAND.supportPhone,
  currencySymbol: '₹',
  currencyCode: 'INR',
  freeShippingThreshold: 999,
  standardShippingFee: 79,
  paymentGatewayNotice: 'Secure online checkout powered by Razorpay (UPI, Cards, NetBanking).',
};

export const contentService = {
  async getFaqs(): Promise<FaqItem[]> {
    try {
      const items = await storeList(FAQS);
      return items
        .map((d) => ({
          id: d.id,
          question: d.question || '',
          answer: d.answer || '',
          category: d.category || 'General',
          order: d.order || 0,
          createdAt: d.createdAt || new Date().toISOString(),
        }))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch (error) {
      console.error('Error fetching FAQs:', error);
      return [];
    }
  },

  async createFaq(data: Omit<FaqItem, 'id' | 'createdAt'>): Promise<string> {
    const created = await storeCreate(FAQS, data);
    return created.id;
  },

  async updateFaq(id: string, data: Partial<FaqItem>): Promise<void> {
    await storeUpdate(FAQS, id, data);
  },

  async deleteFaq(id: string): Promise<void> {
    await storeDelete(FAQS, id);
  },

  async getAnnouncements(): Promise<SiteAnnouncement[]> {
    try {
      const items = await storeList(ANNOUNCEMENTS);
      return items
        .map((data) => ({
          id: data.id,
          title: data.title || '',
          message: data.message || '',
          active: Boolean(data.active),
          type: data.type || 'info',
          badgeText: data.badgeText || '',
          linkUrl: data.linkUrl || '',
          couponCode: data.couponCode || '',
          order: typeof data.order === 'number' ? data.order : 0,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
        }))
        .filter((a) => a.active)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    } catch (error) {
      console.error('Error fetching announcements:', error);
      return [];
    }
  },

  async getAllAnnouncements(): Promise<SiteAnnouncement[]> {
    try {
      const items = await storeList(ANNOUNCEMENTS, { authRequired: true });
      return items
        .map((data) => ({
          id: data.id,
          title: data.title || '',
          message: data.message || '',
          active: Boolean(data.active),
          type: data.type || 'info',
          badgeText: data.badgeText || '',
          linkUrl: data.linkUrl || '',
          couponCode: data.couponCode || '',
          order: typeof data.order === 'number' ? data.order : 0,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    } catch (error) {
      console.error('Error fetching all announcements:', error);
      return [];
    }
  },

  async createAnnouncement(data: Omit<SiteAnnouncement, 'id' | 'createdAt'>): Promise<string> {
    const created = await storeCreate(ANNOUNCEMENTS, data);
    return created.id;
  },

  async updateAnnouncement(id: string, data: Partial<SiteAnnouncement>): Promise<void> {
    await storeUpdate(ANNOUNCEMENTS, id, data);
  },

  async deleteAnnouncement(id: string): Promise<void> {
    await storeDelete(ANNOUNCEMENTS, id);
  },

  async ensureHeroBannersInitialized(): Promise<boolean> {
    return true;
  },

  async getHeroBanners(): Promise<HeroBanner[]> {
    try {
      const items = await storeList(HERO_BANNERS);
      if (!items.length) return DEFAULT_HERO_BANNERS;
      return items
        .map((data) => ({
          id: data.id,
          title: data.title || '',
          imageUrl: data.imageUrl || '',
          mobileImageUrl: data.mobileImageUrl || '',
          linkUrl: data.linkUrl || '',
          isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
          order: typeof data.order === 'number' ? data.order : 0,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
        }))
        .filter((b) => b.isActive && b.imageUrl)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch (error) {
      console.error('Error fetching hero banners:', error);
      return DEFAULT_HERO_BANNERS;
    }
  },

  async getAllHeroBanners(): Promise<HeroBanner[]> {
    try {
      const items = await storeList(HERO_BANNERS, { authRequired: true });
      return items
        .map((data) => ({
          id: data.id,
          title: data.title || '',
          imageUrl: data.imageUrl || '',
          mobileImageUrl: data.mobileImageUrl || '',
          linkUrl: data.linkUrl || '',
          isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
          order: typeof data.order === 'number' ? data.order : 0,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
        }))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch (error) {
      console.error('Error fetching all hero banners:', error);
      return [];
    }
  },

  async createHeroBanner(data: Omit<HeroBanner, 'id' | 'createdAt'>): Promise<string> {
    await storeSet(SITE_CONTENT, HERO_META_DOC_ID, { initialized: true }, true);
    const created = await storeCreate(HERO_BANNERS, data);
    return created.id;
  },

  async updateHeroBanner(id: string, data: Partial<HeroBanner>): Promise<void> {
    await storeSet(HERO_BANNERS, id, data, true);
  },

  async deleteHeroBanner(id: string): Promise<void> {
    await storeSet(SITE_CONTENT, HERO_META_DOC_ID, { initialized: true }, true);
    await storeDelete(HERO_BANNERS, id);
  },

  async seedDefaultHeroBanners(): Promise<void> {
    for (const banner of DEFAULT_HERO_BANNERS) {
      await storeSet(HERO_BANNERS, banner.id, banner, true);
    }
    await storeSet(SITE_CONTENT, HERO_META_DOC_ID, { initialized: true, resetAt: new Date().toISOString() }, true);
  },

  async getSiteSettings(): Promise<SiteSettings> {
    try {
      const doc = await storeGet(SITE_CONTENT, SETTINGS_DOC_ID);
      if (doc) return { ...defaultSettings, ...doc };
      return defaultSettings;
    } catch (error) {
      console.error('Error fetching site settings:', error);
      return defaultSettings;
    }
  },

  async updateSiteSettings(settings: Partial<SiteSettings>): Promise<void> {
    await storeSet(SITE_CONTENT, SETTINGS_DOC_ID, settings, true);
  },
};
