import crypto from 'node:crypto';
import { Router } from 'express';
import {
  AuthenticatedRequest,
  defaultVerifyToken,
  isUserAdmin,
  TokenVerifier,
  VerifiedUser,
} from './authMiddleware.js';
import {
  isSupabaseMissingTableError,
  isSupabasePermissionError,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from './supabaseAdmin.js';
import {
  isDocOwnedByUser,
  isPublicRowVisible,
  isValidStoreCollection,
  rowToDocument,
  sanitizeSelfWritePayload,
  STORE_POLICIES,
  StoreCollection,
} from './storePolicy.js';
import { attachOrderLabMeta } from './orderLab.js';
import { hydrateOrdersWithProjectSlugs } from './entitlements.js';
import { checkAndNotifyLowStockForItems, notifyOrderStatusUpdated } from './notifications.js';
import {
  deleteUnifiedCatalogItem,
  resolveEffectiveProductType,
  resolveEntitySlug,
  syncProductKitToProject,
} from './catalogSync.js';
import { hasPaidOrderForFeedback } from './feedbackApi.js';

const DEFAULT_VERIFY: TokenVerifier = defaultVerifyToken;

async function getOptionalUser(
  req: AuthenticatedRequest,
  verifier: TokenVerifier
): Promise<VerifiedUser | null> {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  try {
    const user = await verifier(match[1].trim());
    return user?.uid ? user : null;
  } catch {
    return null;
  }
}

async function isEducatorOrAdmin(user: VerifiedUser): Promise<boolean> {
  if (isUserAdmin(user)) return true;
  const supabase = requireSupabaseAdmin();
  const { data } = await supabase.from('users').select('role').eq('id', user.uid).maybeSingle();
  return data?.role === 'educator' || data?.role === 'admin';
}

function handleStoreError(res: any, context: string, err: any) {
  if (err instanceof SupabaseConfigError || err?.status === 503) {
    return res.status(503).json({
      error: err.message || 'Supabase database is not configured.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }
  if (isSupabaseMissingTableError(err)) {
    console.error(`[${context}] Missing Supabase table. Run supabase/schema.sql in Supabase SQL Editor.`);
    return res.status(503).json({
      error: 'Database schema is not initialized yet. Run supabase/schema.sql in Supabase SQL Editor.',
      code: 'SUPABASE_SCHEMA_MISSING',
    });
  }
  if (isSupabasePermissionError(err)) {
    console.error(`[${context}] Missing Supabase table grants or invalid API key role. Run the latest supabase/schema.sql (including GRANT statements) in Supabase SQL Editor.`);
    return res.status(503).json({
      error: 'Database table permissions are missing or the API key role is invalid. Run the latest supabase/schema.sql (with GRANT statements) in Supabase SQL Editor and use SUPABASE_SECRET_KEY (sb_secret_...).',
      code: 'SUPABASE_PERMISSIONS_MISSING',
    });
  }
  if (err?.message === 'FORBIDDEN') {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const status = Number(err?.status) || 500;
  if (status >= 500) {
    console.error(`[${context}]`, err);
  }
  return res.status(status).json({ error: status >= 500 ? 'Database request failed.' : err.message });
}

function makeDocId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export interface StoreRouterOptions {
  supabaseOverride?: any;
  onInvalidateSeoCache?: () => void;
  storageRemoveFn?: (paths: string[]) => Promise<any>;
}

export function createStoreRouter(
  verifier: TokenVerifier = DEFAULT_VERIFY,
  options: StoreRouterOptions = {}
) {
  const router = Router();
  const getDb = () => options.supabaseOverride || requireSupabaseAdmin();

  const attachOptionalUser = async (req: AuthenticatedRequest, _res: any, next: any) => {
    req.user = (await getOptionalUser(req, verifier)) || undefined;
    next();
  };

  const requireVerifiedUser = async (req: AuthenticatedRequest, res: any, next: any) => {
    const user = await getOptionalUser(req, verifier);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.user = user;
    next();
  };

  // LIST /api/store/:collection
  router.get('/:collection', attachOptionalUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '');
    if (!isValidStoreCollection(collection)) {
      return res.status(404).json({ error: 'Unknown collection.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user || null;
    const admin = isUserAdmin(user);

    if (!policy.publicRead && !user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
      const supabase = getDb();
      const { data: rows, error } = await supabase
        .from(policy.table)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      const list = Array.isArray(rows) ? rows : [];

      const decorateDocs = async (rowsToDecorate: Array<{ row: any; strip?: readonly string[] }>) => {
        const docs = rowsToDecorate.map(({ row, strip }) =>
          rowToDocument(row, strip ? [...strip] : undefined)
        );
        if (collection !== 'orders') return docs;
        const hydrated = await hydrateOrdersWithProjectSlugs(supabase, docs);
        return hydrated.map((doc) => attachOrderLabMeta(doc));
      };

      if (admin) {
        return res.json({ items: await decorateDocs(list.map((row) => ({ row }))) });
      }

      if (collection === 'users') {
        const selfRows = list.filter((r) => r.id === user?.uid);
        return res.json({ items: await decorateDocs(selfRows.map((row) => ({ row }))) });
      }

      if (policy.publicRead) {
        const visible = list.filter(
          (r) => isPublicRowVisible(collection, r) || (user && isDocOwnedByUser(policy, r, user as any))
        );
        return res.json({
          items: await decorateDocs(
            visible.map((row) => {
              const owned = user && isDocOwnedByUser(policy, row, user as any);
              return { row, strip: owned ? undefined : policy.publicStripFields };
            })
          ),
        });
      }

      // Authenticated non-public reads: educator sees submissions
      if (
        user &&
        collection === 'submissions' &&
        (await isEducatorOrAdmin(user))
      ) {
        return res.json({ items: await decorateDocs(list.map((row) => ({ row }))) });
      }

      if (policy.authListAll && user) {
        return res.json({
          items: await decorateDocs(list.map((row) => ({ row, strip: policy.publicStripFields }))),
        });
      }

      const ownRows = list.filter((r) => isDocOwnedByUser(policy, r, user as any));
      return res.json({ items: await decorateDocs(ownRows.map((row) => ({ row }))) });
    } catch (err: any) {
      return handleStoreError(res, `GET /api/store/${collection}`, err);
    }
  });

  // GET /api/store/:collection/:id
  router.get('/:collection/:id', attachOptionalUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '');
    const id = String(req.params.id || '').trim();
    if (!isValidStoreCollection(collection) || !id) {
      return res.status(404).json({ error: 'Not found.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user || null;
    const admin = isUserAdmin(user);

    try {
      const supabase = getDb();
      let { data: row, error } = await supabase
        .from(policy.table)
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!error && !row && (collection === 'products' || collection === 'projects' || collection === 'categories')) {
        const bySlug = await supabase
          .from(policy.table)
          .select('*')
          .eq('slug', id)
          .maybeSingle();
        if (!bySlug.error && bySlug.data) {
          row = bySlug.data;
        }
      }

      if (error) throw error;
      if (!row) {
        return res.status(404).json({ error: 'Document not found.' });
      }

      const decorateOne = async (docRow: any, strip?: readonly string[]) => {
        const doc = rowToDocument(docRow, strip ? [...strip] : undefined);
        if (collection !== 'orders') return doc;
        const [hydrated] = await hydrateOrdersWithProjectSlugs(supabase, [doc]);
        return attachOrderLabMeta(hydrated || doc);
      };

      if (admin) {
        return res.json({ item: await decorateOne(row) });
      }

      if (policy.publicRead && isPublicRowVisible(collection, row)) {
        const owned = user && isDocOwnedByUser(policy, row, user as any);
        return res.json({ item: await decorateOne(row, owned ? undefined : policy.publicStripFields) });
      }

      if (!user) {
        return res.status(401).json({ error: 'Authentication required.' });
      }

      if (
        policy.authListAll ||
        isDocOwnedByUser(policy, row, user as any) ||
        (collection === 'submissions' && (await isEducatorOrAdmin(user)))
      ) {
        return res.json({ item: await decorateOne(row, policy.publicStripFields) });
      }

      return res.status(403).json({ error: 'Forbidden.' });
    } catch (err: any) {
      return handleStoreError(res, `GET /api/store/${collection}/${id}`, err);
    }
  });

  // CREATE /api/store/:collection
  router.post('/:collection', requireVerifiedUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '');
    if (!isValidStoreCollection(collection)) {
      return res.status(404).json({ error: 'Unknown collection.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user!;
    const admin = isUserAdmin(user);

    if (policy.writeMode === 'none') {
      return res.status(403).json({ error: 'This collection is managed exclusively by dedicated server APIs.' });
    }
    if (policy.writeMode === 'admin' && !admin) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    if (policy.writeMode === 'educator_or_admin' && !(await isEducatorOrAdmin(user))) {
      return res.status(403).json({ error: 'Educator or administrator access required.' });
    }

    try {
      const rawData = req.body?.data && typeof req.body.data === 'object' ? req.body.data : {};
      const id = policy.idIsOwnerUid ? user.uid : String(rawData.id || '').trim() || makeDocId();
      const nowIso = new Date().toISOString();
      const sanitized = sanitizeSelfWritePayload(collection, id, rawData, null, user as any, admin);
      const docData: Record<string, any> = {
        ...sanitized,
        id,
        createdAt: sanitized.createdAt || nowIso,
        updatedAt: nowIso,
      };
      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        docData.slug = resolveEntitySlug({
          incomingSlug: sanitized.slug,
          title: sanitized.name || sanitized.title,
          id,
          isCreate: true,
        });
      }
      if (collection === 'products') {
        const resolvedType = resolveEffectiveProductType(docData, rawData);
        docData.productType = resolvedType;
        docData.product_type = resolvedType;
        if (resolvedType === 'part') {
          docData.linkedProjectSlug = null;
          docData.projectSlug = null;
          docData.projectId = null;
        }
      }
      const supabase = getDb();
      if (collection === 'feedback' && !admin) {
        docData.isApproved = false;
        docData.isFeatured = false;
        docData.verifiedBuyer = await hasPaidOrderForFeedback(
          supabase,
          user.uid,
          docData.productId || docData.projectSlug || docData.projectName || null
        );
      }
      const cols = policy.toColumns ? policy.toColumns(id, docData) : { data: docData };
      let { data: row, error } = await supabase
        .from(policy.table)
        .insert({ id, ...cols })
        .select('*')
        .single();

      if (error) throw error;
      if (collection === 'products' && row?.product_type === 'kit') {
        try {
          await syncProductKitToProject(supabase, row);
          const refreshed = await supabase.from('products').select('*').eq('id', row.id).maybeSingle();
          if (!refreshed.error && refreshed.data) row = refreshed.data;
        } catch (syncErr) {
          console.error('[POST /api/store/products] Kit-to-project sync warning:', syncErr);
        }
      }
      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        options.onInvalidateSeoCache?.();
      }
      return res.status(201).json({ item: rowToDocument(row) });
    } catch (err: any) {
      return handleStoreError(res, `POST /api/store/${collection}`, err);
    }
  });

  // UPSERT /api/store/:collection/:id
  router.put('/:collection/:id', requireVerifiedUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '') as StoreCollection;
    const id = String(req.params.id || '').trim();
    if (!isValidStoreCollection(collection) || !id) {
      return res.status(404).json({ error: 'Not found.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user!;
    const admin = isUserAdmin(user);
    const merge = req.body?.merge !== false;

    if (policy.writeMode === 'none') {
      return res.status(403).json({ error: 'This collection is managed exclusively by dedicated server APIs.' });
    }
    if (policy.writeMode === 'admin' && !admin) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    if (policy.writeMode === 'educator_or_admin' && !(await isEducatorOrAdmin(user))) {
      return res.status(403).json({ error: 'Educator or administrator access required.' });
    }
    if (policy.idIsOwnerUid && !admin && id !== user.uid) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    try {
      const supabase = getDb();
      const { data: existingRow, error: readErr } = await supabase
        .from(policy.table)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (readErr) throw readErr;

      if (existingRow && !admin && !isDocOwnedByUser(policy, existingRow, user as any)) {
        if (policy.writeMode === 'educator_or_admin' && (await isEducatorOrAdmin(user))) {
          // allowed for educator owning classroom or updating feedback
        } else {
          return res.status(403).json({ error: 'Forbidden.' });
        }
      }

      const rawData = req.body?.data && typeof req.body.data === 'object' ? req.body.data : {};
      const existingData = existingRow?.data && typeof existingRow.data === 'object' ? existingRow.data : {};
      const mergedInput = merge ? { ...existingData, ...rawData } : rawData;
      const nowIso = new Date().toISOString();
      const sanitized = sanitizeSelfWritePayload(collection, id, mergedInput, existingRow, user as any, admin);
      const docData: Record<string, any> = {
        ...sanitized,
        id,
        createdAt: existingData.createdAt || sanitized.createdAt || nowIso,
        updatedAt: nowIso,
      };
      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        docData.slug = resolveEntitySlug({
          incomingSlug: rawData.slug !== undefined ? rawData.slug : sanitized.slug,
          existingSlug: existingRow?.slug || existingData.slug,
          title: docData.name || docData.title || existingRow?.name || existingRow?.title,
          id,
          isCreate: !existingRow,
        });
      }
      if (collection === 'products') {
        const resolvedType = resolveEffectiveProductType(docData, rawData);
        docData.productType = resolvedType;
        docData.product_type = resolvedType;
        if (resolvedType === 'part') {
          docData.linkedProjectSlug = null;
          docData.projectSlug = null;
          docData.projectId = null;
        }
      }
      const cols = policy.toColumns ? policy.toColumns(id, docData) : { data: docData };

      let { data: row, error } = await supabase
        .from(policy.table)
        .upsert({ id, ...cols })
        .select('*')
        .single();

      if (error) throw error;
      if (collection === 'products' && row?.product_type === 'kit') {
        try {
          await syncProductKitToProject(supabase, row);
          const refreshed = await supabase.from('products').select('*').eq('id', row.id).maybeSingle();
          if (!refreshed.error && refreshed.data) row = refreshed.data;
        } catch (syncErr) {
          console.error('[PUT /api/store/products] Kit-to-project sync warning:', syncErr);
        }
      }
      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        options.onInvalidateSeoCache?.();
      }
      return res.json({ item: rowToDocument(row) });
    } catch (err: any) {
      return handleStoreError(res, `PUT /api/store/${collection}/${id}`, err);
    }
  });

  // PATCH /api/store/:collection/:id
  router.patch('/:collection/:id', requireVerifiedUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '') as StoreCollection;
    const id = String(req.params.id || '').trim();
    if (!isValidStoreCollection(collection) || !id) {
      return res.status(404).json({ error: 'Not found.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user!;
    const admin = isUserAdmin(user);

    if (policy.writeMode === 'none') {
      return res.status(403).json({ error: 'This collection is managed exclusively by dedicated server APIs.' });
    }
    if (policy.writeMode === 'admin' && !admin) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    if (policy.writeMode === 'educator_or_admin' && !(await isEducatorOrAdmin(user))) {
      return res.status(403).json({ error: 'Educator or administrator access required.' });
    }

    try {
      const supabase = getDb();
      const { data: existingRow, error: readErr } = await supabase
        .from(policy.table)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (readErr) throw readErr;
      if (!existingRow) {
        return res.status(404).json({ error: 'Document not found.' });
      }

      const canEducatorUpdate =
        (collection === 'submissions' || policy.writeMode === 'educator_or_admin') &&
        (await isEducatorOrAdmin(user));

      if (!admin && !isDocOwnedByUser(policy, existingRow, user as any) && !canEducatorUpdate) {
        return res.status(403).json({ error: 'Forbidden.' });
      }

      const patch = req.body?.data && typeof req.body.data === 'object' ? req.body.data : {};
      const existingData = existingRow.data && typeof existingRow.data === 'object' ? existingRow.data : {};
      let docData: Record<string, any>;

      if (collection === 'submissions' && !admin && !isDocOwnedByUser(policy, existingRow, user as any) && canEducatorUpdate) {
        const allowedReviewPatch: Record<string, any> = {};
        for (const key of ['status', 'feedback', 'reviewedAt', 'approvedAt', 'approvedBy']) {
          if (patch[key] !== undefined) allowedReviewPatch[key] = patch[key];
        }
        docData = {
          ...existingData,
          ...allowedReviewPatch,
          id,
          userId: existingData.userId || existingRow.user_id,
          createdAt: existingData.createdAt || existingRow.created_at || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else {
        const mergedInput = { ...existingData, ...patch };
        const sanitized = sanitizeSelfWritePayload(collection, id, mergedInput, existingRow, user as any, admin);
        docData = {
          ...sanitized,
          id,
          createdAt: existingData.createdAt || existingRow.created_at || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        docData.slug = resolveEntitySlug({
          incomingSlug: patch.slug !== undefined ? patch.slug : undefined,
          existingSlug: existingRow.slug || existingData.slug,
          title: docData.name || docData.title || existingRow.name || existingRow.title,
          id,
        });
      }
      if (collection === 'products') {
        const resolvedType = resolveEffectiveProductType(
          { ...existingData, product_type: existingRow.product_type, ...patch },
          patch
        );
        docData.productType = resolvedType;
        docData.product_type = resolvedType;
        if (resolvedType === 'part') {
          docData.linkedProjectSlug = null;
          docData.projectSlug = null;
          docData.projectId = null;
        }
      }
      const cols = policy.toColumns ? policy.toColumns(id, docData) : { data: docData };

      let { data: row, error } = await supabase
        .from(policy.table)
        .update(cols)
        .eq('id', id)
        .select('*')
        .single();

      if (error) throw error;
      if (collection === 'products' && row?.product_type === 'kit') {
        try {
          await syncProductKitToProject(supabase, row);
          const refreshed = await supabase.from('products').select('*').eq('id', row.id).maybeSingle();
          if (!refreshed.error && refreshed.data) row = refreshed.data;
        } catch (syncErr) {
          console.error('[PATCH /api/store/products] Kit-to-project sync warning:', syncErr);
        }
      }
      const resultDoc = rowToDocument(row);

      if (collection === 'orders') {
        const prevStatus = String(existingData.orderStatus || existingRow.order_status || '').toLowerCase();
        const nextStatus = String(resultDoc.orderStatus || resultDoc.fulfillmentStatus || '').toLowerCase();
        const orderOwnerId = String(existingRow.user_id || existingData.userId || '').trim();
        if (orderOwnerId && nextStatus && nextStatus !== prevStatus) {
          void notifyOrderStatusUpdated({
            orderId: id,
            userId: orderOwnerId,
            status: nextStatus,
            courierName: resultDoc.courierName || null,
            trackingId: resultDoc.trackingId || resultDoc.trackingNumber || null,
          });
        }
        return res.json({ item: attachOrderLabMeta(resultDoc) });
      }

      if ((collection === 'products' || collection === 'projects') && patch.stock !== undefined) {
        void checkAndNotifyLowStockForItems([
          {
            product_id: id,
            item_type: collection === 'projects' ? 'project' : 'product',
            title: resultDoc.name || resultDoc.title || id,
          },
        ]);
      }

      if (collection === 'products' || collection === 'projects' || collection === 'categories') {
        options.onInvalidateSeoCache?.();
      }

      return res.json({ item: resultDoc });
    } catch (err: any) {
      return handleStoreError(res, `PATCH /api/store/${collection}/${id}`, err);
    }
  });

  // DELETE /api/store/:collection/:id
  router.delete('/:collection/:id', requireVerifiedUser, async (req: AuthenticatedRequest, res) => {
    const collection = String(req.params.collection || '') as StoreCollection;
    const id = String(req.params.id || '').trim();
    if (!isValidStoreCollection(collection) || !id) {
      return res.status(404).json({ error: 'Not found.' });
    }

    const policy = STORE_POLICIES[collection];
    const user = req.user!;
    const admin = isUserAdmin(user);

    if (policy.writeMode === 'none') {
      return res.status(403).json({ error: 'This collection cannot be deleted directly.' });
    }
    if (policy.writeMode === 'admin' && !admin) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }

    try {
      const supabase = getDb();

      if (collection === 'products' || collection === 'projects') {
        const delResult = await deleteUnifiedCatalogItem({
          supabase,
          collection,
          idOrSlug: id,
          storageRemoveFn: options.storageRemoveFn,
        });
        if (delResult.ok === false) {
          return res.status(delResult.status).json({
            ok: false,
            deleted: false,
            error: delResult.error,
          });
        }
        options.onInvalidateSeoCache?.();
        return res.json({
          ok: true,
          deleted: true,
          id,
          deletedProductIds: delResult.deletedProductIds,
          deletedProjectIds: delResult.deletedProjectIds,
          removedMediaPaths: delResult.removedMediaPaths,
        });
      }

      const { data: existingRow, error: readErr } = await supabase
        .from(policy.table)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (readErr) throw readErr;
      if (!existingRow) {
        return res.status(404).json({ ok: false, deleted: false, error: 'Item not found.' });
      }

      if (!admin && !isDocOwnedByUser(policy, existingRow, user as any)) {
        return res.status(403).json({ error: 'Forbidden.' });
      }

      const { data: deletedRows, error } = await supabase
        .from(policy.table)
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
        return res.status(404).json({ ok: false, deleted: false, error: 'Item not found.' });
      }
      if (collection === 'categories') {
        options.onInvalidateSeoCache?.();
      }
      return res.json({ ok: true, deleted: true, id });
    } catch (err: any) {
      return handleStoreError(res, `DELETE /api/store/${collection}/${id}`, err);
    }
  });

  return router;
}
