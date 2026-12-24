import React from 'react';
import { Order } from '../../../types';
import { isOrderPendingVerification } from '../../../services/adminAnalyticsService';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  FileText,
  User,
} from 'lucide-react';

interface PaymentOperationsQueueProps {
  orders: Order[];
  onNavigateTab: (tab: string) => void;
}

export const PaymentOperationsQueue: React.FC<PaymentOperationsQueueProps> = ({
  orders,
  onNavigateTab,
}) => {
  const pendingOrders = orders.filter(isOrderPendingVerification);
  const pendingTotalAmount = pendingOrders.reduce((sum, o) => sum + (o.total || 0), 0);

  if (pendingOrders.length === 0) {
    return (
      <div className="p-5 bg-emerald-50/50 border border-emerald-200/80 rounded-2xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
              Payment Verification Queue Clear
            </h3>
            <p className="text-xs text-emerald-700 mt-0.5">
              No legacy payment proofs are pending review. Razorpay payments are verified automatically.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <span>All Orders</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Alert Banner */}
      <div className="p-4 sm:p-5 bg-amber-50 border-2 border-amber-300/80 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-amber-950 tracking-tight">
                {pendingOrders.length} {pendingOrders.length === 1 ? 'Order Requires' : 'Orders Require'} Payment Verification
              </h3>
              <span className="px-2 py-0.5 bg-amber-200/70 text-amber-900 text-[10px] font-black uppercase rounded-md">
                Action Required
              </span>
            </div>
            <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
              Total <strong className="font-mono font-bold">₹{pendingTotalAmount.toLocaleString()}</strong> in pending/legacy payments requiring review before dispatch and Digital Lab unlock.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="px-4 py-2.5 bg-amber-900 hover:bg-amber-950 active:bg-black text-white text-xs font-extrabold rounded-xl shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors"
        >
          <span>Open Verification Desk</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Queue Table */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-600" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
              Pending Payment Queue ({pendingOrders.length})
            </h4>
          </div>
          <span className="text-xs font-mono text-stone-400">Sort: Newest First</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-100 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                <th className="py-2.5 px-3">Order ID</th>
                <th className="py-2.5 px-3">Customer / Student</th>
                <th className="py-2.5 px-3">Kit / Items</th>
                <th className="py-2.5 px-3">Total Amount</th>
                <th className="py-2.5 px-3">Payment Proof</th>
                <th className="py-2.5 px-3">Date Placed</th>
                <th className="py-2.5 px-3 text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {pendingOrders.map((o) => (
                <tr key={o.id} className="hover:bg-stone-50/70 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-stone-900">
                    #{o.id.slice(-8).toUpperCase()}
                  </td>
                  <td className="py-3 px-3">
                    <p className="font-bold text-stone-900 truncate max-w-[160px]">
                      {o.shippingAddress?.fullName || 'Student'}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate max-w-[160px]">
                      {o.userEmail || o.shippingAddress?.email || 'N/A'}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-stone-700">
                    <p className="font-medium truncate max-w-[200px]">
                      {o.items?.[0]?.productName || 'STEM Kit'}
                    </p>
                    {o.items && o.items.length > 1 && (
                      <span className="text-[10px] text-stone-400">
                        +{o.items.length - 1} other item{o.items.length > 2 ? 's' : ''}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-stone-900">
                    ₹{o.total?.toLocaleString() || 0}
                  </td>
                  <td className="py-3 px-3">
                    {o.paymentProofUrl ? (
                      <a
                        href={o.paymentProofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold hover:bg-blue-100"
                      >
                        <span>Receipt / UTR</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-md text-[10px] font-bold">
                        Proof Pending
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-stone-500 text-[11px]">
                    {o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN') : 'N/A'}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('orders')}
                      className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
                    >
                      Audit Order
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
