import { getSupabaseAdmin } from './supabaseAdmin.js';
import { getOrderDigitalLabSlugs } from './orderLab.js';
import { resolvePushChannelId, sendPushToAdmins, sendPushToUser } from './push.js';

export type NotificationType =
  | 'order'
  | 'payment'
  | 'shipping'
  | 'lab'
  | 'stock'
  | 'promo'
  | 'system';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown>;
}

function sanitizeActionUrl(raw?: unknown): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val.slice(0, 300);
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeNotificationRow(row: Record<string, any>) {
  return {
    id: String(row.id || ''),
    userId: String(row.user_id || row.userId || ''),
    type: String(row.type || 'system') as NotificationType,
    title: String(row.title || ''),
    body: String(row.body || ''),
    actionUrl: row.action_url ?? row.actionUrl ?? null,
    isRead: Boolean(row.is_read ?? row.isRead ?? false),
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

/**
 * Non-blocking insert into public.user_notifications.
 * Never throws so payment/order finalization is never disrupted by a notification failure.
 */
export async function createNotification(input: CreateNotificationInput): Promise<boolean> {
  try {
    const userId = String(input.userId || '').trim();
    const title = String(input.title || '').trim().slice(0, 180);
    const body = String(input.body || '').trim().slice(0, 600);
    if (!userId || !title || !body) return false;

    const supabase = getSupabaseAdmin();
    if (!supabase) return false;

    const safeActionUrl = sanitizeActionUrl(input.actionUrl);
    const metadata = input.metadata && typeof input.metadata === 'object' ? input.metadata : {};
    const type = input.type || 'system';

    const { data: insertedRow, error } = await supabase
      .from('user_notifications')
      .insert({
        user_id: userId,
        type,
        title,
        body,
        action_url: safeActionUrl,
        metadata,
      })
      .select('id')
      .maybeSingle();

    if (error) {
      console.warn('[Notifications] Insert failed:', error.message);
      return false;
    }

    const orderId = metadata.orderId ? String(metadata.orderId) : '';
    void sendPushToUser(userId, {
      type,
      title,
      body,
      orderId,
      actionUrl: safeActionUrl,
      channelId: resolvePushChannelId(type, false),
      isAdmin: false,
      notificationId: insertedRow?.id ? String(insertedRow.id) : '',
    }).catch((pushErr: any) => {
      console.warn('[Notifications] Customer push failed:', pushErr?.message || pushErr);
    });

    return true;
  } catch (err: any) {
    console.warn('[Notifications] Unexpected error:', err?.message || err);
    return false;
  }
}

/**
 * Resolves all administrator user IDs from public.profiles and public.users.
 */
export async function getAdminUserIds(): Promise<string[]> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return [];

    const [profilesRes, usersRes] = await Promise.all([
      supabase.from('profiles').select('id').eq('role', 'admin'),
      supabase.from('users').select('id').eq('role', 'admin'),
    ]);

    const ids = new Set<string>();
    for (const row of profilesRes.data || []) {
      if (row?.id) ids.add(String(row.id));
    }
    for (const row of usersRes.data || []) {
      if (row?.id) ids.add(String(row.id));
    }
    return Array.from(ids);
  } catch (err: any) {
    console.warn('[Notifications] Could not query admin users:', err?.message || err);
    return [];
  }
}

export async function notifyAdmins(
  input: Omit<CreateNotificationInput, 'userId'>
): Promise<number> {
  try {
    const title = String(input.title || '').trim().slice(0, 180);
    const body = String(input.body || '').trim().slice(0, 600);
    if (!title || !body) return 0;

    const safeActionUrl = sanitizeActionUrl(input.actionUrl) || '/admin/orders';
    const metadata = input.metadata && typeof input.metadata === 'object' ? input.metadata : {};
    const type = input.type || 'system';
    const orderId = metadata.orderId ? String(metadata.orderId) : '';

    // Always attempt non-blocking FCM push to registered admin devices
    void sendPushToAdmins({
      type,
      title,
      body,
      orderId,
      actionUrl: safeActionUrl,
      channelId: 'craftolearn_admin_high',
      isAdmin: true,
    }).catch((pushErr: any) => {
      console.warn('[Notifications] Admin push failed:', pushErr?.message || pushErr);
    });

    const adminIds = await getAdminUserIds();
    if (adminIds.length === 0) return 0;

    const supabase = getSupabaseAdmin();
    if (!supabase) return 0;

    const rows = adminIds.map((userId) => ({
      user_id: userId,
      type,
      title,
      body,
      action_url: safeActionUrl,
      metadata,
    }));

    const { error } = await supabase.from('user_notifications').insert(rows);
    if (error) {
      console.warn('[Notifications] Admin batch insert failed:', error.message);
      return 0;
    }
    return rows.length;
  } catch (err: any) {
    console.warn('[Notifications] notifyAdmins failed:', err?.message || err);
    return 0;
  }
}

/**
 * Emits customer + admin notifications when an order payment is confirmed
 * (either by UPI webhook match or admin UTR approval).
 */
