import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Project } from '../types';
import { SwrCache } from '../utils/catalogCache';

const PROJECTS = 'projects';
const publishedProjectsCache = new SwrCache<Project[]>({
  ttlMs: 60_000,
  staleMs: 5 * 60_000,
});

const mapProject = (data: Record<string, any>): Project => ({
  id: data.id || '',
  title: data.title || '',
  slug: data.slug || data.id || '',
  shortDescription: data.shortDescription || '',
  description: data.description || '',
  coverImage: data.coverImage || data.thumbnail || '',
  gallery: Array.isArray(data.gallery) ? data.gallery : [],
  difficulty: data.difficulty || 'Beginner',
  estimatedBuildTime: data.estimatedBuildTime || data.estimatedTime || '',
  targetAge: data.targetAge || data.recommendedAge || '',
  category: data.category || '',
  price: typeof data.price === 'number' ? data.price : 1999,
  compareAtPrice: data.compareAtPrice || data.originalPrice,
  originalPrice: data.originalPrice || data.compareAtPrice,
  stock: typeof data.stock === 'number' ? data.stock : 10,
  sku: data.sku || '',
  kitContents: Array.isArray(data.kitContents)
    ? data.kitContents
    : Array.isArray(data.requiredComponents)
    ? data.requiredComponents.map((c: any) => ({
        name: c.name || '',
        quantity: c.quantity || 1,
        description: c.description || '',
        isIncluded: c.isRequired !== false,
      }))
    : [],
  specifications: Array.isArray(data.specifications)
    ? data.specifications
    : data.specifications && typeof data.specifications === 'object'
    ? Object.entries(data.specifications).map(([label, value]) => ({
        label,
        value: String(value),
      }))
    : [],
  learningObjectives: Array.isArray(data.learningObjectives) ? data.learningObjectives : [],
  concepts: Array.isArray(data.concepts) ? data.concepts : [],
  skills: Array.isArray(data.skills) ? data.skills : [],
  requiredComponents: Array.isArray(data.requiredComponents) ? data.requiredComponents : [],
  optionalComponents: Array.isArray(data.optionalComponents) ? data.optionalComponents : [],
  safetyNotes: data.safetyNotes || '',
  buildSteps: Array.isArray(data.buildSteps) ? data.buildSteps : [],
  wiringInformation: data.wiringInformation || {},
  code: data.code || null,
  testingInstructions: data.testingInstructions || {},
  troubleshooting: Array.isArray(data.troubleshooting) ? data.troubleshooting : [],
  labEnabled: Boolean(data.labEnabled),
  modules: Array.isArray(data.modules) ? data.modules : [],
  metaTitle: data.metaTitle || '',
  metaDescription: data.metaDescription || '',
  status: data.status || 'draft',
  thumbnail: data.thumbnail || data.coverImage || '',
  estimatedTime: data.estimatedTime || data.estimatedBuildTime || '',
  recommendedAge: data.recommendedAge || data.targetAge || '',
  components: Array.isArray(data.components) ? data.components : [],
  productId: data.productId || '',
  featured: Boolean(data.featured),
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

export const projectService = {
  getCachedPublishedProjects(): Project[] | null {
    return publishedProjectsCache.peek();
  },

  getCachedProjectById(id: string): Project | null {
    const cached = publishedProjectsCache.peek();
    if (!cached) return null;
    return cached.find((p) => p.id === id) || null;
  },

  invalidateCache(): void {
    publishedProjectsCache.invalidate();
  },

  async getPublishedProjects(options?: { forceRefresh?: boolean }): Promise<Project[]> {
    try {
      return await publishedProjectsCache.getOrFetch(
        async () => {
          const list = (await storeList(PROJECTS))
            .map(mapProject)
            .filter((p) => p.status === 'published');
          return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        },
        { force: options?.forceRefresh }
      );
    } catch (error) {
      console.error('Error fetching published projects:', error);
      return publishedProjectsCache.peek() || [];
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
      const published = await this.getPublishedProjects();
      const hit = published.find((p) => p.slug === slug || p.id === slug);
      if (hit) return hit;
      const all = (await storeList(PROJECTS)).map(mapProject);
      return all.find((p) => p.slug === slug || p.id === slug) || null;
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
    const created = await storeCreate(PROJECTS, data);
    publishedProjectsCache.invalidate();
    return created.id;
  },

  async updateProject(id: string, data: Partial<Project>): Promise<void> {
    await storeUpdate(PROJECTS, id, data);
    publishedProjectsCache.invalidate();
  },

  async deleteProject(id: string): Promise<void> {
    await storeDelete(PROJECTS, id);
    publishedProjectsCache.invalidate();
  },
};
