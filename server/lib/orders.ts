import crypto from 'node:crypto';
import { requireSupabaseAdmin } from './supabaseAdmin';
import {
  calculateOrderPricing,
  CouponRule,
  getServerShippingScope,
  validateShippingAddress,
} from './pricing';
import { getRazorpayClient, getRazorpayKeyId, isRazorpayConfigured } from './razorpay';

export interface RequestedOrderItem {
  itemId?: string;
  productId?: string;
  projectId?: string;
  itemType?: 'product' | 'project';
  quantity: number;
}

export interface OrderCustomerInput {
  fullName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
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
}) {
  const supabase = requireSupabaseAdmin();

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
    }
  >();

  for (const raw of params.items) {
    const qty = Math.floor(Number(raw.quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100) {
      throw Object.assign(new Error('Item quantity must be between 1 and 100.'), { status: 400 });
    }

    const explicitType = raw.itemType || (raw.projectId && !raw.productId ? 'project' : 'product');
    const id = String(raw.productId || raw.projectId || raw.itemId || '').trim();
    if (!id) {
      throw Object.assign(new Error('Each item must include a valid productId or projectId.'), { status: 400 });
    }

    const primaryTable = explicitType === 'project' ? 'projects' : 'products';
    const altTable = explicitType === 'project' ? 'products' : 'projects';

    let resolvedType: 'product' | 'project' = explicitType;
    let { data: row, error } = await supabase
      .from(primaryTable)
      .select('id, slug, status, price, stock, data')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;

    if (!row) {
      const altRes = await supabase
        .from(altTable)
        .select('id, slug, status, price, stock, data')
        .eq('id', id)
        .maybeSingle();
      if (altRes.error) throw altRes.error;
      if (altRes.data) {
        row = altRes.data;
        resolvedType = altTable === 'projects' ? 'project' : 'product';
      }
    }

    if (!row) {
      throw Object.assign(new Error(`Item not found in catalog: ${id}`), { status: 404 });
    }

    const data = row.data && typeof row.data === 'object' ? row.data : {};
    const status = row.status || data.status;
    if (status && status !== 'published' && status !== 'active') {
      throw Object.assign(new Error(`Item is not currently available: ${data.name || data.title || id}`), {
        status: 400,
      });
    }

    const stock = typeof data.stock === 'number' ? data.stock : typeof row.stock === 'number' ? row.stock : null;
    const itemKey = `${resolvedType}:${row.id}`;
    const existingEntry = trustedItemsMap.get(itemKey);
    const combinedQty = (existingEntry?.quantity || 0) + qty;

    if (combinedQty > 100) {
      throw Object.assign(
        new Error(`Maximum quantity of 100 exceeded for ${data.name || data.title || id}.`),
        { status: 400 }
      );
    }

    if (stock !== null && stock < combinedQty) {
      throw Object.assign(
        new Error(
          `Insufficient stock for ${data.name || data.title || id}. Only ${Math.max(0, stock)} available.`
        ),
        { status: 400 }
      );
    }

    const rawPrice =
      resolvedType === 'project'
        ? data.kitPrice ?? data.price ?? row.price ?? 0
        : data.price ?? row.price ?? 0;
    const unitPrice = Number(rawPrice);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw Object.assign(
        new Error(`Pricing is unavailable for ${data.name || data.title || id}.`),
        { status: 400 }
      );
    }

    trustedItemsMap.set(itemKey, {
      itemId: row.id,
      itemType: resolvedType,
      title: String(data.name || data.title || 'STEM Item'),
      slug: data.slug || row.slug || undefined,
      thumbnail: data.thumbnail || data.coverImage || data.image || undefined,
      unitPrice,
      quantity: combinedQty,
      stock,
      projectId:
        resolvedType === 'project'
          ? row.id
          : data.linkedProjectId || data.projectId || undefined,
      linkedProjectSlug:
        resolvedType === 'project'
          ? data.slug || row.slug || undefined
          : data.linkedProjectSlug || undefined,
    });
  }

  const trustedItems = Array.from(trustedItemsMap.values());

  // Validate optional coupon server-side
  let couponRule: CouponRule | null = null;
  const cleanCode = String(params.couponCode || '').trim().toUpperCase();
  if (cleanCode) {
    const { data: couponRow, error: couponErr } = await supabase
      .from('coupons')
      .select('id, code, is_active, used_count, data')
      .eq('code', cleanCode)
      .maybeSingle();
    if (couponErr) throw couponErr;
    if (!couponRow) {
      throw Object.assign(new Error(`Invalid coupon code: ${cleanCode}`), { status: 400 });
    }
    const cData = couponRow.data && typeof couponRow.data === 'object' ? couponRow.data : {};
    couponRule = {
      code: String(couponRow.code || cleanCode).toUpperCase(),
      discountType: cData.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number(cData.discountValue ?? cData.discount ?? 0),
      minOrderAmount: cData.minOrderAmount ?? cData.minOrderValue,
      maxDiscount: cData.maxDiscount,
      isActive: couponRow.is_active !== false && cData.isActive !== false,
      expiryDate: cData.expiryDate,
      usageLimit: cData.usageLimit,
      usedCount: Number(couponRow.used_count ?? cData.usedCount ?? 0),
    };
  }

  let pricing;
  try {
    pricing = calculateOrderPricing(trustedItems, couponRule);
  } catch (err: any) {
    throw Object.assign(new Error(err.message || 'Unable to price order.'), { status: 400 });
  }

  const orderNumber = generateOrderNumber();
  let razorpayOrderId: string | null = null;
  const razorpayKeyId = getRazorpayKeyId();

  if (pricing.amountInPaise > 0) {
    if (!isRazorpayConfigured()) {
      throw Object.assign(
        new Error('Razorpay payment gateway is not configured. Please contact support.'),
        { status: 503 }
      );
    }
    const rzp = getRazorpayClient();
    const rzpOrder = await rzp.orders.create({
      amount: pricing.amountInPaise,
      currency: 'INR',
      receipt: orderNumber,
      notes: {
        orderNumber,
        userId: params.uid,
        shippingScope: scope,
      },
    });
    razorpayOrderId = rzpOrder.id;
  }

  const nowIso = new Date().toISOString();
  const customerEmail = String(params.shippingAddress.email || params.userEmail || '').trim().toLowerCase();
  const customerPhone = String(params.shippingAddress.phone || '').trim();

  const orderDoc: Record<string, any> = {
    id: orderNumber,
    orderNumber,
    userId: params.uid,
    userEmail: params.userEmail || customerEmail,
    customerEmail,
    customerPhone,
    customerName: params.shippingAddress.fullName.trim(),
    shippingAddress: {
      fullName: params.shippingAddress.fullName.trim(),
      phone: customerPhone,
      email: customerEmail,
      addressLine1: params.shippingAddress.addressLine1.trim(),
      addressLine2: (params.shippingAddress.addressLine2 || '').trim(),
      city: params.shippingAddress.city.trim(),
      state: (params.shippingAddress.state || (scope === 'WB_ONLY' ? 'West Bengal' : '')).trim(),
      pincode: params.shippingAddress.pincode.trim(),
    },
    items: pricing.items.map((item) => ({
      productId: item.itemId,
      itemType: item.itemType,
      name: item.title,
      title: item.title,
      slug: item.slug || '',
      thumbnail: item.thumbnail || '',
      price: item.unitPrice,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      projectId: item.projectId || null,
      linkedProjectSlug: item.linkedProjectSlug || null,
    })),
    subtotal: pricing.subtotal,
    discountAmount: pricing.discountAmount,
    couponCode: pricing.appliedCouponCode,
    shippingFee: pricing.shippingFee,
    totalAmount: pricing.totalAmount,
    amountInPaise: pricing.amountInPaise,
    currency: 'INR',
    paymentMethod: 'razorpay',
    paymentStatus: 'pending',
    orderStatus: 'pending',
    fulfillmentStatus: 'created',
    razorpayOrderId,
    razorpayPaymentId: null,
    inventoryDeducted: false,
    entitlementsGranted: false,
    notes: (params.notes || '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const { error: insertErr } = await supabase.from('orders').insert({
    id: orderNumber,
    order_number: orderNumber,
    user_id: params.uid,
    customer_email: customerEmail,
    customer_phone: customerPhone,
    payment_status: 'pending',
    fulfillment_status: 'created',
    order_status: 'pending',
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: null,
    total_amount: pricing.totalAmount,
    inventory_deducted: false,
    entitlements_granted: false,
    data: orderDoc,
  });

  if (insertErr) throw insertErr;

  return {
    order: orderDoc,
    razorpay: razorpayOrderId
      ? {
          keyId: razorpayKeyId,
          orderId: razorpayOrderId,
          amount: pricing.amountInPaise,
          currency: 'INR',
        }
      : null,
  };
}

