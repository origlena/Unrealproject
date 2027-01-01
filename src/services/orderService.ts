import { apiRequest } from '../lib/api';
import { storeDelete, storeGet, storeList, storeUpdate } from '../lib/supabaseStore';
import { Order, OrderStatus, PaymentStatus } from '../types';
import { normalizeDisplayCurrency } from '../utils/catalog';

const ORDERS = 'orders';

export interface PublicOrderTrackingResult {
  orderId: string;
  orderNumber: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  orderStatus: string;
  courierName: string | null;
  trackingId: string | null;
  trackingUrl: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  totalAmount: number;
  itemCount: number;
  destination: {
    city: string;
    state: string;
    pincodeMasked: string;
  };
  milestones: Array<{
    key: string;
    label: string;
    completed: boolean;
    timestamp: string | null;
  }>;
}

const mapOrder = (data: Record<string, any>): Order => {
  const addr = data.shippingAddress || {};
  return {
    id: data.id || '',
    orderNumber: data.orderNumber || data.order_number || '',
    userId: data.userId || '',
    userEmail: data.userEmail || data.customerEmail || '',
    items: Array.isArray(data.items)
      ? data.items.map((item: any) => ({
          productId: item.productId || item.product_id || item.itemId || item.item_id || '',
          productName: item.productName || item.name || item.title || 'Item',
          productSlug: item.productSlug || item.slug || '',
          price: Number(item.price ?? item.unitPrice ?? 0),
          quantity: Number(item.quantity ?? 1),
          subtotal: Number(
            item.subtotal ??
              item.lineTotal ??
              Number(item.price ?? item.unitPrice ?? 0) * Number(item.quantity ?? 1)
          ),
          thumbnail: item.thumbnail || '',
          sku: item.sku || '',
          projectId: item.projectId || item.project_id || null,
          linkedProjectSlug: item.linkedProjectSlug || item.project_slug || item.projectSlug || null,
          itemType: item.itemType || item.item_type || undefined,
          productType: item.productType || item.product_type || undefined,
          projectSlug: item.projectSlug || item.project_slug || null,
          product_id: item.product_id || item.productId || undefined,
          project_id: item.project_id || item.projectId || null,
          item_type: item.item_type || item.itemType || undefined,
          product_type: item.product_type || item.productType || undefined,
          project_slug: item.project_slug || item.projectSlug || null,
        }))
      : [],
    subtotal: Number(data.subtotal) || 0,
    discount: Number(data.discount ?? data.discountAmount) || 0,
    shipping: Number(data.shipping ?? data.shippingFee) || 0,
    total: Number(data.total ?? data.totalAmount) || 0,
    currency: normalizeDisplayCurrency(data.currency),
    paymentMethod: data.paymentMethod || data.paymentProvider || 'gateway',
    paymentStatus: (data.paymentStatus as PaymentStatus) || 'pending',
    paymentVerifiedAt: data.paymentVerifiedAt || data.paidAt || '',
    paymentVerifiedBy:
      data.paymentVerifiedBy ||
      data.paymentProvider ||
      (data.paymentSource === 'webhook' ? 'Gateway Webhook' : ''),
    paymentRejectedAt: data.paymentRejectedAt || '',
    paymentRejectedBy: data.paymentRejectedBy || '',
    paymentRejectionReason: data.paymentRejectionReason || data.paymentFailureReason || '',
    utrNumber: data.utrNumber || data.utr_number || data.gatewayPaymentId || '',
    orderStatus: (data.orderStatus as OrderStatus) || 'pending',
    trackingNumber: data.trackingNumber || data.trackingId || '',
    courierName: data.courierName || data.courier_name || '',
    trackingUrl: data.trackingUrl || data.tracking_url || '',
    hasDigitalLab: typeof data.hasDigitalLab === 'boolean' ? data.hasDigitalLab : undefined,
    unlockedLabSlugs: Array.isArray(data.unlockedLabSlugs) ? data.unlockedLabSlugs : undefined,
    shippingAddress: {
      savedAddressId: addr.savedAddressId || null,
      label: addr.label || null,
      customLabel: addr.customLabel || '',
      fullName: addr.fullName || data.customerName || '',
      email: addr.email || data.customerEmail || data.userEmail || '',
      phone: addr.phone || data.customerPhone || '',
      altPhone: addr.altPhone || '',
      addressLine1: addr.addressLine1 || '',
      addressLine2: addr.addressLine2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      postalCode: addr.postalCode || addr.pincode || '',
      country: addr.country || 'India',
      deliveryInstructions: addr.deliveryInstructions || '',
      latitude:
        typeof addr.latitude === 'number' && Number.isFinite(addr.latitude)
          ? addr.latitude
          : null,
      longitude:
        typeof addr.longitude === 'number' && Number.isFinite(addr.longitude)
          ? addr.longitude
          : null,
      formattedMapAddress: addr.formattedMapAddress || '',
    },
    notes: data.notes || '',
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: data.updatedAt || new Date().toISOString(),
    ...(data.razorpayOrderId ? { razorpayOrderId: data.razorpayOrderId } : {}),
    ...(data.razorpayPaymentId ? { razorpayPaymentId: data.razorpayPaymentId } : {}),
    ...(data.fulfillmentStatus ? { fulfillmentStatus: data.fulfillmentStatus } : {}),
    ...(data.couponCode ? { couponCode: data.couponCode } : {}),
  } as Order;
};

