import React, { useEffect, useState } from 'react';
import { Order } from '../types';
import { orderService } from '../services/orderService';
import { BRAND, hasActiveGstInvoice } from '../config/brand';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import {
  ArrowLeft,
  Printer,
  Truck,
  GraduationCap,
  Download,
  Calendar,
  MapPin,
  CreditCard,
  Building,
  ShieldCheck,
  Package,
  Copy,
  Check
} from 'lucide-react';

interface OrderDetailsPageProps {
  orderId: string;
  navigate: (path: string) => void;
}

export const OrderDetailsPage: React.FC<OrderDetailsPageProps> = ({ orderId, navigate }) => {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await orderService.getOrderById(orderId);
        setOrder(data);
      } catch (err: any) {
        console.error('Error fetching order invoice:', err);
        setError('Failed to load invoice details.');
      } finally {
        setLoading(false);
      }
    };

    if (orderId) {
      fetchOrder();
    }
  }, [orderId]);

  const handleCopyOrderId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-stone-200 rounded-lg" />
        <div className="h-96 bg-stone-100 rounded-xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title="Order Not Found"
          description={error || "We couldn't retrieve this order record."}
          actionText="Back to Orders"
          onAction={() => navigate('/account/orders')}
        />
      </div>
    );
  }

  const orderDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6 print:p-0">
      {/* Top Navigation */}
      <div className="flex items-center justify-between print:hidden">
        <button
          type="button"
          onClick={() => navigate('/account/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-emerald-700 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Orders
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/track-order/${order.id}`)}
            className="px-4 py-2 border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-4 h-4 text-emerald-700" />
            <span>Track Shipment</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Official Invoice</span>
          </button>
        </div>
      </div>

      {/* Printable Invoice Container */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10 shadow-xs space-y-8 print:border-none print:shadow-none print:p-0">
        {/* Invoice Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6 border-b border-stone-200">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xl sm:text-2xl font-black font-display tracking-wider text-stone-900">
                {BRAND.name}
              </span>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                STEM HARDWARE LABS
              </span>
            </div>
            <p className="text-xs text-stone-500">
              {BRAND.legalName}
            </p>
            <p className="text-[11px] text-stone-400">
              {BRAND.address}
              {hasActiveGstInvoice() ? ` · GSTIN: ${BRAND.gstin}` : ''}
            </p>
          </div>

          <div className="sm:text-right space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-stone-500 block">
              {hasActiveGstInvoice() ? 'Tax Invoice' : 'Order Receipt / Bill of Supply'}
            </span>
            <div className="flex items-center sm:justify-end gap-1.5">
              <span className="font-mono text-xs sm:text-sm font-black text-stone-900 select-all">
                {order.id}
              </span>
              <button
                type="button"
                onClick={() => handleCopyOrderId(order.id)}
                className="p-1 rounded text-stone-400 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer print:hidden"
                title="Copy Order ID"
              >
                {copiedId ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <span className="text-xs text-stone-600 block">Date: {orderDate}</span>
          </div>
        </div>

        {/* Customer & Shipping Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs">
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block">
              Billed & Shipped To:
            </span>
            <p className="font-bold text-sm text-stone-900">{order.shippingAddress.fullName}</p>
            <p className="text-stone-600 leading-relaxed">
              {order.shippingAddress.addressLine1}
              {order.shippingAddress.addressLine2 ? `, ${order.shippingAddress.addressLine2}` : ''}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.postalCode}
              <br />
              {order.shippingAddress.country}
            </p>
            <p className="text-stone-600">
              <span className="font-semibold">Phone:</span> {order.shippingAddress.phone}
              <br />
              <span className="font-semibold">Email:</span> {order.userEmail || order.shippingAddress.email}
            </p>
          </div>

          <div className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
              Order Fulfillment & Payment
            </span>
            <div className="flex items-center justify-between">
              <span className="text-stone-600">Order Status:</span>
              <Badge
                variant={
                  order.orderStatus === 'delivered'
                    ? 'emerald'
                    : order.orderStatus === 'confirmed' && (order.paymentStatus === 'verified' || order.paymentStatus === 'paid')
                    ? 'emerald'
                    : order.orderStatus === 'cancelled'
                    ? 'rose'
                    : 'blue'
                }
                size="sm"
              >
                {order.orderStatus === 'confirmed' && order.paymentStatus !== 'verified' && order.paymentStatus !== 'paid'
                  ? 'ORDER PLACED'
                  : order.orderStatus.toUpperCase()}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-600">Payment Status:</span>
              <span className={`font-bold text-xs uppercase px-2 py-0.5 rounded ${
                order.paymentStatus === 'verified' || order.paymentStatus === 'paid'
                  ? 'bg-emerald-100 text-emerald-800'
                  : order.paymentStatus === 'verification_pending'
                  ? 'bg-amber-100 text-amber-900'
                  : order.paymentStatus === 'rejected'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-stone-100 text-stone-700'
              }`}>
                {order.paymentStatus === 'verification_pending'
                  ? 'Verification Pending'
                  : order.paymentStatus === 'verified' || order.paymentStatus === 'paid'
                  ? 'Paid & Verified'
                  : order.paymentStatus === 'rejected'
                  ? 'Payment Rejected'
                  : 'Payment Pending'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-600">Payment Method:</span>
              <span className="font-semibold text-stone-800">
                {order.paymentMethod === 'qr_upi' ? 'Legacy UPI' : 'Razorpay Online'}
              </span>
            </div>
            {order.trackingNumber && (
              <div className="flex items-center justify-between">
                <span className="text-stone-600">Courier Tracking AWB:</span>
                <span className="font-mono font-bold text-stone-900">{order.trackingNumber}</span>
              </div>
            )}
            {order.paymentStatus !== 'verified' && order.paymentStatus !== 'paid' && order.paymentStatus !== 'refunded' && (
              <div className="pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => navigate(`/payment/${order.id}`)}
                  className="w-full py-1.5 bg-[#111111] hover:bg-[#262626] text-white rounded-lg font-bold text-center text-xs transition-colors cursor-pointer print:hidden"
                >
                  Complete Razorpay Payment
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Itemized Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                <th className="py-3 px-2">Item Description</th>
                <th className="py-3 px-2 text-center">Qty</th>
                <th className="py-3 px-2 text-right">Unit Price</th>
                <th className="py-3 px-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {order.items.map((item, idx) => {
                const isPaymentVerified = order.paymentStatus === 'verified' || order.paymentStatus === 'paid';
                return (
                  <tr key={idx} className="hover:bg-stone-50/50">
                    <td className="py-3.5 px-2">
                      <div className="font-bold text-stone-900 text-sm">{item.productName}</div>
                      <div className="text-[11px] text-stone-500">
                        STEM Hardware Lab Kit with Digital Guided Build Lab
                      </div>
                      {item.productSlug && (
                        <div className="mt-1">
                          {isPaymentVerified ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/learn/${item.productSlug}`)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer print:hidden"
                            >
                              <GraduationCap className="w-3.5 h-3.5" />
                              <span>Open Interactive Lab Guide</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-stone-400 print:hidden">
                              🔒 Interactive Lab Guide unlocks upon payment approval
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-2 text-center font-bold text-stone-800">{item.quantity}</td>
                    <td className="py-3.5 px-2 text-right text-stone-700">₹{item.price.toLocaleString('en-IN')}</td>
                    <td className="py-3.5 px-2 text-right font-extrabold text-stone-900">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Financial Summary */}
        <div className="pt-4 border-t border-stone-200 flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span className="font-bold text-stone-900">₹{order.subtotal.toLocaleString('en-IN')}</span>
            </div>

            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>Discount Applied</span>
                <span>-₹{order.discount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between text-stone-600">
              <span>Shipping & Handling</span>
              <span className="font-bold text-stone-900">
                {order.shipping === 0 ? 'FREE' : `₹${order.shipping}`}
              </span>
            </div>

            <div className="pt-3 border-t border-stone-200 flex justify-between text-base font-black text-stone-900">
              <span>Total Amount</span>
              <span>₹{order.total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Invoice Footer note */}
        <div className="pt-6 border-t border-stone-100 text-center text-[11px] text-stone-400 space-y-1">
          <p>Thank you for building with {BRAND.name}. Keep creating, wiring, and innovating!</p>
          <p>For support or hardware replacements, email {BRAND.supportEmail}</p>
        </div>
      </div>
    </div>
  );
};