export async function notifyOrderPaymentConfirmed(orderId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase || !orderId) return;

    const { data: row } = await supabase
      .from('orders')
      .select('id, user_id, total_amount, items, data')
      .eq('id', orderId)
      .maybeSingle();

    if (!row) return;
    const data = row.data && typeof row.data === 'object' ? row.data : {};
    const items = Array.isArray(row.items) && row.items.length > 0 ? row.items : data.items || [];
    const labSlugs = getOrderDigitalLabSlugs({ items });
    const hasDigitalLab = labSlugs.length > 0;
    const total = Number(row.total_amount ?? data.totalAmount ?? 0);
    const userId = String(row.user_id || data.userId || '').trim();

    if (userId) {
      await createNotification({
        userId,
        type: hasDigitalLab ? 'lab' : 'order',
        title: hasDigitalLab
          ? `Order #${orderId} Confirmed & Digital Lab Unlocked!`
          : `Order #${orderId} Confirmed!`,
        body: hasDigitalLab
          ? 'Your payment is verified. Open your interactive Digital Lab guide now while we pack your kit.'
          : 'Your components are queued for bench-testing & dispatch.',
        actionUrl: `/orders/${orderId}`,
        metadata: {
          orderId,
          hasDigitalLab,
          unlockedLabSlugs: labSlugs,
        },
      });
    }

    await notifyAdmins({
      type: 'payment',
      title: `New Paid Order #${orderId} (₹${total.toLocaleString('en-IN')})`,
      body: hasDigitalLab
        ? 'Kit order verified and ready for packing.'
        : 'Spare parts order verified and queued for QC & dispatch.',
      actionUrl: '/admin/orders',
      metadata: { orderId, totalAmount: total, hasDigitalLab },
    });

    await checkAndNotifyLowStockForItems(items);
  } catch (err: any) {
    console.warn('[Notifications] notifyOrderPaymentConfirmed error:', err?.message || err);
  }
}

/**
 * Checks stock <= 3 for finalized order items (or a single updated product)
 * and sends a deduplicated (1 per item per 24h) low-stock alert to admins.
 */
export async function checkAndNotifyLowStockForItems(items: any[]): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase || !Array.isArray(items) || items.length === 0) return;

    const adminIds = await getAdminUserIds();
    if (adminIds.length === 0) return;

    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    for (const item of items) {
      const productId = String(item?.product_id || item?.productId || item?.itemId || '').trim();
      if (!productId) continue;

      const isProject =
        String(item?.item_type || item?.itemType || '').toLowerCase() === 'project';
      const table = isProject ? 'projects' : 'products';

      const { data: prodRow } = await supabase
        .from(table)
        .select('id, status, stock, data')
        .eq('id', productId)
        .maybeSingle();

      if (!prodRow) continue;
      const pData = prodRow.data && typeof prodRow.data === 'object' ? prodRow.data : {};
      const status = String(prodRow.status || pData.status || 'published');
      if (status !== 'published' && status !== 'active') continue;

      const stock = Number(prodRow.stock ?? pData.stock ?? 999);
      if (!Number.isFinite(stock) || stock > 3) continue;

      const name = String(pData.name || pData.title || item?.title || productId);

      // Deduplicate: check if a stock alert for this item already exists in the last 24h
      const { data: existing } = await supabase
        .from('user_notifications')
        .select('id')
        .eq('type', 'stock')
        .gte('created_at', sinceIso)
        .contains('metadata', { itemId: productId })
        .limit(1);

      if (existing && existing.length > 0) continue;

      await notifyAdmins({
        type: 'stock',
        title: `Low Stock: ${name} has only ${Math.max(0, stock)} left`,
        body: `Restock soon to avoid running out on the storefront.`,
        actionUrl: '/admin/catalog',
        metadata: { itemId: productId, table, stock: Math.max(0, stock) },
      });
    }
  } catch (err: any) {
    console.warn('[Notifications] Low-stock check error:', err?.message || err);
  }
}

export async function notifyOrderStatusUpdated(params: {
  orderId: string;
  userId: string;
  status: string;
  courierName?: string | null;
  trackingId?: string | null;
}): Promise<void> {
  const status = String(params.status || '').trim().toLowerCase();
  const courier = String(params.courierName || '').trim();
  const awb = String(params.trackingId || '').trim();

  let title = `Order #${params.orderId} Update`;
  let body = `Your order status is now ${status.replace(/_/g, ' ')}.`;

  if (status === 'packed') {
    title = `Order #${params.orderId} Packed & QC Passed`;
    body = 'Your hardware has been packed and is waiting for courier pickup.';
  } else if (status === 'shipped') {
    title = `Order #${params.orderId} Shipped!`;
    body =
      courier || awb
        ? `Dispatched via ${courier || 'courier'}${awb ? ` · AWB: ${awb}` : ''}.`
        : 'Your package is on its way. Tap to view tracking details.';
  } else if (status === 'out_for_delivery') {
    title = `Order #${params.orderId} Out for Delivery`;
    body = 'Your package is out for delivery today. Please keep your phone handy.';
  } else if (status === 'delivered') {
    title = `Order #${params.orderId} Delivered`;
    body = 'Your order has been delivered. Enjoy building with CraftoLearn!';
  } else if (status === 'cancelled') {
    title = `Order #${params.orderId} Cancelled`;
    body = 'This order has been cancelled. Reach out to support if you need help.';
  } else if (status !== 'confirmed' && status !== 'processing') {
    return;
  }

  await createNotification({
    userId: params.userId,
    type: status === 'shipped' || status === 'out_for_delivery' || status === 'delivered' ? 'shipping' : 'order',
    title,
    body,
    actionUrl: `/orders/${params.orderId}`,
    metadata: {
      orderId: params.orderId,
      status,
      courierName: courier || null,
      trackingId: awb || null,
    },
  });
}
