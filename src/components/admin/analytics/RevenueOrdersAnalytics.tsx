import React, { useState } from 'react';
import { Order } from '../../../types';
import {
  DateRangeFilter,
  TimeSeriesPoint,
  isDateInRange,
  isOrderVerified,
  isOrderPendingVerification,
} from '../../../services/adminAnalyticsService';
import {
  IndianRupee,
  ShoppingBag,
  TrendingUp,
  Percent,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  PackageCheck,
  RotateCcw,
} from 'lucide-react';

interface RevenueOrdersAnalyticsProps {
  orders: Order[];
  timeSeries: TimeSeriesPoint[];
  filter: DateRangeFilter;
}

export const RevenueOrdersAnalytics: React.FC<RevenueOrdersAnalyticsProps> = ({
  orders,
  timeSeries,
  filter,
}) => {
  const [hoveredPoint, setHoveredPoint] = useState<TimeSeriesPoint | null>(null);

  // Filtered orders
  const periodOrders = orders.filter((o) => isDateInRange(o.createdAt, filter));
  const verifiedOrders = periodOrders.filter(isOrderVerified);
  const pendingOrders = periodOrders.filter(isOrderPendingVerification);
  const rejectedOrders = periodOrders.filter((o) => o.paymentStatus === 'rejected');
  const cancelledOrders = periodOrders.filter((o) => o.orderStatus === 'cancelled');

  const verifiedRevenue = verifiedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const averageOrderValue =
    verifiedOrders.length > 0 ? Math.round(verifiedRevenue / verifiedOrders.length) : 0;
  const totalDiscounts = verifiedOrders.reduce((sum, o) => sum + (o.discount || 0), 0);
  const totalShipping = verifiedOrders.reduce((sum, o) => sum + (o.shipping || 0), 0);

  // Fulfillment distribution
  const statusCounts = {
    pending: periodOrders.filter((o) => o.orderStatus === 'pending' || !o.orderStatus).length,
    confirmed: periodOrders.filter((o) => o.orderStatus === 'confirmed').length,
    processing: periodOrders.filter((o) => o.orderStatus === 'processing').length,
    shipped: periodOrders.filter((o) => o.orderStatus === 'shipped').length,
    delivered: periodOrders.filter((o) => o.orderStatus === 'delivered').length,
    cancelled: cancelledOrders.length,
  };

  // SVG Chart Dimensions & Calculations
  const chartHeight = 180;
  const chartWidth = 600;
  const maxRevenue = Math.max(...timeSeries.map((p) => p.verifiedRevenue), 100);

  const pointsString = timeSeries
    .map((p, idx) => {
      const x = (idx / Math.max(timeSeries.length - 1, 1)) * (chartWidth - 40) + 20;
      const y = chartHeight - 30 - (p.verifiedRevenue / maxRevenue) * (chartHeight - 60);
      return `${x},${y}`;
    })
    .join(' ');

  const areaString = `20,${chartHeight - 30} ${pointsString} ${
    chartWidth - 20
  },${chartHeight - 30}`;

  return (
    <div className="space-y-6">
      {/* 4 Financial Micro-Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Verified Revenue
            </span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            ₹{verifiedRevenue.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">
            From {verifiedOrders.length} confirmed orders
          </p>
        </div>

        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Average Order Value
            </span>
            <TrendingUp className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            ₹{averageOrderValue.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">Per verified checkout</p>
        </div>

        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Discounts Applied
            </span>
            <Percent className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            ₹{totalDiscounts.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">Coupon promotions used</p>
        </div>

        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Shipping Collected
            </span>
            <Truck className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            ₹{totalShipping.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">Carrier freight fees</p>
        </div>
      </div>

      {/* Main Revenue Chart & Fulfillment Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SVG Revenue Over Time Line Chart */}
        <div className="lg:col-span-2 bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                Verified Daily Revenue Trend
              </h3>
              <p className="text-[11px] text-stone-400 mt-0.5">
                Excludes pending & rejected manual UPI orders
              </p>
            </div>
            {hoveredPoint && (
              <div className="text-right">
                <span className="text-[11px] font-bold text-stone-500">{hoveredPoint.label}: </span>
                <span className="font-mono font-black text-stone-900 text-xs">
                  ₹{hoveredPoint.verifiedRevenue.toLocaleString()} ({hoveredPoint.orderCount} orders)
                </span>
              </div>
            )}
          </div>

          {timeSeries.length === 0 || verifiedRevenue === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-center text-stone-400 text-xs">
              <IndianRupee className="w-8 h-8 text-stone-300 mb-1" />
              <span>No verified revenue recorded for this period.</span>
            </div>
          ) : (
            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-auto overflow-visible select-none"
              >
                <defs>
                  <linearGradient id="revenueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#f97316" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Grid Lines */}
                <line
                  x1="20"
                  y1={chartHeight - 30}
                  x2={chartWidth - 20}
                  y2={chartHeight - 30}
                  stroke="#e7e5e4"
                  strokeWidth="1"
                />
                <line
                  x1="20"
                  y1={(chartHeight - 30) / 2}
                  x2={chartWidth - 20}
                  y2={(chartHeight - 30) / 2}
                  stroke="#f5f5f4"
                  strokeDasharray="4"
                  strokeWidth="1"
                />

                {/* Gradient Area Fill */}
                <polygon points={areaString} fill="url(#revenueGrad)" />

                {/* Line Path */}
                <polyline
                  fill="none"
                  stroke="#ea580c"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pointsString}
                />

                {/* Interactive Points */}
                {timeSeries.map((p, idx) => {
                  const x = (idx / Math.max(timeSeries.length - 1, 1)) * (chartWidth - 40) + 20;
                  const y =
                    chartHeight - 30 - (p.verifiedRevenue / maxRevenue) * (chartHeight - 60);
                  const isHovered = hoveredPoint?.date === p.date;
                  return (
                    <g
                      key={p.date}
                      onMouseEnter={() => setHoveredPoint(p)}
                      onMouseLeave={() => setHoveredPoint(null)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={x}
                        cy={y}
                        r={isHovered ? 5 : 3.5}
                        fill={isHovered ? '#c2410c' : '#ffffff'}
                        stroke="#ea580c"
                        strokeWidth={isHovered ? '2.5' : '2'}
                      />
                      {/* X-axis labels for first, middle, and last points */}
                      {(idx === 0 ||
                        idx === Math.floor(timeSeries.length / 2) ||
                        idx === timeSeries.length - 1) && (
                        <text
                          x={x}
                          y={chartHeight - 12}
                          fontSize="9"
                          fill="#78716c"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {p.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Fulfillment & Payment Breakdown */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-stone-100">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
              Fulfillment Status
            </h3>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Current pipeline for {periodOrders.length} period orders
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <span className="font-bold text-stone-700">Pending Dispatch</span>
              </div>
              <span className="font-mono font-black text-stone-900">
                {statusCounts.pending}
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-stone-700">Confirmed / Processing</span>
              </div>
              <span className="font-mono font-black text-stone-900">
                {statusCounts.confirmed + statusCounts.processing}
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-indigo-600" />
                <span className="font-bold text-stone-700">Shipped In Transit</span>
              </div>
              <span className="font-mono font-black text-stone-900">
                {statusCounts.shipped}
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-stone-700">Delivered</span>
              </div>
              <span className="font-mono font-black text-emerald-800">
                {statusCounts.delivered}
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl">
              <div className="flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-500" />
                <span className="font-bold text-stone-700">Cancelled / Returned</span>
              </div>
              <span className="font-mono font-black text-rose-700">
                {statusCounts.cancelled}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
