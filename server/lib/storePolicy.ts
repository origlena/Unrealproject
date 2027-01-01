import { isUserAdmin, type VerifiedUser } from './authMiddleware.js';

export type StoreCollection =
  | 'users'
  | 'products'
  | 'projects'
  | 'categories'
  | 'orders'
  | 'coupons'
  | 'certificates'
  | 'user_entitlements'
  | 'user_progress'
  | 'submissions'
  | 'wishlists'
  | 'feedback'
  | 'faqs'
  | 'announcements'
  | 'hero_banners'
  | 'site_content'
  | 'digital_lab_sessions'
  | 'lab_evidence';

export interface CollectionPolicy {
  table: string;
  publicRead: boolean;
  /** Optional owner field inside JSON payload or column */
  ownerField?: string;
  /** True when document ID itself is the owning user's UID */
  idIsOwnerUid?: boolean;
  /** True when reads are allowed for any signed-in user (filtered server-side) */
  authListAll?: boolean;
  /** Restrict client writes to admins only (or completely disallow client writes) */
  writeMode: 'admin' | 'owner' | 'auth_create_owner_update' | 'none' | 'educator_or_admin';
  /** Fields to omit when returning rows to non-admin / public callers */
  publicStripFields?: string[];
  /** Convert incoming doc JSON to indexed SQL columns */
  toColumns?: (id: string, data: Record<string, any>) => Record<string, any>;
}

const nowIso = () => new Date().toISOString();

const str = (val: unknown, fallback = ''): string =>
  typeof val === 'string' ? val.trim() : val == null ? fallback : String(val);

const num = (val: unknown, fallback = 0): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const bool = (val: unknown, fallback = false): boolean =>
  typeof val === 'boolean' ? val : fallback;

const UUID_STR_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cleanSlugValue = (val: unknown): string | null => {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (['null', 'undefined', 'none', 'n/a', 'na', '-', 'false', 'true'].includes(trimmed.toLowerCase())) {
    return null;
  }
  return trimmed;
};

const pickBestSlug = (primary: unknown, secondary: unknown): string | null => {
  const p = cleanSlugValue(primary);
  const s = cleanSlugValue(secondary);
  if (p && !UUID_STR_RE.test(p)) return p;
  if (s && !UUID_STR_RE.test(s)) return s;
  return p || s || null;
};

const slugifyFallback = (val: unknown): string =>
  str(val)
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);

