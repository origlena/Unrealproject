import React, { useState } from 'react';
import {
  ProductAnalyticsSummary,
  ComponentDemandSummary,
} from '../../../services/adminAnalyticsService';
import {
  Package,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Boxes,
  Cpu,
} from 'lucide-react';

interface InventoryShopAnalyticsProps {
  productSummaries: ProductAnalyticsSummary[];
  demandSummaries: ComponentDemandSummary[];
  onNavigateTab: (tab: string) => void;
}

export const InventoryShopAnalytics: React.FC<InventoryShopAnalyticsProps> = ({
  productSummaries,
  demandSummaries,
  onNavigateTab,
}) => {
  const [activeTab, setActiveTab] = useState<'products' | 'demand'>('products');

  const healthyCount = productSummaries.filter((p) => !p.isLowStock && !p.isOutOfStock).length;
  const lowStockCount = productSummaries.filter((p) => p.isLowStock).length;
  const outOfStockCount = productSummaries.filter((p) => p.isOutOfStock).length;

  const riskComponents = demandSummaries.filter((d) => d.isRisk);

  return (
    <div className="space-y-6">
      {/* 3 Inventory Health Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              Optimal Stock Levels
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-stone-900 font-mono tracking-tight">
            {healthyCount}
          </p>
          <p className="text-[11px] text-stone-400 font-medium">Above low-stock threshold</p>
        </div>

        <div
          onClick={() => onNavigateTab('inventory')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-amber-300 transition-all cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              Low Stock Warnings
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-amber-950 font-mono tracking-tight">
            {lowStockCount}
          </p>
          <p className="text-[11px] text-amber-700 font-bold">Needs warehouse reorder →</p>
        </div>

        <div
          onClick={() => onNavigateTab('inventory')}
          className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs hover:border-rose-300 transition-all cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
              Depleted / Out of Stock
            </span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-rose-700 font-mono tracking-tight">
            {outOfStockCount}
          </p>
          <p className="text-[11px] text-rose-600 font-medium">Cannot be purchased online</p>
        </div>
      </div>

      {/* Cross-Project Risk Banner if any */}
      {riskComponents.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-3 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-extrabold text-amber-950">
              High Project Demand Risk ({riskComponents.length} Hardware Components)
            </h4>
            <p className="text-amber-800 mt-0.5">
              The following components are required by multiple published project kits but warehouse
              stock is under 5 units:{' '}
              <strong>{riskComponents.map((r) => r.componentName).join(', ')}</strong>. This may
              lead to kit fulfillment bottlenecks.
            </p>
          </div>
        </div>
      )}

      {/* Tabbed Table Container */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'products'
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              Shop Product Velocity ({productSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('demand')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'demand'
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              Cross-Project BOM Demand ({demandSummaries.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
          >
            <span>Open Inventory Control</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeTab === 'products' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-100 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                  <th className="py-2.5 px-3">Product Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Price</th>
                  <th className="py-2.5 px-3">Units Sold</th>
                  <th className="py-2.5 px-3">Verified Revenue</th>
                  <th className="py-2.5 px-3 text-right">Warehouse Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {productSummaries.map((p) => (
                  <tr key={p.product.id} className="hover:bg-stone-50/70 transition-colors">
                    <td className="py-3 px-3">
                      <p className="font-bold text-stone-900 truncate max-w-[220px]">
                        {p.product.name}
                      </p>
                      <span className="text-[10px] text-stone-400 font-mono">
                        SKU: {p.product.sku || 'N/A'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          p.isProjectKit
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {p.isProjectKit ? 'Project Kit' : 'Shop Part'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-stone-700">₹{p.product.price}</td>
                    <td className="py-3 px-3 font-mono font-bold text-stone-900">
                      {p.unitsSold}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-800">
                      ₹{p.verifiedRevenue.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono font-bold text-xs ${
                          p.isOutOfStock
                            ? 'bg-rose-100 text-rose-800'
                            : p.isLowStock
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {p.stock} units
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-100 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                  <th className="py-2.5 px-3">Hardware Component</th>
                  <th className="py-2.5 px-3">Required By Projects</th>
                  <th className="py-2.5 px-3">Matched Shop Part</th>
                  <th className="py-2.5 px-3">Available Stock</th>
                  <th className="py-2.5 px-3 text-right">Risk Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {demandSummaries.map((d, i) => (
                  <tr key={i} className="hover:bg-stone-50/70 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-stone-900">
                      {d.componentName}
                    </td>
                    <td className="py-3 px-3 text-stone-600">
                      <span className="font-bold text-stone-900">{d.requiredByProjects.length}</span>{' '}
                      kits: <span className="text-[11px]">{d.requiredByProjects.slice(0, 2).join(', ')}</span>
                      {d.requiredByProjects.length > 2 && (
                        <span className="text-[10px] text-stone-400">
                          {' '}+{d.requiredByProjects.length - 2} more
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-stone-700">
                      {d.matchedProduct ? (
                        <span className="font-medium text-stone-900 truncate block max-w-[180px]">
                          {d.matchedProduct.name}
                        </span>
                      ) : (
                        <span className="text-stone-400 italic">No direct shop match</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-stone-900">
                      {d.availableStock} units
                    </td>
                    <td className="py-3 px-3 text-right">
                      {d.isRisk ? (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-black uppercase rounded-md">
                          High Demand Risk
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-md">
                          Adequate Stock
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