export async function getOrCreateRazorpayOrder(orderId: string, uid: string, isAdmin: boolean) {
  const supabase = requireSupabaseAdmin();
  const { data: row, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    throw Object.assign(new Error('Order not found.'), { status: 404 });
  }

  const order = hydrateOrderRow(row);
  if (order.userId !== uid && !isAdmin) {
    throw Object.assign(new Error('You do not have permission to pay for this order.'), { status: 403 });
  }
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'verified') {
    throw Object.assign(new Error('This order has already been paid.'), { status: 400 });
  }

  if (order.razorpayOrderId) {
    return {
      keyId: getRazorpayKeyId(),
      orderId: order.razorpayOrderId,
      amount: Number(order.amountInPaise || Math.round(Number(order.totalAmount || 0) * 100)),
      currency: 'INR',
      internalOrderId: orderId,
    };
  }

  if (!isRazorpayConfigured()) {
    throw Object.assign(new Error('Razorpay payment gateway is not configured.'), { status: 503 });
  }

  const amountInPaise = Number(
    order.amountInPaise || Math.round(Number(order.totalAmount || 0) * 100)
  );
  if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
    throw Object.assign(new Error('Invalid order payable amount.'), { status: 400 });
  }

  const rzp = getRazorpayClient();
  const rzpOrder = await rzp.orders.create({
    amount: amountInPaise,
    currency: 'INR',
    receipt: orderId,
    notes: {
      orderNumber: orderId,
      userId: order.userId || uid,
    },
  });

  const nowIso = new Date().toISOString();
  const updatedData = {
    ...order,
    razorpayOrderId: rzpOrder.id,
    paymentMethod: 'razorpay',
    updatedAt: nowIso,
  };

  const { error: updErr } = await supabase
    .from('orders')
    .update({
      razorpay_order_id: rzpOrder.id,
      data: updatedData,
    })
    .eq('id', orderId);
  if (updErr) throw updErr;

  return {
    keyId: getRazorpayKeyId(),
    orderId: rzpOrder.id,
    amount: amountInPaise,
    currency: 'INR',
    internalOrderId: orderId,
  };
}