export const orderService = {
  async createServerOrder(payload: {
    items: Array<{
      productId?: string;
      projectId?: string;
      itemType?: 'product' | 'project';
      quantity: number;
    }>;
    shippingAddress: {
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
    };
    couponCode?: string;
    notes?: string;
  }): Promise<{
    order: any;
  }> {
    return apiRequest('/api/orders/create', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify(payload),
    });
  },

  async trackOrderPublic(params: {
    orderId: string;
    email?: string;
    phone?: string;
  }): Promise<PublicOrderTrackingResult> {
    const res = await apiRequest<{ tracking: PublicOrderTrackingResult }>('/api/orders/track', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return res.tracking;
  },

  async getUserOrders(userId: string, userEmail?: string): Promise<Order[]> {
    try {
      const all = (await storeList(ORDERS, { authRequired: true })).map(mapOrder);
      const email = userEmail?.toLowerCase().trim();
      return all
        .filter((o) => o.userId === userId || (email && o.userEmail?.toLowerCase() === email))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching user orders:', error);
      return [];
    }
  },

  async getAllOrders(): Promise<Order[]> {
    try {
      const all = (await storeList(ORDERS, { authRequired: true })).map(mapOrder);
      return all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching all orders:', error);
      return [];
    }
  },

  async getOrderById(id: string): Promise<Order | null> {
    try {
      const doc = await storeGet(ORDERS, id.trim(), { authRequired: true });
      return doc ? mapOrder(doc) : null;
    } catch (error) {
      console.error('Error getting order by id:', error);
      return null;
    }
  },

  async updateOrderStatus(
    id: string,
    updates:
      | OrderStatus
      | {
          orderStatus?: OrderStatus;
          paymentStatus?: PaymentStatus;
          trackingNumber?: string;
          trackingId?: string;
          courierName?: string;
          trackingUrl?: string;
        }
  ): Promise<void> {
    const payload: Record<string, unknown> = {};
    if (typeof updates === 'string') {
      payload.orderStatus = updates;
      payload.fulfillmentStatus = updates;
    } else {
      if (updates.orderStatus) {
        payload.orderStatus = updates.orderStatus;
        payload.fulfillmentStatus = updates.orderStatus;
      }
      if (updates.paymentStatus) payload.paymentStatus = updates.paymentStatus;
      const awb = updates.trackingId ?? updates.trackingNumber;
      if (awb !== undefined) {
        payload.trackingNumber = awb;
        payload.trackingId = awb;
      }
      if (updates.courierName !== undefined) {
        payload.courierName = updates.courierName;
      }
      if (updates.trackingUrl !== undefined) {
        payload.trackingUrl = updates.trackingUrl;
      }
    }
    await storeUpdate(ORDERS, id, payload);
  },

  async updatePaymentStatus(id: string, paymentStatus: PaymentStatus): Promise<void> {
    await storeUpdate(ORDERS, id, { paymentStatus });
  },

  async deleteOrder(id: string): Promise<void> {
    await storeDelete(ORDERS, id);
  },
};
