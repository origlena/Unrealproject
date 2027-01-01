import {
  storeCreate,
  storeDelete,
  StoreDeleteResponse,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { DifficultyLevel, Project, ProjectStatus } from '../types';
import { doesRowMatchSlug, resolveCanonicalSlug } from '../config/slugAliases';
import { SwrCache } from '../utils/catalogCache';
import { normalizeItemList, safeString, safeTimestampMs } from '../utils/catalog';

const PROJECTS = 'projects';
const publishedProjectsCache = new SwrCache<Project[]>({
  ttlMs: 60_000,
  staleMs: 5 * 60_000,
});

export const normalizeProjectRecord = (raw: Record<string, any>): Project => {
  const data = raw && typeof raw === 'object' ? raw : {};
  const safeRequiredComponents = Array.isArray(data.requiredComponents)
    ? data.requiredComponents
        .filter((c: any) => c && typeof c === 'object')
        .map((c: any) => ({
          ...c,
          name: safeString(c.name),
          quantity: c.quantity ?? 1,
          description: safeString(c.description),
        }))
        .filter((c: any) => c.name.trim().length > 0)
    : [];
  const safeKitContents = Array.isArray(data.kitContents)
    ? data.kitContents
        .filter((k: any) => k && typeof k === 'object')
        .map((k: any) => ({
          ...k,
          name: safeString(k.name),
          quantity: Number(k.quantity) || 1,
          description: safeString(k.description),
          isIncluded: k.isIncluded !== false,
        }))
        .filter((k: any) => k.name.trim().length > 0)
    : safeRequiredComponents.map((c: any) => ({
        name: safeString(c.name),
        quantity: Number(c.quantity) || 1,
        description: safeString(c.description),
        isIncluded: c.isRequired !== false,
      }));
  return {
    id: safeString(data.id),
    title: safeString(data.title, 'Project Kit'),
    slug: safeString(data.slug) || safeString(data.id),
    shortDescription: safeString(data.shortDescription),
    description: safeString(data.description),
    coverImage: safeString(data.coverImage) || safeString(data.thumbnail),
    gallery: Array.isArray(data.gallery) ? data.gallery.filter((x) => typeof x === 'string' && x.trim()) : [],
    difficulty: (safeString(data.difficulty, 'Beginner') as DifficultyLevel) || 'Beginner',
    estimatedBuildTime: safeString(data.estimatedBuildTime) || safeString(data.estimatedTime),
    targetAge: safeString(data.targetAge) || safeString(data.recommendedAge),
    category: safeString(data.category),
    price: typeof data.price === 'number' && Number.isFinite(data.price) ? data.price : 1999,
    compareAtPrice: data.compareAtPrice || data.originalPrice,
    originalPrice: data.originalPrice || data.compareAtPrice,
    stock: typeof data.stock === 'number' && Number.isFinite(data.stock) ? data.stock : 10,
    sku: safeString(data.sku),
    kitContents: safeKitContents,
    specifications: Array.isArray(data.specifications)
      ? data.specifications
          .filter((s: any) => s && typeof s === 'object')
          .map((s: any) => ({
            label: safeString(s.label ?? s.key ?? s.name),
            value: safeString(s.value),
          }))
          .filter((s: any) => s.label || s.value)
      : data.specifications && typeof data.specifications === 'object'
      ? Object.entries(data.specifications).map(([label, value]) => ({
          label,
          value: safeString(value),
        }))
      : [],
    learningObjectives: normalizeItemList(data.learningObjectives),
    concepts: normalizeItemList(data.concepts),
    skills: normalizeItemList(data.skills),
    requiredComponents: safeRequiredComponents,
    optionalComponents: Array.isArray(data.optionalComponents) ? data.optionalComponents : [],
    safetyNotes: safeString(data.safetyNotes),
    buildSteps: Array.isArray(data.buildSteps) ? data.buildSteps : [],
    wiringInformation: data.wiringInformation || {},
    code: data.code || null,
    testingInstructions: data.testingInstructions || {},
    troubleshooting: Array.isArray(data.troubleshooting) ? data.troubleshooting : [],
    labEnabled: Boolean(data.labEnabled),
    modules: Array.isArray(data.modules) ? data.modules : [],
    metaTitle: safeString(data.metaTitle),
    metaDescription: safeString(data.metaDescription),
    status: (safeString(data.status, 'draft') as ProjectStatus) || 'draft',
    thumbnail: safeString(data.thumbnail) || safeString(data.coverImage),
    estimatedTime: safeString(data.estimatedTime) || safeString(data.estimatedBuildTime),
    recommendedAge: safeString(data.recommendedAge) || safeString(data.targetAge),
    components: normalizeItemList(data.components),
    productId: safeString(data.productId),
    featured: Boolean(data.featured),
    createdAt: safeString(data.createdAt) || new Date().toISOString(),
    updatedAt: safeString(data.updatedAt) || new Date().toISOString(),
  };
};

const mapProject = normalizeProjectRecord;

export const projectService = {
  getCachedPublishedProjects(): Project[] | null {
    return publishedProjectsCache.peek();
  },

  getCachedProjectById(id: string): Project | null {
    const cached = publishedProjectsCache.peek();
    if (!cached) return null;
    return cached.find((p) => p.id === id) || null;
  },

  getCachedProjectBySlug(slug: string): Project | null {
    const cached = publishedProjectsCache.peek();
    if (!cached) return null;
    const raw = String(slug || '').trim();
    if (!raw) return null;
    const canonical = resolveCanonicalSlug('project', raw).toLowerCase();
    return (
      cached.find((p) => p.slug === raw || p.id === raw) ||
      cached.find((p) => doesRowMatchSlug('project', p as any, raw)) ||
      cached.find((p) => resolveCanonicalSlug('project', p.slug).toLowerCase() === canonical) ||
      null
    );
  },

  invalidateCache(): void {
    publishedProjectsCache.invalidate();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage?.removeItem('cl_v6_catalog_swr_v1');
        window.sessionStorage?.removeItem('cl_v6_catalog_swr_v1');
        window.localStorage?.removeItem('cl_v4_catalog_swr_v1');
        window.sessionStorage?.removeItem('cl_v4_catalog_swr_v1');
      } catch {
        // Ignore storage errors
      }
    }
  },

  async getPublishedProjects(options?: { forceRefresh?: boolean }): Promise<Project[]> {
    try {
      return await publishedProjectsCache.getOrFetch(
        async () => {
          const rows = await storeList(PROJECTS);
          const list = (Array.isArray(rows) ? rows : [])
            .filter((row) => Boolean(row && typeof row === 'object'))
            .map(mapProject)
            .filter((p) => p.status === 'published');
          return list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
        },
        { force: options?.forceRefresh }
      );
    } catch (error) {
      console.error('Error fetching published projects:', error);
      return [];
    }
  },

  async getAllProjects(): Promise<Project[]> {
    try {
      const list = (await storeList(PROJECTS, { authRequired: true })).map(mapProject);
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching all projects:', error);
      return [];
    }
  },

  async getProjectBySlug(slug: string): Promise<Project | null> {
    try {
      const raw = String(slug || '').trim();
      if (!raw) return null;
      const canonical = resolveCanonicalSlug('project', raw).toLowerCase();
      const matchItem = (list: Project[]) =>
        list.find((p) => p.slug === raw || p.id === raw) ||
        list.find((p) => doesRowMatchSlug('project', p as any, raw)) ||
        list.find((p) => resolveCanonicalSlug('project', p.slug).toLowerCase() === canonical) ||
        null;
      const published = await this.getPublishedProjects();
      const hit = matchItem(published);
      if (hit) return hit;
      const all = (await storeList(PROJECTS)).map(mapProject);
      return matchItem(all);
    } catch (error) {
      console.error('Error getting project by slug:', error);
      return null;
    }
  },

  async getProjectById(id: string): Promise<Project | null> {
    try {
      const cached = publishedProjectsCache.peek()?.find((p) => p.id === id);
      if (cached && publishedProjectsCache.isFresh()) return cached;
      const doc = await storeGet(PROJECTS, id);
      return doc ? mapProject(doc) : cached || null;
    } catch (error) {
      console.error('Error getting project by id:', error);
      return null;
    }
  },

  async createProject(data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const isUuid = (v?: string) =>
      typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());
    const safeSlug =
      data.slug && !isUuid(data.slug)
        ? data.slug.trim()
        : (data.title || '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    const created = await storeCreate(PROJECTS, {
      ...data,
      ...(safeSlug ? { slug: safeSlug } : {}),
    });
    publishedProjectsCache.invalidate();
    return created.id;
  },

  async updateProject(id: string, data: Partial<Project>): Promise<void> {
    const isUuid = (v?: string) =>
      typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());
    const nextData: Partial<Project> = { ...data };
    if (nextData.slug !== undefined && isUuid(nextData.slug)) {
      delete nextData.slug;
    }
    await storeUpdate(PROJECTS, id, nextData);
    publishedProjectsCache.invalidate();
  },

  async deleteProject(id: string): Promise<StoreDeleteResponse> {
    const res = await storeDelete(PROJECTS, id);
    this.invalidateCache();
    return res;
  },
};
