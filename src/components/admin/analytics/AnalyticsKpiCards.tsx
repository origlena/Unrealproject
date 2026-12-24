import React from 'react';
import { ExecutiveKPIs } from '../../../services/adminAnalyticsService';
import {
  ShoppingBag,
  CheckCircle2,
  Clock,
  IndianRupee,
  Users,
  Award,
  TrendingUp,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';

interface AnalyticsKpiCardsProps {
  kpis: ExecutiveKPIs;
  onNavigateTab: (tab: string) => void;
}

export const AnalyticsKpiCards: React.FC<AnalyticsKpiCardsProps> = ({
  kpis,
  onNavigateTab,
}) => {
  const verificationRate =
    kpis.totalOrders > 0
      ? Math.round((kpis.verifiedOrders / kpis.totalOrders) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* 6 Top Core KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* 1. Total Orders */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-stone-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Total Orders
            </span>
            <div className="w-8 h-8 rounded-xl bg-stone-100 group-hover:bg-stone-200 flex items-center justify-center text-stone-700 transition-colors">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
              {kpis.totalOrders}
            </p>
            <p className="text-[11px] text-stone-400 font-medium mt-0.5 truncate">
              {kpis.allTimeTotalOrders} all-time records
            </p>
          </div>
        </div>

        {/* 2. Verified / Paid Orders */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-emerald-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              Verified / Paid
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 group-hover:bg-emerald-100 flex items-center justify-center text-emerald-600 transition-colors">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-emerald-950 font-mono tracking-tight">
              {kpis.verifiedOrders}
            </p>
            <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-bold mt-0.5">
              <span>{verificationRate}%</span>
              <span className="text-stone-400 font-normal">conversion</span>
            </div>
          </div>
        </div>

        {/* 3. Pending Payment Verification */}
        <div
          onClick={() => onNavigateTab('orders')}
          className={`p-4 bg-white border rounded-2xl shadow-xs transition-all cursor-pointer group flex flex-col justify-between ${
            kpis.pendingVerificationOrders > 0
              ? 'border-amber-300 bg-amber-50/30 hover:border-amber-400'
              : 'border-stone-200/90 hover:border-stone-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              Pending Verification
            </span>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                kpis.pendingVerificationOrders > 0
                  ? 'bg-amber-100 text-amber-900 animate-pulse'
                  : 'bg-stone-100 text-stone-600'
              }`}
            >
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p
              className={`text-2xl font-black font-mono tracking-tight ${
                kpis.pendingVerificationOrders > 0 ? 'text-amber-950' : 'text-stone-900'
              }`}
            >
              {kpis.pendingVerificationOrders}
            </p>
            <p className="text-[11px] font-bold text-amber-700 mt-0.5 truncate">
              {kpis.pendingVerificationAmount > 0
                ? `₹${kpis.pendingVerificationAmount.toLocaleString()} awaiting audit`
                : 'Queue is clear'}
            </p>
          </div>
        </div>

        {/* 4. Total Verified Revenue */}
        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-stone-300 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Verified Revenue
            </span>
            <div className="w-8 h-8 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
              ₹{kpis.totalVerifiedRevenue.toLocaleString()}
            </p>
            <p className="text-[11px] text-stone-500 font-medium mt-0.5">
              AOV: <strong className="text-stone-800 font-mono">₹{kpis.averageOrderValue.toLocaleString()}</strong>
            </p>
          </div>
        </div>

        {/* 5. Active Students */}
        <div
          onClick={() => onNavigateTab('learning')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-blue-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
              Active Students
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 group-hover:bg-blue-100 flex items-center justify-center text-blue-600 transition-colors">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
              {kpis.activeStudents}
            </p>
            <p className="text-[11px] text-stone-400 font-medium mt-0.5 truncate">
              {kpis.allTimeActiveStudents} registered learners
            </p>
          </div>
        </div>

        {/* 6. Completed Projects */}
        <div
          onClick={() => onNavigateTab('learning')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-purple-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-800">
              Curricula Completed
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 group-hover:bg-purple-100 flex items-center justify-center text-purple-600 transition-colors">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
              {kpis.completedProjectsCount}
            </p>
            <p className="text-[11px] text-stone-400 font-medium mt-0.5 truncate">
              {kpis.certificatesIssuedCount} certificates issued
            </p>
          </div>
        </div>
      </div>

      {/* Secondary Operational Status Bar */}
      <div className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-stone-600">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          <span>
            All-Time Verified Lifetime Revenue:{' '}
            <strong className="text-stone-900 font-mono font-bold">
              ₹{kpis.allTimeVerifiedRevenue.toLocaleString()}
            </strong>{' '}
            across <span className="font-mono font-bold">{kpis.allTimeVerifiedOrders}</span> verified shipments.
          </span>
        </div>

        {kpis.rejectedOrders > 0 && (
          <div className="flex items-center gap-1.5 text-rose-700 font-bold">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
            <span>{kpis.rejectedOrders} rejected/invalid payment attempts</span>
          </div>
        )}
      </div>
    </div>
  );
};
