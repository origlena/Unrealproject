import crypto from 'node:crypto';
import { rowToDocument } from './storePolicy.js';
import { CATALOG_MEDIA_BUCKET, extractCatalogObjectPath } from './storage.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value?: unknown): boolean {
  if (typeof value !== 'string') return false;
  return UUID_REGEX.test(value.trim());
}

export function slugifyTitle(text?: unknown): string {
  const raw = typeof text === 'string' ? text : String(text || '');
  return raw
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function cleanOptionalSlug(value?: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lowered = trimmed.toLowerCase();
  if (['null', 'undefined', 'none', 'n/a', 'na', '-', 'false', 'true'].includes(lowered)) {
    return null;
  }
  return trimmed;
}

/**
 * Resolves a safe SEO slug for a product or project row.
 * - Never overwrites an existing clean (non-UUID) slug with a UUID or empty string.
 * - Auto-slugifies from title/name when creating a new record with an empty/missing slug.
 * - Allows updating from one clean SEO slug to another clean SEO slug.
 */
export function resolveEntitySlug(params: {
  incomingSlug?: unknown;
  existingSlug?: unknown;
  title?: unknown;
  id?: string;
  isCreate?: boolean;
}): string {
  const incoming = cleanOptionalSlug(params.incomingSlug);
  const existing = cleanOptionalSlug(params.existingSlug);
  const fromTitle = slugifyTitle(params.title);

  const existingIsClean = Boolean(existing && !isUuidString(existing));
  const incomingIsClean = Boolean(incoming && !isUuidString(incoming));

  if (incomingIsClean) {
    return slugifyTitle(incoming!) || incoming!;
  }

  // Never let a UUID overwrite an existing clean SEO slug on edit
  if (existingIsClean) {
    return existing!;
  }

  // If creating or repairing a row that only has a UUID/empty slug, derive from title
  if (fromTitle) {
    return fromTitle;
  }

  if (incoming) return incoming;
  if (existing) return existing;
  return params.id ? String(params.id) : '';
}

/**
 * Resolves the authoritative linked Digital Lab slug for a kit product.
 * Prefers clean non-UUID linkedProjectSlug -> projectSlug -> product slug -> slugify(name).
 */
export function resolveKitProjectSlug(
  productData: Record<string, any> | null | undefined,
  existingProductRow?: Record<string, any> | null
): string {
  const d = productData && typeof productData === 'object' ? productData : {};
  const existingData =
    existingProductRow?.data && typeof existingProductRow.data === 'object'
      ? existingProductRow.data
      : {};

  const candidates = [
    d.linkedProjectSlug,
    d.projectSlug,
    existingData.linkedProjectSlug,
    existingData.projectSlug,
    d.slug,
    existingProductRow?.slug,
    existingData.slug,
  ];

  for (const candidate of candidates) {
    const clean = cleanOptionalSlug(candidate);
    if (clean && !isUuidString(clean)) {
      return clean;
    }
  }

  const fromName = slugifyTitle(d.name || d.title || existingProductRow?.name || existingData.name);
  if (fromName) return fromName;

  for (const candidate of candidates) {
    const clean = cleanOptionalSlug(candidate);
    if (clean) return clean;
  }

  return String(existingProductRow?.id || d.id || '').trim();
}

/**
 * Determines whether a product payload represents a Project Kit or Spare Part.
 * Explicitly respects switching a kit back to 'part' when the caller passes productType='part'
 * or product_type='part' (without getting overridden by a stale linkedProjectSlug).
 */
export function resolveEffectiveProductType(
  incomingData: Record<string, any> | null | undefined,
  explicitPatch?: Record<string, any> | null
): 'kit' | 'part' {
  const patch = explicitPatch && typeof explicitPatch === 'object' ? explicitPatch : null;
  if (patch) {
    const patchType = String(patch.product_type ?? patch.productType ?? '')
      .trim()
      .toLowerCase();
    if (patchType === 'part') return 'part';
    if (patchType === 'kit') return 'kit';
  }

  const d = incomingData && typeof incomingData === 'object' ? incomingData : {};
  const rawType = String(d.product_type ?? d.productType ?? '')
    .trim()
    .toLowerCase();
  if (rawType === 'part') return 'part';
  if (rawType === 'kit') return 'kit';

  const linked = cleanOptionalSlug(d.linkedProjectSlug ?? d.projectSlug);
  return linked ? 'kit' : 'part';
}

const PRESERVED_CURRICULUM_FIELDS = [
  'curriculumSteps',
  'curriculum',
  'steps',
  'submissionPrompt',
  'modules',
  'lessons',
  'buildSteps',
  'wiringInformation',
  'wiringNotes',
  'interactiveWiringDiagram',
  'code',
  'testingInstructions',
  'troubleshooting',
  'vivaQuestions',
  'concepts',
  'skills',
  'requiredComponents',
  'optionalComponents',
  'learningObjectives',
  'safetyNotes',
  'metaTitle',
  'metaDescription',
  'faqs',
] as const;

function hasMeaningfulValue(val: unknown): boolean {
  if (val == null) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.keys(val as Record<string, unknown>).length > 0;
  return true;
}

/**
 * Pure builder producing the upserted public.projects row payload from a kit product row.
 * Always preserves existing curriculum JSON fields so commerce metadata updates
 * (price, stock, title, image, status) NEVER wipe Digital Lab content.
 */
export function buildProjectRowFromProductKit(
  productRow: Record<string, any>,
  existingProjectRow?: Record<string, any> | null
): { id: string; columns: Record<string, any> } {
  const nowIso = new Date().toISOString();
  const prodData =
    productRow?.data && typeof productRow.data === 'object' ? productRow.data : {};
  const existingData =
    existingProjectRow?.data && typeof existingProjectRow.data === 'object'
      ? existingProjectRow.data
      : {};

  const projectSlug = resolveKitProjectSlug(prodData, productRow);
  const id = String(
    existingProjectRow?.id ||
      cleanOptionalSlug(prodData.projectId) ||
      crypto.randomUUID()
  ).trim();

  const title = String(
    prodData.name ||
      productRow.name ||
      existingProjectRow?.title ||
      existingData.title ||
      'Project Kit'
  ).trim();

  const category = String(
    prodData.categoryName ||
      prodData.category ||
      existingProjectRow?.category ||
      existingData.category ||
      'Robotics & Automation'
  ).trim();

  const difficulty = String(
    prodData.difficulty ||
      existingProjectRow?.difficulty ||
      existingData.difficulty ||
      'Beginner'
  ).trim();

  const status = String(
    productRow.status ||
      prodData.status ||
      existingProjectRow?.status ||
      existingData.status ||
      'draft'
  ).trim();

  const rawPrice = Number(productRow.price ?? prodData.price ?? existingProjectRow?.price ?? 0);
  const price = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;

  const rawCompare =
    prodData.compareAtPrice ?? existingData.compareAtPrice ?? existingData.originalPrice;
  const compareAtPrice =
    rawCompare !== undefined && rawCompare !== null && Number.isFinite(Number(rawCompare))
      ? Number(rawCompare)
      : undefined;

  const rawStock = Number(productRow.stock ?? prodData.stock ?? existingProjectRow?.stock ?? 0);
  const stock = Number.isFinite(rawStock) ? Math.max(0, Math.floor(rawStock)) : 0;

  const featured = Boolean(
    productRow.featured ?? prodData.featured ?? existingProjectRow?.featured ?? false
  );

  const coverImage = String(
    prodData.thumbnail ||
      (Array.isArray(prodData.images) && prodData.images[0]) ||
      existingData.coverImage ||
      existingData.thumbnail ||
      ''
  ).trim();

  const gallery =
    Array.isArray(prodData.images) && prodData.images.length > 0
      ? prodData.images
      : Array.isArray(existingData.gallery)
        ? existingData.gallery
        : coverImage
          ? [coverImage]
          : [];

  const nextData: Record<string, any> = {
    ...existingData,
    id,
    title,
    slug: projectSlug,
    shortDescription:
      cleanOptionalSlug(prodData.shortDescription) ??
      cleanOptionalSlug(existingData.shortDescription) ??
      '',
    description:
      cleanOptionalSlug(prodData.description) ??
      cleanOptionalSlug(existingData.description) ??
      '',
    coverImage,
    thumbnail: coverImage,
    gallery,
    category,
    difficulty,
    status,
    price,
    ...(compareAtPrice !== undefined ? { compareAtPrice, originalPrice: compareAtPrice } : {}),
    stock,
    sku: String(prodData.sku || existingData.sku || '').trim(),
    featured,
    productId: String(productRow.id),
    targetAge: String(
      prodData.recommendedClass || existingData.targetAge || existingData.recommendedAge || ''
    ).trim(),
    recommendedAge: String(
      prodData.recommendedClass || existingData.recommendedAge || existingData.targetAge || ''
    ).trim(),
    estimatedBuildTime: String(
      prodData.estimatedBuildTime ||
        existingData.estimatedBuildTime ||
        existingData.estimatedTime ||
        '45 mins'
    ).trim(),
    estimatedTime: String(
      prodData.estimatedBuildTime ||
        existingData.estimatedTime ||
        existingData.estimatedBuildTime ||
        '45 mins'
    ).trim(),
    kitContents: hasMeaningfulValue(existingData.kitContents)
      ? existingData.kitContents
      : Array.isArray(prodData.includedItems)
        ? prodData.includedItems.map((name: any) =>
            typeof name === 'string'
              ? { name, quantity: 1, description: '', isIncluded: true }
              : name
          )
        : [],
    labEnabled:
      typeof existingData.labEnabled === 'boolean'
        ? existingData.labEnabled
        : Array.isArray(existingData.modules) && existingData.modules.length > 0,
    createdAt: existingData.createdAt || existingProjectRow?.created_at || nowIso,
    updatedAt: nowIso,
  };

  // Strictly guarantee preserved curriculum fields stay intact if already present
  for (const field of PRESERVED_CURRICULUM_FIELDS) {
    if (hasMeaningfulValue(existingData[field])) {
      nextData[field] = existingData[field];
    } else if (!hasMeaningfulValue(nextData[field]) && hasMeaningfulValue(prodData[field])) {
      nextData[field] = prodData[field];
    }
  }

  // Ensure modules array is always defined
  if (!Array.isArray(nextData.modules)) {
    nextData.modules = [];
  }

  return {
    id,
    columns: {
      id,
      slug: projectSlug,
      title,
      category: category || null,
      difficulty: difficulty || null,
      status,
      price,
      stock,
      featured,
      data: nextData,
    },
  };
}

export interface SyncKitResult {
  productId: string;
  projectId: string;
  slug: string;
  title: string;
  status: string;
  action: 'created' | 'updated';
}

export async function findLinkedProjectForProduct(
  supabase: any,
  productRow: Record<string, any>
): Promise<Record<string, any> | null> {
  const prodData =
    productRow?.data && typeof productRow.data === 'object' ? productRow.data : {};
  const kitSlug = resolveKitProjectSlug(prodData, productRow);
  const directProjectId = cleanOptionalSlug(prodData.projectId);

  if (directProjectId) {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .eq('id', directProjectId)
      .maybeSingle();
    if (data) return data;
  }

  if (kitSlug) {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .eq('slug', kitSlug)
      .maybeSingle();
    if (data) return data;
  }

  const { data: allProjs } = await supabase
    .from('projects')
    .select('*')
    .limit(500);
  if (Array.isArray(allProjs)) {
    const match = allProjs.find(
      (p: any) =>
        String(p?.data?.productId || '') === String(productRow.id) ||
        (kitSlug && String(p?.slug || '').toLowerCase() === kitSlug.toLowerCase()) ||
        (kitSlug && String(p?.data?.slug || '').toLowerCase() === kitSlug.toLowerCase())
    );
    if (match) return match;
  }

  return null;
}

/**
 * Upserts a matching public.projects row for a product_type='kit' product row,
 * preserving all existing curriculum JSON fields, and links product.data.projectId /
 * linkedProjectSlug / projectSlug back on the product row if needed.
 */
export async function syncProductKitToProject(
  supabase: any,
  productRow: Record<string, any>
): Promise<SyncKitResult | null> {
  if (!productRow?.id) return null;
  const prodData =
    productRow?.data && typeof productRow.data === 'object' ? productRow.data : {};
  const effectiveType = resolveEffectiveProductType(
    { ...prodData, product_type: productRow.product_type },
    null
  );
  if (effectiveType !== 'kit') return null;

  const existingProject = await findLinkedProjectForProduct(supabase, productRow);
  const built = buildProjectRowFromProductKit(productRow, existingProject);

  let savedProject: any = null;
  let action: 'created' | 'updated' = existingProject ? 'updated' : 'created';

  if (existingProject?.id) {
    const { id: _ignoreId, ...updateCols } = built.columns;
    const { data, error } = await supabase
      .from('projects')
      .update(updateCols)
      .eq('id', existingProject.id)
      .select('*')
      .single();
    if (error) throw error;
    savedProject = data;
  } else {
    const { data, error } = await supabase
      .from('projects')
      .upsert(built.columns)
      .select('*')
      .single();
    if (error) throw error;
    savedProject = data;
  }

  // Mirror linkedProjectSlug, projectSlug, and projectId back onto the product row
  const expectedSlug = built.columns.slug;
  const expectedProjectId = String(savedProject?.id || built.id);
  const needsProductLinkUpdate =
    prodData.projectId !== expectedProjectId ||
    prodData.linkedProjectSlug !== expectedSlug ||
    prodData.projectSlug !== expectedSlug ||
    (isUuidString(productRow.slug) && !isUuidString(expectedSlug));

  if (needsProductLinkUpdate) {
    const patchedProductData = {
      ...prodData,
      productType: 'kit',
      product_type: 'kit',
      projectId: expectedProjectId,
      linkedProjectSlug: expectedSlug,
      projectSlug: expectedSlug,
    };
    await supabase
      .from('products')
      .update({ data: patchedProductData })
      .eq('id', productRow.id);
  }

  return {
    productId: String(productRow.id),
    projectId: expectedProjectId,
    slug: expectedSlug,
    title: built.columns.title,
    status: built.columns.status,
    action,
  };
}

export async function syncAllKitsToProjects(supabase: any): Promise<{
  synced: number;
  skipped: number;
  errors: Array<{ productId: string; message: string }>;
  items: SyncKitResult[];
}> {
  const { data: products, error } = await supabase
    .from('products')
    .select('*')
    .limit(500);
  if (error) throw error;

  const list = Array.isArray(products) ? products : [];
  const items: SyncKitResult[] = [];
  const errors: Array<{ productId: string; message: string }> = [];
  let skipped = 0;

  for (const row of list) {
    const prodData = row?.data && typeof row.data === 'object' ? row.data : {};
    const type = resolveEffectiveProductType({
      ...prodData,
      product_type: row.product_type,
    });
    if (type !== 'kit') {
      skipped += 1;
      continue;
    }
    try {
      const result = await syncProductKitToProject(supabase, row);
      if (result) {
        items.push(result);
      } else {
        skipped += 1;
      }
    } catch (err: any) {
      errors.push({
        productId: String(row?.id || 'unknown'),
        message: err?.message || 'Failed to sync kit to Digital Lab project.',
      });
    }
  }

  return {
    synced: items.length,
    skipped,
    errors,
    items,
  };
}

export interface AdminCatalogKitItem {
  id: string;
  productId: string;
  projectId: string | null;
  slug: string;
  linkedProjectSlug: string;
  sku: string;
  name: string;
  title: string;
  category: string;
  difficulty: string;
  status: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  featured: boolean;
  coverImage: string;
  shortDescription: string;
  description: string;
  targetAge: string;
  estimatedBuildTime: string;
  labSynced: boolean;
  labEnabled: boolean;
  moduleCount: number;
  kitContentsCount: number;
  modules: any[];
  project: Record<string, any> | null;
  product: Record<string, any>;
}

/**
 * Returns ALL product_type='kit' rows from public.products (draft + published),
 * strictly EXCLUDING product_type='part', enriched with their linked public.projects record.
 */
export async function listAdminCatalogKits(supabase: any): Promise<AdminCatalogKitItem[]> {
  const [prodRes, projRes] = await Promise.all([
    supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  if (prodRes.error) throw prodRes.error;
  if (projRes.error) throw projRes.error;

  const productRows = Array.isArray(prodRes.data) ? prodRes.data : [];
  const projectRows = Array.isArray(projRes.data) ? projRes.data : [];

  const projById = new Map<string, any>();
  const projBySlug = new Map<string, any>();
  const projByProductId = new Map<string, any>();

  for (const proj of projectRows) {
    if (proj?.id) projById.set(String(proj.id), proj);
    const pSlug = cleanOptionalSlug(proj?.slug || proj?.data?.slug);
    if (pSlug) projBySlug.set(pSlug.toLowerCase(), proj);
    const linkedProdId = cleanOptionalSlug(proj?.data?.productId);
    if (linkedProdId) projByProductId.set(linkedProdId, proj);
  }

  const kits: AdminCatalogKitItem[] = [];

  for (const row of productRows) {
    const prodDoc = rowToDocument(row);
    const type = resolveEffectiveProductType({
      ...prodDoc,
      product_type: row.product_type,
    });
    if (type !== 'kit') continue;

    const kitSlug = resolveKitProjectSlug(prodDoc, row);
    const linkedProj =
      (prodDoc.projectId ? projById.get(String(prodDoc.projectId)) : undefined) ||
      projByProductId.get(String(row.id)) ||
      (kitSlug ? projBySlug.get(kitSlug.toLowerCase()) : undefined) ||
      null;

    const projDoc = linkedProj ? rowToDocument(linkedProj) : null;
    const modules = Array.isArray(projDoc?.modules) ? projDoc.modules : [];
    const kitContents =
      Array.isArray(projDoc?.kitContents) && projDoc.kitContents.length > 0
        ? projDoc.kitContents
        : Array.isArray(prodDoc.includedItems)
          ? prodDoc.includedItems
          : [];

    const coverImage = String(
      prodDoc.thumbnail ||
        (Array.isArray(prodDoc.images) && prodDoc.images[0]) ||
        projDoc?.coverImage ||
        projDoc?.thumbnail ||
        ''
    ).trim();

    kits.push({
      id: String(row.id),
      productId: String(row.id),
      projectId: projDoc ? String(projDoc.id) : null,
      slug: String(prodDoc.slug || kitSlug || row.id),
      linkedProjectSlug: kitSlug,
      sku: String(prodDoc.sku || '').trim(),
      name: String(prodDoc.name || row.name || projDoc?.title || 'Project Kit'),
      title: String(prodDoc.name || row.name || projDoc?.title || 'Project Kit'),
      category: String(prodDoc.categoryName || prodDoc.category || projDoc?.category || 'Project Kit'),
      difficulty: String(prodDoc.difficulty || projDoc?.difficulty || 'Beginner'),
      status: String(row.status || prodDoc.status || 'draft'),
      price: Number(row.price ?? prodDoc.price ?? 0) || 0,
      compareAtPrice: prodDoc.compareAtPrice != null ? Number(prodDoc.compareAtPrice) : undefined,
      stock: Number(row.stock ?? prodDoc.stock ?? 0) || 0,
      featured: Boolean(row.featured ?? prodDoc.featured),
      coverImage,
      shortDescription: String(prodDoc.shortDescription || projDoc?.shortDescription || ''),
      description: String(prodDoc.description || projDoc?.description || ''),
      targetAge: String(prodDoc.recommendedClass || projDoc?.targetAge || ''),
      estimatedBuildTime: String(prodDoc.estimatedBuildTime || projDoc?.estimatedBuildTime || '45 mins'),
      labSynced: Boolean(projDoc),
      labEnabled: Boolean(projDoc?.labEnabled || modules.length > 0),
      moduleCount: modules.length,
      kitContentsCount: kitContents.length,
      modules,
      project: projDoc,
      product: prodDoc,
    });
  }

  return kits;
}

export interface UnifiedDeleteResult {
  ok: true;
  collection: 'products' | 'projects';
  id: string;
  deletedProductIds: string[];
  deletedProjectIds: string[];
  removedMediaPaths: string[];
}

export interface UnifiedDeleteFailure {
  ok: false;
  status: number;
  error: string;
}

function addMediaPathIfValid(target: Set<string>, value: unknown): void {
  if (typeof value !== 'string') return;
  const trimmed = value.trim();
  if (!trimmed) return;
  const objectPath = extractCatalogObjectPath(trimmed);
  if (objectPath) target.add(objectPath);
}

/**
 * Extracts all catalog-media storage object paths referenced by a product or project row.
 * Ignores external URLs and non-catalog-media assets.
 */
export function collectItemMediaPaths(row: Record<string, any> | null | undefined): string[] {
  if (!row || typeof row !== 'object') return [];
  const d = row.data && typeof row.data === 'object' ? row.data : {};
  const paths = new Set<string>();

  for (const field of [
    row.thumbnail,
    row.cover_image,
    row.image,
    d.thumbnail,
    d.coverImage,
    d.image,
    d.bannerImage,
  ]) {
    addMediaPathIfValid(paths, field);
  }

  for (const list of [row.images, d.images, d.gallery]) {
    if (Array.isArray(list)) {
      for (const item of list) {
        addMediaPathIfValid(paths, typeof item === 'string' ? item : item?.url);
      }
    }
  }

  return Array.from(paths);
}

function rowMatchesIdOrSlug(
  row: Record<string, any>,
  collection: 'products' | 'projects',
  needle: string
): boolean {
  const lower = needle.toLowerCase();
  const d = row?.data && typeof row.data === 'object' ? row.data : {};
  if (String(row?.id || '').trim() === needle) return true;
  if (cleanOptionalSlug(row?.slug)?.toLowerCase() === lower) return true;
  if (cleanOptionalSlug(d.slug)?.toLowerCase() === lower) return true;

  if (collection === 'products') {
    if (cleanOptionalSlug(d.linkedProjectSlug)?.toLowerCase() === lower) return true;
    if (cleanOptionalSlug(d.projectSlug)?.toLowerCase() === lower) return true;
    if (cleanOptionalSlug(d.projectId) === needle) return true;
  } else {
    if (cleanOptionalSlug(d.productId) === needle) return true;
    if (cleanOptionalSlug(d.linkedProductId) === needle) return true;
    if (cleanOptionalSlug(d.linkedProductSlug)?.toLowerCase() === lower) return true;
  }
  return false;
}

/**
 * Deletes a catalog item cleanly across public.products <-> public.projects via service_role.
 * - Matches by id, slug, or linked cross-table identifier.
 * - Spare parts (product_type='part') NEVER cascade-delete unrelated projects.
 * - Returns HTTP 404 when neither table contains a matching row (never a fake 200 OK).
 * - Cleans up orphaned catalog-media Storage objects ONLY AFTER DB deletion succeeds.
 */
export async function deleteUnifiedCatalogItem(params: {
  supabase: any;
  collection: 'products' | 'projects';
  idOrSlug: string;
  storageRemoveFn?: (paths: string[]) => Promise<any>;
}): Promise<UnifiedDeleteResult | UnifiedDeleteFailure> {
  const { supabase, collection } = params;
  const needle = String(params.idOrSlug || '').trim();
  if (!needle) {
    return { ok: false, status: 404, error: 'Item not found.' };
  }

  const [prodRes, projRes] = await Promise.all([
    supabase.from('products').select('*').limit(1000),
    supabase.from('projects').select('*').limit(1000),
  ]);
  if (prodRes.error) throw prodRes.error;
  if (projRes.error) throw projRes.error;

  const allProducts: any[] = Array.isArray(prodRes.data) ? prodRes.data : [];
  const allProjects: any[] = Array.isArray(projRes.data) ? projRes.data : [];

  const matchedProducts = new Map<string, any>();
  const matchedProjects = new Map<string, any>();

  if (collection === 'products') {
    for (const row of allProducts) {
      if (row?.id && rowMatchesIdOrSlug(row, 'products', needle)) {
        matchedProducts.set(String(row.id), row);
      }
    }

    // If caller accidentally passed a project.id to DELETE /api/store/products/:id, resolve it too
    if (matchedProducts.size === 0) {
      for (const proj of allProjects) {
        if (proj?.id && rowMatchesIdOrSlug(proj, 'projects', needle)) {
          matchedProjects.set(String(proj.id), proj);
        }
      }
    }
  } else {
    for (const proj of allProjects) {
      if (proj?.id && rowMatchesIdOrSlug(proj, 'projects', needle)) {
        matchedProjects.set(String(proj.id), proj);
      }
    }

    // If caller accidentally passed a product.id to DELETE /api/store/projects/:id, resolve it too
    if (matchedProjects.size === 0) {
      for (const row of allProducts) {
        if (row?.id && rowMatchesIdOrSlug(row, 'products', needle)) {
          matchedProducts.set(String(row.id), row);
        }
      }
    }
  }

  // Cascade links: ONLY for Kits (never cascade a Spare Part to unrelated projects)
  const expandKitLinks = () => {
    const productSlugs = new Set<string>();
    const linkedProjSlugs = new Set<string>();
    const linkedProjIds = new Set<string>();
    const kitProductIds = new Set<string>();

    for (const prod of matchedProducts.values()) {
      const d = prod?.data && typeof prod.data === 'object' ? prod.data : {};
      const type = resolveEffectiveProductType({ ...d, product_type: prod.product_type });
      if (type !== 'kit') continue;

      kitProductIds.add(String(prod.id));
      const pSlug = cleanOptionalSlug(prod.slug || d.slug);
      if (pSlug) productSlugs.add(pSlug.toLowerCase());
      const lSlug = cleanOptionalSlug(d.linkedProjectSlug || d.projectSlug);
      if (lSlug) linkedProjSlugs.add(lSlug.toLowerCase());
      const lProjId = cleanOptionalSlug(d.projectId);
      if (lProjId) linkedProjIds.add(lProjId);
    }

    for (const proj of allProjects) {
      const pid = String(proj?.id || '');
      if (!pid || matchedProjects.has(pid)) continue;
      const d = proj?.data && typeof proj.data === 'object' ? proj.data : {};
      const projSlug = cleanOptionalSlug(proj.slug || d.slug)?.toLowerCase();
      const projLinkedProdId = cleanOptionalSlug(d.productId || d.linkedProductId);
      const projLinkedProdSlug = cleanOptionalSlug(d.linkedProductSlug)?.toLowerCase();

      if (
        linkedProjIds.has(pid) ||
        (projLinkedProdId && kitProductIds.has(projLinkedProdId)) ||
        (projSlug && (linkedProjSlugs.has(projSlug) || productSlugs.has(projSlug))) ||
        (projLinkedProdSlug && productSlugs.has(projLinkedProdSlug))
      ) {
        matchedProjects.set(pid, proj);
      }
    }

    // Reverse cascade: project -> linked kit product(s)
    const projIds = new Set<string>(Array.from(matchedProjects.keys()));
    const projSlugs = new Set<string>();
    const projLinkedProdIds = new Set<string>();
    const projLinkedProdSlugs = new Set<string>();

    for (const proj of matchedProjects.values()) {
      const d = proj?.data && typeof proj.data === 'object' ? proj.data : {};
      const ps = cleanOptionalSlug(proj.slug || d.slug)?.toLowerCase();
      if (ps) projSlugs.add(ps);
      const lpid = cleanOptionalSlug(d.productId || d.linkedProductId);
      if (lpid) projLinkedProdIds.add(lpid);
      const lps = cleanOptionalSlug(d.linkedProductSlug)?.toLowerCase();
      if (lps) projLinkedProdSlugs.add(lps);
    }

    for (const prod of allProducts) {
      const prodId = String(prod?.id || '');
      if (!prodId || matchedProducts.has(prodId)) continue;
      const d = prod?.data && typeof prod.data === 'object' ? prod.data : {};
      const type = resolveEffectiveProductType({ ...d, product_type: prod.product_type });
      if (type !== 'kit') continue;

      const pSlug = cleanOptionalSlug(prod.slug || d.slug)?.toLowerCase();
      const lSlug = cleanOptionalSlug(d.linkedProjectSlug || d.projectSlug)?.toLowerCase();
      const lProjId = cleanOptionalSlug(d.projectId);

      if (
        projLinkedProdIds.has(prodId) ||
        (lProjId && projIds.has(lProjId)) ||
        (lSlug && projSlugs.has(lSlug)) ||
        (pSlug && (projSlugs.has(pSlug) || projLinkedProdSlugs.has(pSlug)))
      ) {
        matchedProducts.set(prodId, prod);
      }
    }
  };

  expandKitLinks();

  if (matchedProducts.size === 0 && matchedProjects.size === 0) {
    return { ok: false, status: 404, error: 'Item not found.' };
  }

  // Gather candidate media paths BEFORE deleting DB rows
  const candidateMediaPaths = new Set<string>();
  for (const row of matchedProducts.values()) {
    for (const p of collectItemMediaPaths(row)) candidateMediaPaths.add(p);
  }
  for (const row of matchedProjects.values()) {
    for (const p of collectItemMediaPaths(row)) candidateMediaPaths.add(p);
  }

  // Execute verified DB deletes FIRST (service_role)
  const deletedProductIds: string[] = [];
  for (const prodId of matchedProducts.keys()) {
    const delRes = await supabase
      .from('products')
      .delete()
      .eq('id', prodId)
      .select('id');
    if (delRes.error) throw delRes.error;
    if (Array.isArray(delRes.data) && delRes.data.length > 0) {
      for (const r of delRes.data) {
        if (r?.id) deletedProductIds.push(String(r.id));
      }
    }
  }

  const deletedProjectIds: string[] = [];
  for (const projId of matchedProjects.keys()) {
    const delRes = await supabase
      .from('projects')
      .delete()
      .eq('id', projId)
      .select('id');
    if (delRes.error) throw delRes.error;
    if (Array.isArray(delRes.data) && delRes.data.length > 0) {
      for (const r of delRes.data) {
        if (r?.id) deletedProjectIds.push(String(r.id));
      }
    }
  }

  if (deletedProductIds.length === 0 && deletedProjectIds.length === 0) {
    return { ok: false, status: 404, error: 'Item not found or already deleted.' };
  }

  // Best-effort cleanup of catalog-media files belonging EXCLUSIVELY to the deleted item(s)
  const removedMediaPaths: string[] = [];
  if (candidateMediaPaths.size > 0) {
    const deletedProdSet = new Set(deletedProductIds);
    const deletedProjSet = new Set(deletedProjectIds);
    const stillReferenced = new Set<string>();

    for (const row of allProducts) {
      if (deletedProdSet.has(String(row?.id || ''))) continue;
      for (const p of collectItemMediaPaths(row)) stillReferenced.add(p);
    }
    for (const row of allProjects) {
      if (deletedProjSet.has(String(row?.id || ''))) continue;
      for (const p of collectItemMediaPaths(row)) stillReferenced.add(p);
    }

    const exclusivePaths = Array.from(candidateMediaPaths).filter((p) => !stillReferenced.has(p));
    if (exclusivePaths.length > 0) {
      try {
        if (params.storageRemoveFn) {
          await params.storageRemoveFn(exclusivePaths);
          removedMediaPaths.push(...exclusivePaths);
        } else if (typeof supabase?.storage?.from === 'function') {
          const storageRes = await supabase.storage
            .from(CATALOG_MEDIA_BUCKET)
            .remove(exclusivePaths);
          if (!storageRes?.error) {
            removedMediaPaths.push(...exclusivePaths);
          } else {
            console.warn('[deleteUnifiedCatalogItem] Storage cleanup warning:', storageRes.error?.message || storageRes.error);
          }
        }
      } catch (storageErr: any) {
        console.warn('[deleteUnifiedCatalogItem] Non-fatal storage cleanup error:', storageErr?.message || storageErr);
      }
    }
  }

  return {
    ok: true,
    collection,
    id: needle,
    deletedProductIds,
    deletedProjectIds,
    removedMediaPaths,
  };
}