export const STORE_POLICIES: Record<StoreCollection, CollectionPolicy> = {
  users: {
    table: 'users',
    publicRead: false,
    idIsOwnerUid: true,
    writeMode: 'owner',
    toColumns: (id, d) => ({
      email: d.email ? str(d.email).toLowerCase() : null,
      name: d.name ? str(d.name) : null,
      role: ['customer', 'educator', 'admin'].includes(d.role) ? d.role : 'customer',
      data: { ...d, uid: id },
    }),
  },
  products: {
    table: 'products',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => {
      const explicitType = String(d.product_type ?? d.productType ?? '').trim().toLowerCase();
      const rawLinked = cleanSlugValue(d.linkedProjectSlug ?? d.projectSlug);
      const productType: 'kit' | 'part' =
        explicitType === 'part'
          ? 'part'
          : explicitType === 'kit' || Boolean(rawLinked)
            ? 'kit'
            : 'part';

      const cleanSlug =
        pickBestSlug(d.slug, null) ||
        (d.name ? slugifyFallback(d.name) : '') ||
        null;

      const resolvedLinkedSlug =
        productType === 'kit'
          ? pickBestSlug(d.linkedProjectSlug ?? d.projectSlug, cleanSlug) ||
            (d.name ? slugifyFallback(d.name) : null)
          : null;

      return {
        slug: cleanSlug,
        name: str(d.name),
        category_id: d.categoryId ? str(d.categoryId) : null,
        product_type: productType,
        status: str(d.status, 'draft'),
        price: num(d.price, 0),
        stock: Math.max(0, Math.floor(num(d.stock, 0))),
        featured: bool(d.featured, false),
        data: {
          ...d,
          slug: cleanSlug,
          productType,
          product_type: productType,
          linkedProjectSlug: resolvedLinkedSlug,
          projectSlug: resolvedLinkedSlug,
          projectId: productType === 'kit' ? d.projectId || null : null,
        },
      };
    },
  },
  projects: {
    table: 'projects',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => {
      const cleanSlug =
        pickBestSlug(d.slug, null) ||
        (d.title ? slugifyFallback(d.title) : '') ||
        null;
      return {
        slug: cleanSlug,
        title: str(d.title),
        category: d.category ? str(d.category) : null,
        difficulty: d.difficulty ? str(d.difficulty) : null,
        status: str(d.status, 'draft'),
        price: d.price != null ? num(d.price, 0) : null,
        stock: d.stock != null ? Math.max(0, Math.floor(num(d.stock, 0))) : null,
        featured: bool(d.featured, false),
        data: {
          ...d,
          slug: cleanSlug,
        },
      };
    },
  },
  categories: {
    table: 'categories',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => {
      const cleanSlug =
        pickBestSlug(d.slug, null) ||
        (d.name ? slugifyFallback(d.name) : '') ||
        null;
      return {
        slug: cleanSlug,
        name: str(d.name),
        sort_order: Math.floor(num(d.order, 0)),
        status: str(d.status, 'active'),
        data: {
          ...d,
          slug: cleanSlug,
        },
      };
    },
  },
  orders: {
    table: 'orders',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      order_number: d.orderNumber ? str(d.orderNumber) : null,
      user_id: str(d.userId),
      customer_email: d.customerEmail || d.userEmail ? str(d.customerEmail || d.userEmail).toLowerCase() : null,
      customer_phone: d.customerPhone ? str(d.customerPhone) : null,
      payment_status: str(d.paymentStatus, 'pending'),
      fulfillment_status: str(d.fulfillmentStatus, 'pending'),
      order_status: str(d.orderStatus, 'pending'),
      razorpay_order_id: d.razorpayOrderId ? str(d.razorpayOrderId) : null,
      razorpay_payment_id: d.razorpayPaymentId ? str(d.razorpayPaymentId) : null,
      total_amount: num(d.totalAmount ?? d.total, 0),
      inventory_deducted: bool(d.inventoryDeducted, false),
      entitlements_granted: bool(d.entitlementsGranted, false),
      data: d,
    }),
  },
  coupons: {
    table: 'coupons',
    publicRead: false,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      code: str(d.code).toUpperCase(),
      is_active: bool(d.isActive ?? d.active, true),
      used_count: Math.max(0, Math.floor(num(d.usedCount, 0))),
      data: d,
    }),
  },
  certificates: {
    table: 'certificates',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'none',
  },
  user_entitlements: {
    table: 'user_entitlements',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'none',
  },
  user_progress: {
    table: 'user_progress',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'owner',
    toColumns: (_id, d) => ({
      user_id: str(d.userId),
      project_id: str(d.projectId),
      is_completed: bool(d.isCompleted, false),
      data: d,
    }),
  },
  submissions: {
    table: 'submissions',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'auth_create_owner_update',
    toColumns: (_id, d) => ({
      user_id: str(d.userId),
      project_id: str(d.projectId),
      status: str(d.status, 'pending'),
      data: d,
    }),
  },
  wishlists: {
    table: 'wishlists',
    publicRead: false,
    idIsOwnerUid: true,
    writeMode: 'owner',
    toColumns: (_id, d) => ({ data: d }),
  },
  feedback: {
    table: 'feedback',
    publicRead: true,
    ownerField: 'userId',
    writeMode: 'auth_create_owner_update',
    publicStripFields: ['userEmail', 'email'],
    toColumns: (_id, d) => ({
      user_id: d.userId ? str(d.userId) : null,
      user_email: d.userEmail || d.email ? str(d.userEmail || d.email).toLowerCase() : null,
      is_approved: d.isApproved === true,
      is_featured: d.isFeatured === true,
      rating: d.rating != null ? Math.min(5, Math.max(1, Math.round(num(d.rating, 5)))) : null,
      data: {
        ...d,
        isApproved: d.isApproved === true,
        isFeatured: d.isFeatured === true,
      },
    }),
  },
  faqs: {
    table: 'faqs',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      sort_order: Math.floor(num(d.order, 0)),
      data: d,
    }),
  },
  announcements: {
    table: 'announcements',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      active: bool(d.active, false),
      sort_order: Math.floor(num(d.order, 0)),
      data: d,
    }),
  },
  hero_banners: {
    table: 'hero_banners',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      is_active: d.isActive !== undefined ? bool(d.isActive, true) : true,
      sort_order: Math.floor(num(d.order, 0)),
      data: d,
    }),
  },
  site_content: {
    table: 'site_content',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({ data: d }),
  },
  digital_lab_sessions: {
    table: 'digital_lab_sessions',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'owner',
    toColumns: (_id, d) => ({
      user_id: str(d.userId),
      project_id: str(d.projectId),
      data: d,
    }),
  },
  lab_evidence: {
    table: 'lab_evidence',
    publicRead: false,
    ownerField: 'userId',
    writeMode: 'owner',
    toColumns: (_id, d) => ({
      user_id: str(d.userId),
      project_id: str(d.projectId),
      data: d,
    }),
  },
};

export function isValidStoreCollection(name: string): name is StoreCollection {
  return Object.prototype.hasOwnProperty.call(STORE_POLICIES, name);
}