export async function finalizePaidOrder(params: {
  orderId?: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  source: 'verify' | 'webhook';
  webhookEventId?: string;
}) {
  const supabase = requireSupabaseAdmin();

  let row: any = null;
  if (params.orderId) {
    const res = await supabase.from('orders').select('*').eq('id', params.orderId).maybeSingle();
    if (res.error) throw res.error;
    row = res.data;
  } else {
    const res = await supabase
      .from('orders')
      .select('*')
      .eq('razorpay_order_id', params.razorpayOrderId)
      .maybeSingle();
    if (res.error) throw res.error;
    row = res.data;
  }

  if (!row) {
    return { found: false, alreadyProcessed: false, orderId: null };
  }

  const order = hydrateOrderRow(row);

  if (params.source === 'verify') {
    if (!order.razorpayOrderId || order.razorpayOrderId !== params.razorpayOrderId) {
      throw Object.assign(new Error('Razorpay order ID mismatch.'), { status: 400 });
    }
  } else if (
    params.razorpayOrderId &&
    order.razorpayOrderId &&
    order.razorpayOrderId !== params.razorpayOrderId
  ) {
    throw Object.assign(new Error('Razorpay order ID mismatch.'), { status: 400 });
  }

  if (!shouldFulfillPayment(order)) {
    return { found: true, alreadyProcessed: true, orderId: row.id };
  }

  const nowIso = new Date().toISOString();
  const updatedOrderData = {
    ...order,
    paymentStatus: 'paid',
    orderStatus: order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
    fulfillmentStatus: order.fulfillmentStatus === 'created' ? 'paid' : order.fulfillmentStatus,
    razorpayOrderId: params.razorpayOrderId || order.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    paidAt: order.paidAt || nowIso,
    paymentVerifiedAt: nowIso,
    paymentSource: params.source,
    inventoryDeducted: true,
    entitlementsGranted: true,
    updatedAt: nowIso,
    ...(params.webhookEventId ? { lastWebhookEventId: params.webhookEventId } : {}),
  };

  // Atomic conditional claim so concurrent verify + webhook calls cannot double-deduct stock
  const { data: claimed, error: claimErr } = await supabase
    .from('orders')
    .update({
      payment_status: 'paid',
      order_status: updatedOrderData.orderStatus,
      fulfillment_status: updatedOrderData.fulfillmentStatus,
      razorpay_order_id: updatedOrderData.razorpayOrderId,
      razorpay_payment_id: params.razorpayPaymentId,
      inventory_deducted: true,
      entitlements_granted: true,
      data: updatedOrderData,
    })
    .eq('id', row.id)
    .eq('inventory_deducted', false)
    .select('id')
    .maybeSingle();

  if (claimErr) throw claimErr;
  if (!claimed) {
    return { found: true, alreadyProcessed: true, orderId: row.id };
  }

  const items = Array.isArray(order.items) ? order.items : [];

  // Decrement stock once per item
  const aggregated = new Map<string, { table: 'products' | 'projects'; id: string; qty: number }>();
  for (const item of items) {
    const table = item.itemType === 'project' ? 'projects' : 'products';
    const itemId = String(item.productId || item.itemId || '').trim();
    if (!itemId) continue;
    const key = `${table}:${itemId}`;
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const existing = aggregated.get(key);
    if (existing) existing.qty += qty;
    else aggregated.set(key, { table, id: itemId, qty });
  }

  for (const entry of aggregated.values()) {
    const { data: itemRow } = await supabase
      .from(entry.table)
      .select('id, stock, data')
      .eq('id', entry.id)
      .maybeSingle();
    if (itemRow && typeof itemRow.stock === 'number') {
      const nextStock = Math.max(0, itemRow.stock - entry.qty);
      const nextData = { ...(itemRow.data || {}), stock: nextStock, updatedAt: nowIso };
      await supabase
        .from(entry.table)
        .update({ stock: nextStock, data: nextData })
        .eq('id', entry.id);
    }
  }

  // Increment coupon usage count once
  if (order.couponCode) {
    const cleanCode = String(order.couponCode).trim().toUpperCase();
    const { data: cRow } = await supabase
      .from('coupons')
      .select('id, used_count, data')
      .eq('code', cleanCode)
      .maybeSingle();
    if (cRow) {
      const nextUsed = Number(cRow.used_count || 0) + 1;
      await supabase
        .from('coupons')
        .update({
          used_count: nextUsed,
          data: { ...(cRow.data || {}), usedCount: nextUsed, updatedAt: nowIso },
        })
        .eq('id', cRow.id);
    }
  }

  // Grant Digital Lab entitlements
  if (order.userId) {
    const projectKeys = new Set<string>();
    for (const item of items) {
      if (item.projectId) projectKeys.add(String(item.projectId));
      if (item.itemType === 'project' && (item.productId || item.itemId)) {
        projectKeys.add(String(item.productId || item.itemId));
      }
    }
    if (projectKeys.size > 0) {
      const { data: existingEnt } = await supabase
        .from('user_entitlements')
        .select('id, data')
        .eq('id', String(order.userId))
        .maybeSingle();

      const existingData = existingEnt?.data || {};
      const existingProjects = existingData.projects || {};
      const existingIds: string[] = Array.isArray(existingData.projectIds) ? existingData.projectIds : [];

      for (const pid of projectKeys) {
        existingProjects[pid] = {
          granted: true,
          orderId: row.id,
          source: 'razorpay_paid_order',
          grantedAt: nowIso,
        };
      }
      const mergedIds = Array.from(new Set([...existingIds, ...Array.from(projectKeys)]));

      await supabase.from('user_entitlements').upsert({
        id: String(order.userId),
        user_id: String(order.userId),
        status: 'active',
        data: {
          userId: String(order.userId),
          projects: existingProjects,
          projectIds: mergedIds,
          updatedAt: nowIso,
        },
      });
    }
  }

  return { found: true, alreadyProcessed: false, orderId: row.id };
}

export async function markOrderPaymentFailed(params: {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  reason?: string;
  webhookEventId?: string;
}) {
  const supabase = requireSupabaseAdmin();
  const { data: row, error } = await supabase
    .from('orders')
    .select('*')
    .eq('razorpay_order_id', params.razorpayOrderId)
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    return { found: false, orderId: null };
  }

  const data = hydrateOrderRow(row);
  if (data.paymentStatus === 'paid' || data.paymentStatus === 'verified') {
    return { found: true, orderId: row.id, ignored: true };
  }

  const updatedData = {
    ...data,
    paymentStatus: 'failed',
    paymentFailureReason: params.reason || 'Payment failed at gateway.',
    ...(params.razorpayPaymentId ? { lastFailedPaymentId: params.razorpayPaymentId } : {}),
    ...(params.webhookEventId ? { lastWebhookEventId: params.webhookEventId } : {}),
    updatedAt: new Date().toISOString(),
  };

  await supabase
    .from('orders')
    .update({
      payment_status: 'failed',
      data: updatedData,
    })
    .eq('id', row.id);

  return { found: true, orderId: row.id, ignored: false };
}
