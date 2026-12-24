import React, { useEffect, useState } from 'react';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';
import { BRAND } from '../config/brand';
import { Order } from '../types';
import {
  ShieldCheck,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';

interface PaymentVerificationPageProps {
  orderId: string;
  navigate: (path: string) => void;
}

export const PaymentVerificationPage: React.FC<PaymentVerificationPageProps> = ({
  orderId,
  navigate,
}) => {
  const { currentUser } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadOrder = async () => {
      try {
        setLoading(true);
        const fetched = await orderService.getOrderById(orderId);
        if (!active) return;
        setOrder(fetched);
      } catch (err: any) {
        if (!active) return;
        setError(err.message || 'Unable to load order details.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOrder();
    return () => {
      active = false;
    };
  }, [orderId]);

  const handlePayWithRazorpay = async () => {
    if (!order) return;
    if (!currentUser) {
      navigate('/login');
      return;
    }

    try {
      setPaying(true);
      setError(null);
      const rzpOrder = await paymentService.createRazorpayOrder(order.id);

      await paymentService.openRazorpayCheckout({
        keyId: rzpOrder.keyId,
        razorpayOrderId: rzpOrder.orderId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        brandName: BRAND.name,
        description: `Order ${order.id}`,
        prefill: {
          name: order.shippingAddress?.fullName,
          email: order.shippingAddress?.email || order.userEmail,
          contact: order.shippingAddress?.phone,
        },
        notes: { orderId: order.id },
        onSuccess: async (resp) => {
          try {
            await paymentService.verifyRazorpayPayment({
              orderId: order.id,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            navigate(`/order-confirmation/${order.id}`);
          } catch (verifyErr: any) {
            setError(
              verifyErr.message ||
                'Payment received. Our server is confirming the status—please refresh shortly.'
            );
          }
        },
        onFailure: (msg) => {
          setError(msg);
        },
      });
    } catch (err: any) {
      setError(err.message || 'Could not start Razorpay Checkout.');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-700 mx-auto" />
        <p className="text-sm text-stone-600 font-medium">Loading order payment status...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h1 className="text-2xl font-extrabold text-stone-900">Order Not Found</h1>
        <p className="text-sm text-stone-600">
          {error || 'We could not find this order under your account.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/account/orders')}
          className="px-6 py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold cursor-pointer"
        >
          View My Orders
        </button>
      </div>
    );
  }

  const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16 space-y-6">
      <button
        type="button"
        onClick={() => navigate(`/orders/${order.id}`)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-stone-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Order Details
      </button>

      <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-2 text-center">
          <div
            className={`w-14 h-14 rounded-xl mx-auto flex items-center justify-center ${
              isPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-600'
            }`}
          >
            {isPaid ? <CheckCircle2 className="w-7 h-7" /> : <CreditCard className="w-7 h-7" />}
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900">
            {isPaid ? 'Payment Confirmed' : 'Complete Your Payment'}
          </h1>
          <p className="text-xs text-stone-500 font-mono">Order ID: {order.id}</p>
        </div>

        <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-stone-600">Payable Amount</span>
            <span className="font-black text-stone-900">
              ₹{Number(order.total || 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-stone-500">Payment Status</span>
            <span className="font-bold uppercase text-stone-800">
              {order.paymentStatus.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {isPaid ? (
          <div className="space-y-3">
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-center font-medium">
              Your payment is verified. Any included Digital STEM Labs are unlocked in your account.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/order-confirmation/${order.id}`)}
              className="w-full py-3.5 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-sm font-bold cursor-pointer"
            >
              View Order Confirmation
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={paying}
              onClick={handlePayWithRazorpay}
              className="w-full py-4 bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white rounded-xl text-sm font-bold cursor-pointer flex items-center justify-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              {paying
                ? 'Opening Razorpay...'
                : `Pay ₹${Number(order.total || 0).toLocaleString('en-IN')} with Razorpay`}
            </button>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Secured by Razorpay · UPI, Cards, Netbanking & Wallets</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