export function rowToDocument(row: any, stripFields?: string[]): Record<string, any> {
  const payload = row?.data && typeof row.data === 'object' ? { ...row.data } : {};
  const productType =
    row?.product_type === 'kit' || row?.product_type === 'part'
      ? row.product_type
      : payload.product_type || payload.productType;
  const bestSlug = pickBestSlug(row?.slug, payload.slug);
  const doc: Record<string, any> = {
    ...payload,
    ...(bestSlug ? { slug: bestSlug } : {}),
    ...(row?.name && !payload.name ? { name: row.name } : {}),
    ...(row?.title && !payload.title ? { title: row.title } : {}),
    ...(row?.status && !payload.status ? { status: row.status } : {}),
    ...(typeof row?.price === 'number' && payload.price === undefined ? { price: row.price } : {}),
    ...(typeof row?.stock === 'number' && payload.stock === undefined ? { stock: row.stock } : {}),
    ...(productType ? { product_type: productType, productType } : {}),
    ...(row?.phone && !payload.phone ? { phone: row.phone } : {}),
    ...(typeof row?.phone_verified === 'boolean' || payload.phoneVerified !== undefined
      ? { phoneVerified: row?.phone_verified === true || payload.phoneVerified === true }
      : {}),
    id: row.id,
    createdAt: payload.createdAt || row.created_at || nowIso(),
    updatedAt: payload.updatedAt || row.updated_at || nowIso(),
  };
  if (stripFields && stripFields.length > 0) {
    for (const f of stripFields) {
      delete doc[f];
    }
  }
  return doc;
}

export function isPublicRowVisible(collection: StoreCollection, row: any): boolean {
  if (!row) return false;
  switch (collection) {
    case 'products':
    case 'projects':
      return row.status === 'published';
    case 'announcements':
      return row.active === true;
    case 'hero_banners':
      return row.is_active === true;
    case 'feedback':
      return row.is_approved === true;
    case 'site_content':
      return row.id === 'site_settings' || row.id === 'certificate_config';
    case 'categories':
    case 'faqs':
      return true;
    default:
      return false;
  }
}

export function isDocOwnedByUser(
  policy: CollectionPolicy,
  row: any,
  user?: VerifiedUser | null
): boolean {
  if (!user || !row) return false;
  if (isUserAdmin(user)) return true;
  if (policy.idIsOwnerUid) {
    return row.id === user.uid;
  }
  if (policy.ownerField) {
    const val = row.data?.[policy.ownerField];
    if (val && String(val) === user.uid) return true;
    // Also check snake_case column fallback
    const snake = policy.ownerField.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
    if (row[snake] && String(row[snake]) === user.uid) return true;
  }
  return false;
}

export function sanitizeSelfWritePayload(
  collection: StoreCollection,
  id: string,
  payload: Record<string, any>,
  existingRow: any | null,
  user: VerifiedUser,
  adminUser: boolean
): Record<string, any> {
  const next = { ...payload };
  delete next.id;

  if (collection === 'users' && !adminUser) {
    // Prevent self-escalation to admin/educator or forging blocked/provider flags
    const existingRole = existingRow?.role || existingRow?.data?.role || 'customer';
    next.role = existingRole;
    next.uid = user.uid;
    if (user.email) next.email = user.email;
    delete next.phone_verified;
    delete next.is_blocked;
    delete next.isBlocked;
    delete next.auth_provider;
    delete next.authProvider;
    const isPhoneVerified =
      existingRow?.phone_verified === true || existingRow?.data?.phoneVerified === true;
    if (isPhoneVerified) {
      // Never allow plain unverified profile edits to overwrite a verified login phone
      const verifiedPhone = existingRow?.phone || existingRow?.data?.phone;
      if (verifiedPhone) next.phone = verifiedPhone;
      next.phoneVerified = true;
    } else {
      // Plain unverified profile edits must NEVER mark phoneVerified = true
      next.phoneVerified = false;
    }
  }

  if (collection === 'submissions' && !adminUser) {
    next.userId = user.uid;
    if (!existingRow) {
      next.status = 'pending';
      delete next.approvedAt;
      delete next.approvedBy;
      delete next.certificateId;
    } else {
      next.status = existingRow.status || existingRow.data?.status || 'pending';
    }
  }

  if (collection === 'feedback' && !adminUser) {
    next.userId = user.uid;
    if (user.email && !next.userEmail) next.userEmail = user.email;
    delete next.adminReply;
    // Non-admins can never self-approve, self-feature, or forge verifiedBuyer.
    if (!existingRow) {
      next.isApproved = false;
      next.isFeatured = false;
      next.verifiedBuyer = false;
    } else {
      next.isApproved = existingRow.is_approved === true && existingRow.data?.isApproved !== false;
      next.isFeatured = existingRow.is_featured === true && existingRow.data?.isFeatured !== false;
      next.verifiedBuyer = existingRow.data?.verifiedBuyer === true;
    }
  }

  if (collection === 'user_progress' && !adminUser) {
    next.userId = user.uid;
  }

  if (collection === 'digital_lab_sessions' && !adminUser) {
    next.userId = user.uid;
  }

  if (collection === 'lab_evidence' && !adminUser) {
    next.userId = user.uid;
  }

  if (collection === 'wishlists' && !adminUser && id !== user.uid) {
    throw new Error('FORBIDDEN');
  }

  return next;
}
