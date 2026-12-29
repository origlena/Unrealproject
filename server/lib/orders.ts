import crypto from 'node:crypto';
import { requireSupabaseAdmin } from './supabaseAdmin.js';
import {
  calculateOrderPricing,
  CouponRule,
  getServerShippingScope,
  validateShippingAddress,
} from './pricing.js';
import { getPaymentProviderName } from '../payments/index.js';
import { lookupCouponRuleByCode, normalizeCouponCode } from './coupons.js';
import { normalizeAddressLabel, sanitizeCoordinates } from './addresses.js';
import { attachOrderLabMeta, normalizeLabSlug } from './orderLab.js';

export interface RequestedOrderItem {
  itemId?: string;
  item_id?: string;
  productId?: string;
  product_id?: string;
  projectId?: string;
  project_id?: string;
  itemType?: 'product' | 'project' | string;
  item_type?: 'product' | 'project' | string;
  quantity: number;
}

export interface OrderCustomerInput {
  savedAddressId?: string;
  label?: string;
  customLabel?: string;
  fullName: string;
  phone: string;
  altPhone?: string;
  email: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  deliveryInstructions?: string;
  latitude?: number | null;
  longitude?: number | null;
  formattedMapAddress?: string;
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${year}-${suffix}`;
}

export function shouldFulfillPayment(orderData: Record<string, any>): boolean {
  if (!orderData) return false;
  if (orderData.inventoryDeducted === true) return false;
  if (orderData.paymentStatus === 'paid' && orderData.entitlementsGranted === true) return false;
  return true;
}

export function sanitizeHttpUrl(raw?: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatPublicTrackingResponse(orderId: string, orderData: Record<string, any>) {
  const shipping = orderData.shippingAddress || orderData.customer || {};
  const status = orderData.fulfillmentStatus || orderData.orderStatus || 'created';
  const paymentStatus = orderData.paymentStatus || 'pending';

  return {
    orderId,
    orderNumber: orderData.orderNumber || orderId,
    paymentStatus,
    fulfillmentStatus: status,
    orderStatus: orderData.orderStatus || status,
    courierName: orderData.courierName || null,
    trackingId: orderData.trackingId || null,
    trackingUrl: sanitizeHttpUrl(orderData.trackingUrl),
    shippedAt: orderData.shippedAt || null,
    deliveredAt: orderData.deliveredAt || null,
    createdAt: orderData.createdAt || null,
    updatedAt: orderData.updatedAt || null,
    totalAmount: Number(orderData.totalAmount || 0),
    itemCount: Array.isArray(orderData.items)
      ? orderData.items.reduce((sum: number, item: any) => sum + Number(item.quantity || 1), 0)
      : 0,
    destination: {
      city: shipping.city ? String(shipping.city) : '',
      state: shipping.state ? String(shipping.state) : '',
      pincodeMasked: shipping.pincode ? `${String(shipping.pincode).slice(0, 3)}***` : '',
    },
    milestones: [
      { key: 'created', label: 'Order Placed', completed: true, timestamp: orderData.createdAt || null },
      {
        key: 'paid',
        label: 'Payment Confirmed',
        completed: paymentStatus === 'paid' || paymentStatus === 'verified',
        timestamp: orderData.paidAt || orderData.paymentVerifiedAt || null,
      },
      {
        key: 'packed',
        label: 'Kit Packed & Inspected',
        completed:
          ['packed', 'shipped', 'delivered'].includes(status) ||
          ['packed', 'shipped', 'delivered'].includes(orderData.orderStatus),
        timestamp: orderData.packedAt || null,
      },
      {
        key: 'shipped',
        label: 'Shipped',
        completed:
          ['shipped', 'delivered'].includes(status) ||
          ['shipped', 'delivered'].includes(orderData.orderStatus),
        timestamp: orderData.shippedAt || null,
      },
      {
        key: 'delivered',
        label: 'Delivered',
        completed: status === 'delivered' || orderData.orderStatus === 'delivered',
        timestamp: orderData.deliveredAt || null,
      },
    ],
  };
}

export function verifyTrackingOwnership(
  orderData: Record<string, any>,
  inputEmail?: string,
  inputPhone?: string
): boolean {
  const email = String(inputEmail || '').trim().toLowerCase();
  const phoneDigits = String(inputPhone || '').replace(/\D/g, '').slice(-10);

  const orderEmail = String(
    orderData.customerEmail ||
      orderData.userEmail ||
      orderData.shippingAddress?.email ||
      orderData.customer?.email ||
      ''
  )
    .trim()
    .toLowerCase();

  const orderPhone = String(
    orderData.customerPhone ||
      orderData.shippingAddress?.phone ||
      orderData.customer?.phone ||
      ''
  )
    .replace(/\D/g, '')
    .slice(-10);

  if (email && orderEmail && email === orderEmail) return true;
  if (phoneDigits && phoneDigits.length === 10 && orderPhone && phoneDigits === orderPhone) return true;
  return false;
}

function hydrateOrderRow(row: any): Record<string, any> {
  const data = row?.data && typeof row.data === 'object' ? { ...row.data } : {};
  return {
    ...data,
    id: row.id,
    orderNumber: data.orderNumber || row.order_number || row.id,
    userId: data.userId || row.user_id,
    paymentStatus: data.paymentStatus || row.payment_status,
    fulfillmentStatus: data.fulfillmentStatus || row.fulfillment_status,
    orderStatus: data.orderStatus || row.order_status,
    razorpayOrderId: data.razorpayOrderId ?? row.razorpay_order_id ?? null,
    razorpayPaymentId: data.razorpayPaymentId ?? row.razorpay_payment_id ?? null,
    totalAmount: Number(data.totalAmount ?? row.total_amount ?? 0),
    inventoryDeducted: Boolean(row.inventory_deducted ?? data.inventoryDeducted),
    entitlementsGranted: Boolean(row.entitlements_granted ?? data.entitlementsGranted),
  };
}

export async function createServerOrder(params: {
  uid: string;
  userEmail?: string;
  items: RequestedOrderItem[];
  shippingAddress: OrderCustomerInput;
  couponCode?: string;
  notes?: string;
  supabaseOverride?: any;
}) {
  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw Object.assign(new Error('Cart is empty.'), { status: 400 });
  }

  const scope = getServerShippingScope();
  const addrCheck = validateShippingAddress(params.shippingAddress, scope);
  if (!addrCheck.valid) {
    throw Object.assign(new Error(addrCheck.error || 'Invalid shipping address.'), { status: 400 });
  }

  const trustedItemsMap = new Map<
    string,
    {
      itemId: string;
      itemType: 'product' | 'project';
      title: string;
      slug?: string;
      thumbnail?: string;
      unitPrice: number;
      quantity: number;
      stock: number | null;
      projectId?: string;
      linkedProjectSlug?: string;
      syncedProductId?: string;
      productType: 'kit' | 'part';
    }
  >();

  for (const raw of params.items) {
    const rawAny = (raw || {}) as Record<string, any>;
    const qty = Math.floor(Number(rawAny.quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100) {
      throw Object.assign(new Error('Item quantity must be between 1 and 100.'), { status: 400 });
    }

    const rawItemType = String(rawAny.itemType ?? rawAny.item_type ?? '').trim().toLowerCase();
    const rawProductId = String(rawAny.productId ?? rawAny.product_id ?? '').trim();
    const rawProjectId = String(rawAny.projectId ?? rawAny.project_id ?? '').trim();
    const rawItemId = String(rawAny.itemId ?? rawAny.item_id ?? '').trim();

    const explicitType: 'product' | 'project' =
      rawItemType === 'project' || (rawProjectId && !rawProductId) ? 'project' : 'product';
    const id = String(rawProductId || rawProjectId || rawItemId || '').trim();
    if (!id) {
      throw Object.assign(new Error('Each item must include a valid productId or projectId.'), { status: 400 });
    }

    const primaryTable = explicitType === 'project' ? 'projects' : 'products';
    const altTable = explicitType === 'project' ? 'products' : 'projects';

    let resolvedType: 'product' | 'project' = explicitType;
    let { data: row, error } = await supabase
      .from(primaryTable)
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;

    if (!row) {
      const altRes = await supabase
        .from(altTable)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (altRes.error) throw altRes.error;
      if (altRes.data) {
        row = altRes.data;
        resolvedType = altTable === 'projects' ? 'project' : 'product';
      }
    }

    if (!row) {
      const slugPrimary = await supabase
        .from(primaryTable)
        .select('*')
        .eq('slug', id)
        .maybeSingle();
      if (slugPrimary.error) throw slugPrimary.error;
      if (slugPrimary.data) {
        row = slugPrimary.data;
      } else {
        const slugAlt = await supabase
          .from(altTable)
          .select('*')
          .eq('slug', id)
          .maybeSingle();
        if (slugAlt.error) throw slugAlt.error;
        if (slugAlt.data) {
          row = slugAlt.data;
          resolvedType = altTable === 'projects' ? 'project' : 'product';
        }
      }
    }

    if (!row) {
      throw Object.assign(new Error(`Item not found in catalog: ${id}`), { status: 404 });
    }

    const data = row.data && typeof row.data === 'object' ? row.data : {};
    const status = row.status || data.status;
    if (status && status !== 'published' && status !== 'active') {
      throw Object.assign(new Error(`Item is not currently available: ${data.name || data.title || row.title || row.name || id}`), {
        status: 400,
      });
    }

    const isProjectLine = resolvedType === 'project' || rawItemType === 'project';
    const declaredType = String(
      (row as Record<string, any>).product_type || data.product_type || data.productType || ''
    )
      .trim()
      .toLowerCase();

    let syncedProductRow: any = null;
    let linkedProjectRow: any = resolvedType === 'project' ? row : null;

    if (resolvedType === 'project') {
      const projSlugCandidate =
        normalizeLabSlug(data.slug) ||
        normalizeLabSlug(row.slug) ||
        normalizeLabSlug(rawAny.project_slug || rawAny.projectSlug || rawAny.linkedProjectSlug);

      const linkedProdId = String(data.productId || data.linkedProductId || '').trim();
      if (linkedProdId) {
        const prodById = await supabase
          .from('products')
          .select('*')
          .eq('id', linkedProdId)
          .maybeSingle();
        if (!prodById.error && prodById.data) {
          syncedProductRow = prodById.data;
        }
      }
      if (!syncedProductRow && projSlugCandidate) {
        const prodBySlug = await supabase
          .from('products')
          .select('*')
          .eq('slug', projSlugCandidate)
          .maybeSingle();
        if (!prodBySlug.error && prodBySlug.data) {
          syncedProductRow = prodBySlug.data;
        }
      }
    } else if (declaredType !== 'part' || rawItemType === 'project') {
      const linkedProjId = String(data.projectId || data.linkedProjectId || '').trim();
      const linkedProjSlug =
        normalizeLabSlug(data.linkedProjectSlug || data.projectSlug || data.project_slug) ||
        normalizeLabSlug(data.slug || row.slug);
      if (linkedProjId) {
        const projById = await supabase
          .from('projects')
          .select('*')
          .eq('id', linkedProjId)
          .maybeSingle();
        if (!projById.error && projById.data) {
          linkedProjectRow = projById.data;
        }
      }
      if (!linkedProjectRow && linkedProjSlug && (declaredType === 'kit' || rawItemType === 'project' || Boolean(data.linkedProjectSlug || data.projectSlug || data.project_slug))) {
        const projBySlug = await supabase
          .from('projects')
          .select('*')
          .eq('slug', linkedProjSlug)
          .maybeSingle();
        if (!projBySlug.error && projBySlug.data) {
          linkedProjectRow = projBySlug.data;
        }
      }
    }

    const rowStock = typeof data.stock === 'number' ? data.stock : typeof row.stock === 'number' ? row.stock : null;
    const syncedProdData =
      syncedProductRow?.data && typeof syncedProductRow.data === 'object' ? syncedProductRow.data : {};
    const syncedProdType = String(
      syncedProductRow?.product_type || syncedProdData.product_type || syncedProdData.productType || ''
    )
      .trim()
      .toLowerCase();
    const validSyncedProduct = syncedProductRow && syncedProdType !== 'part' ? syncedProductRow : null;
    const syncedProdStock = validSyncedProduct
      ? typeof syncedProdData.stock === 'number'
        ? syncedProdData.stock
        : typeof validSyncedProduct.stock === 'number'
          ? validSyncedProduct.stock
          : null
      : null;

    const stock =
      rowStock !== null && syncedProdStock !== null
        ? Math.min(rowStock, syncedProdStock)
        : rowStock ?? syncedProdStock;

    const itemKey = `${resolvedType}:${row.id}`;
    const existingEntry = trustedItemsMap.get(itemKey);
    const combinedQty = (existingEntry?.quantity || 0) + qty;

    if (combinedQty > 100) {
      throw Object.assign(
        new Error(`Maximum quantity of 100 exceeded for ${data.name || data.title || row.title || row.name || id}.`),
        { status: 400 }
      );
    }

    if (stock !== null && stock < combinedQty) {
      throw Object.assign(
        new Error(
          `Insufficient stock for ${data.name || data.title || row.title || row.name || id}. Only ${Math.max(0, stock)} available.`
        ),
        { status: 400 }
      );
    }

    const rawPrice =
      resolvedType === 'project'
        ? data.kitPrice ?? data.price ?? row.price ?? validSyncedProduct?.price ?? syncedProdData.price ?? 0
        : data.price ?? row.price ?? 0;
    const unitPrice = Number(rawPrice);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw Object.assign(
        new Error(`Pricing is unavailable for ${data.name || data.title || row.title || row.name || id}.`),
        { status: 400 }
      );
    }

    const rawExplicitLinked =
      resolvedType === 'project'
        ? normalizeLabSlug(data.slug || row.slug || linkedProjectRow?.slug)
        : normalizeLabSlug(
            data.linkedProjectSlug ||
              data.projectSlug ||
              data.project_slug ||
              linkedProjectRow?.slug ||
              linkedProjectRow?.data?.slug
          );

    // Only apply the spare-part lab-stripping guard when item_type !== 'project'
    // AND the resolved public.products row explicitly has product_type === 'part' (or has no kit link).
    const isPart = !isProjectLine && declaredType === 'part';
    const isKit =
      isProjectLine ||
      (!isPart && (declaredType === 'kit' || Boolean(rawExplicitLinked) || Boolean(linkedProjectRow)));

    const explicitLinkedSlug = isKit
      ? rawExplicitLinked ||
        normalizeLabSlug(linkedProjectRow?.slug || linkedProjectRow?.data?.slug) ||
        normalizeLabSlug(data.slug || row.slug) ||
        normalizeLabSlug(validSyncedProduct?.slug || syncedProdData.linkedProjectSlug) ||
        String(row.id)
      : null;

    // Spare parts MUST NOT carry project_slug or projectId
    const safeProjectId = isKit
      ? resolvedType === 'project'
        ? String(row.id)
        : String(linkedProjectRow?.id || data.linkedProjectId || data.projectId || row.id || '').trim() || undefined
      : undefined;
    const safeProjectSlug = isKit ? explicitLinkedSlug || undefined : undefined;
    const safeSyncedProductId = isKit
      ? resolvedType === 'project'
        ? validSyncedProduct?.id
          ? String(validSyncedProduct.id)
          : undefined
        : String(row.id)
      : undefined;

    trustedItemsMap.set(itemKey, {
      itemId: String(row.id),
      itemType: isProjectLine ? 'project' : 'product',
      productType: isKit ? 'kit' : 'part',
      title: String(data.name || data.title || row.name || row.title || validSyncedProduct?.name || 'STEM Item'),
      slug: normalizeLabSlug(data.slug || row.slug || safeProjectSlug) || undefined,
      thumbnail:
        data.thumbnail ||
        data.coverImage ||
        data.image ||
        syncedProdData.thumbnail ||
        undefined,
      unitPrice,
      quantity: combinedQty,
      stock,
      projectId: safeProjectId,
      linkedProjectSlug: safeProjectSlug,
      syncedProductId: safeSyncedProductId,
    });
  }

  const trustedItems = Array.from(trustedItemsMap.values());

  // Validate optional coupon server-side using the shared coupon helper
  let couponRule: CouponRule | null = null;
  const cleanCode = normalizeCouponCode(params.couponCode);
  if (cleanCode) {
    couponRule = await lookupCouponRuleByCode(supabase, cleanCode);
    if (!couponRule) {
      throw Object.assign(new Error(`Invalid coupon code: ${cleanCode}`), { status: 400 });
    }
  }

  let pricing;
  try {
    pricing = calculateOrderPricing(trustedItems, couponRule);
  } catch (err: any) {
    throw Object.assign(new Error(err.message || 'Unable to price order.'), { status: 400 });
  }

  const orderNumber = generateOrderNumber();
  const activeProvider = getPaymentProviderName();

  const nowIso = new Date().toISOString();
  const customerEmail = String(params.shippingAddress.email || params.userEmail || '').trim().toLowerCase();
  const customerPhone = String(params.shippingAddress.phone || '').trim();

  const coordsCheck = sanitizeCoordinates(
    params.shippingAddress.latitude,
    params.shippingAddress.longitude
  );
  const safeCoords = coordsCheck.ok
    ? { latitude: coordsCheck.latitude, longitude: coordsCheck.longitude }
    : { latitude: null, longitude: null };
  const safeSavedAddressId =
    typeof params.shippingAddress.savedAddressId === 'string' &&
    params.shippingAddress.savedAddressId.trim()
      ? params.shippingAddress.savedAddressId.trim().slice(0, 64)
      : null;

  const orderDoc: Record<string, any> = {
    id: orderNumber,
    orderNumber,
    userId: params.uid,
    userEmail: params.userEmail || customerEmail,
    customerEmail,
    customerPhone,
    customerName: params.shippingAddress.fullName.trim(),
    shippingAddress: {
      savedAddressId: safeSavedAddressId,
      label: params.shippingAddress.label ? normalizeAddressLabel(params.shippingAddress.label) : null,
      customLabel: (params.shippingAddress.customLabel || '').trim().slice(0, 40),
      fullName: params.shippingAddress.fullName.trim(),
      phone: customerPhone,
      altPhone: (params.shippingAddress.altPhone || '').trim().slice(0, 20),
      email: customerEmail,
      addressLine1: params.shippingAddress.addressLine1.trim(),
      addressLine2: (params.shippingAddress.addressLine2 || '').trim(),
      landmark: (params.shippingAddress.landmark || '').trim().slice(0, 120),
      city: params.shippingAddress.city.trim(),
      state: (params.shippingAddress.state || (scope === 'WB_ONLY' ? 'West Bengal' : '')).trim(),
      pincode: params.shippingAddress.pincode.trim(),
      deliveryInstructions: (params.shippingAddress.deliveryInstructions || '').trim().slice(0, 240),
      latitude: safeCoords.latitude,
      longitude: safeCoords.longitude,
      formattedMapAddress: (params.shippingAddress.formattedMapAddress || '').trim().slice(0, 320),
    },
    items: pricing.items.map((item) => {
      const isKit = item.productType === 'kit' || item.itemType === 'project';
      const safeProjectSlug = isKit
        ? item.linkedProjectSlug || (item.itemType === 'project' ? normalizeLabSlug(item.slug) : null)
        : null;
      return {
        // Standardized fields consumed atomically by public.finalize_paid_order RPC
        item_type: item.itemType === 'project' ? 'project' : isKit ? 'product' : 'part',
        product_type: isKit ? 'kit' : 'part',
        product_id: item.itemId,
        project_id: isKit ? item.projectId || null : null,
        project_slug: safeProjectSlug,
        synced_product_id: isKit ? item.syncedProductId || null : null,
        title: item.title,
        unit_price_inr: item.unitPrice,
        quantity: item.quantity,
        // Backward-compatible UI fields
        productId: item.itemId,
        itemType: item.itemType === 'project' ? 'project' : isKit ? 'product' : 'part',
        productType: isKit ? 'kit' : 'part',
        name: item.title,
        slug: item.slug || safeProjectSlug || '',
        productSlug: item.slug || safeProjectSlug || '',
        thumbnail: item.thumbnail || '',
        price: item.unitPrice,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        projectId: isKit ? item.projectId || null : null,
        projectSlug: safeProjectSlug,
        linkedProjectSlug: safeProjectSlug,
        syncedProductId: isKit ? item.syncedProductId || null : null,
      };
    }),
    subtotal: pricing.subtotal,
    discountAmount: pricing.discountAmount,
    couponCode: pricing.appliedCouponCode,
    shippingFee: pricing.shippingFee,
    totalAmount: pricing.totalAmount,
    amountInPaise: pricing.amountInPaise,
    currency: 'INR',
    paymentMethod: activeProvider,
    paymentProvider: activeProvider,
    paymentStatus: 'pending',
    orderStatus: 'pending',
    fulfillmentStatus: 'created',
    inventoryDeducted: false,
    entitlementsGranted: false,
    notes: (params.notes || '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const orderWithLabMeta = attachOrderLabMeta(orderDoc);

  const standardizedItems = pricing.items.map((item) => {
    const isKit = item.productType === 'kit' || item.itemType === 'project';
    const safeProjectSlug = isKit
      ? item.linkedProjectSlug || (item.itemType === 'project' ? normalizeLabSlug(item.slug) : null)
      : null;
    return {
      item_type: item.itemType === 'project' ? 'project' : isKit ? 'product' : 'part',
      product_type: isKit ? 'kit' : 'part',
      product_id: item.itemId,
      project_id: isKit ? item.projectId || null : null,
      project_slug: safeProjectSlug,
      synced_product_id: isKit ? item.syncedProductId || null : null,
      title: item.title,
      unit_price_inr: item.unitPrice,
      quantity: item.quantity,
    };
  });

  const { error: insertErr } = await supabase.from('orders').insert({
    id: orderNumber,
    order_number: orderNumber,
    user_id: params.uid,
    customer_email: customerEmail,
    customer_phone: customerPhone,
    payment_status: 'pending',
    fulfillment_status: 'created',
    order_status: 'pending',
    total_amount: pricing.totalAmount,
    inventory_deducted: false,
    entitlements_granted: false,
    items: standardizedItems,
    data: orderWithLabMeta,
  });

  if (insertErr) throw insertErr;

  return {
    order: orderWithLabMeta,
  };
}

