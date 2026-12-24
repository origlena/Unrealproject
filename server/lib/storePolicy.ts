import type { DecodedIdToken } from 'firebase-admin/auth';
import { isUserAdmin } from './authMiddleware';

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
  | 'maker_profiles'
  | 'showcases'
  | 'classrooms'
  | 'classroom_enrollments'
  | 'classroom_assignments'
  | 'classroom_feedback'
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
    toColumns: (_id, d) => ({
      slug: d.slug ? str(d.slug) : null,
      name: str(d.name),
      category_id: d.categoryId ? str(d.categoryId) : null,
      status: str(d.status, 'draft'),
      price: num(d.price, 0),
      stock: Math.max(0, Math.floor(num(d.stock, 0))),
      featured: bool(d.featured, false),
      data: d,
    }),
  },
  projects: {
    table: 'projects',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      slug: d.slug ? str(d.slug) : null,
      title: str(d.title),
      category: d.category ? str(d.category) : null,
      difficulty: d.difficulty ? str(d.difficulty) : null,
      status: str(d.status, 'draft'),
      price: d.price != null ? num(d.price, 0) : null,
      stock: d.stock != null ? Math.max(0, Math.floor(num(d.stock, 0))) : null,
      featured: bool(d.featured, false),
      data: d,
    }),
  },
  categories: {
    table: 'categories',
    publicRead: true,
    writeMode: 'admin',
    toColumns: (_id, d) => ({
      slug: d.slug ? str(d.slug) : null,
      name: str(d.name),
      sort_order: Math.floor(num(d.order, 0)),
      status: str(d.status, 'active'),
      data: d,
    }),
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
      is_approved: d.isApproved !== undefined ? bool(d.isApproved, true) : true,
      is_featured: d.isFeatured !== undefined ? bool(d.isFeatured, true) : true,
      rating: d.rating != null ? Math.min(5, Math.max(1, Math.round(num(d.rating, 5)))) : null,
      data: d,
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
  maker_profiles: {
    table: 'maker_profiles',
    publicRead: true,
    idIsOwnerUid: true,
    writeMode: 'owner',
    toColumns: (id, d) => ({
      username: d.username ? str(d.username).toLowerCase() : null,
      is_public: d.isPublic !== undefined ? bool(d.isPublic, true) : true,
      data: { ...d, userId: id },
    }),
  },
  showcases: {
    table: 'showcases',
    publicRead: true,
    ownerField: 'userId',
    writeMode: 'auth_create_owner_update',
    toColumns: (_id, d) => ({
      user_id: str(d.userId),
      project_id: str(d.projectId),
      visibility: str(d.visibility, 'draft'),
      moderation_status: str(d.moderationStatus, 'pending_review'),
      is_featured: bool(d.isFeatured, false),
      data: d,
    }),
  },
  classrooms: {
    table: 'classrooms',
    publicRead: false,
    ownerField: 'ownerEducatorId',
    authListAll: true,
    writeMode: 'educator_or_admin',
    publicStripFields: ['educatorEmail'],
    toColumns: (_id, d) => ({
      owner_educator_id: str(d.ownerEducatorId),
      join_code: d.joinCode ? str(d.joinCode).toUpperCase() : null,
      status: str(d.status, 'active'),
      data: d,
    }),
  },
  classroom_enrollments: {
    table: 'classroom_enrollments',
    publicRead: false,
    ownerField: 'studentUserId',
    authListAll: false,
    writeMode: 'auth_create_owner_update',
    toColumns: (_id, d) => ({
      classroom_id: str(d.classroomId),
      student_user_id: str(d.studentUserId),
      status: str(d.status, 'active'),
      data: d,
    }),
  },
  classroom_assignments: {
    table: 'classroom_assignments',
    publicRead: false,
    authListAll: true,
    writeMode: 'educator_or_admin',
    toColumns: (_id, d) => ({
      classroom_id: str(d.classroomId),
      project_id: str(d.projectId),
      status: str(d.status, 'active'),
      data: d,
    }),
  },
  classroom_feedback: {
    table: 'classroom_feedback',
    publicRead: false,
    ownerField: 'studentUserId',
    writeMode: 'educator_or_admin',
    toColumns: (_id, d) => ({
      classroom_id: str(d.classroomId),
      assignment_id: str(d.assignmentId),
      submission_id: str(d.submissionId),
      student_user_id: str(d.studentUserId),
      educator_id: str(d.educatorId),
      data: d,
    }),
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
  const doc: Record<string, any> = {
    ...payload,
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
      return row.is_approved !== false;
    case 'showcases':
      return row.visibility === 'published' && row.moderation_status === 'approved';
    case 'maker_profiles':
      return row.is_public !== false;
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
  user?: DecodedIdToken | null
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
  user: DecodedIdToken,
  adminUser: boolean
): Record<string, any> {
  const next = { ...payload };
  delete next.id;

  if (collection === 'users' && !adminUser) {
    // Prevent self-escalation to admin/educator
    const existingRole = existingRow?.role || existingRow?.data?.role || 'customer';
    next.role = existingRole;
    next.uid = user.uid;
    if (user.email) next.email = user.email;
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

  if (collection === 'showcases' && !adminUser) {
    next.userId = user.uid;
    next.isFeatured = existingRow?.is_featured ?? false;
    next.moderationStatus = existingRow?.moderation_status ?? 'pending_review';
  }

  if (collection === 'feedback' && !adminUser) {
    next.userId = user.uid;
    if (user.email && !next.userEmail) next.userEmail = user.email;
    delete next.adminReply;
  }

  if (collection === 'maker_profiles' && !adminUser) {
    next.userId = user.uid;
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

  if (collection === 'classroom_enrollments' && !adminUser) {
    next.studentUserId = user.uid;
  }

  if (collection === 'classrooms' && !adminUser) {
    next.ownerEducatorId = existingRow?.owner_educator_id || user.uid;
  }

  if (collection === 'wishlists' && !adminUser && id !== user.uid) {
    throw new Error('FORBIDDEN');
  }

  return next;
}
