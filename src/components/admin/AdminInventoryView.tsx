import React, { useState, useEffect } from 'react';
import { Product } from '../../types';
import { productService } from '../../services/productService';
import { EmptyState } from '../common/EmptyState';
import {
  Boxes,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';

interface AdminInventoryViewProps {
  onCatalogChanged?: () => void;
}

export const AdminInventoryView: React.FC<AdminInventoryViewProps> = ({ onCatalogChanged }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await productService.getAllProducts();
      setProducts(data);
    } catch (err) {
      console.error('Error loading inventory:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleStockChange = async (id: string, newStock: number) => {
    if (newStock < 0) return;
    try {
      setUpdatingId(id);
      await productService.updateStock(id, newStock);
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, stock: newStock } : p))
      );
      onCatalogChanged?.();
    } catch (err) {
      console.error('Error updating inventory stock:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const totalUnits = products.reduce((sum, p) => sum + (p.stock || 0), 0);
  const totalValuation = products.reduce(
    (sum, p) => sum + (p.stock || 0) * (p.price || 0),
    0
  );
  const lowStockCount = products.filter(
    (p) => p.stock <= (p.lowStockThreshold || 5)
  ).length;

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku?.toLowerCase().includes(searchQuery.toLowerCase());

    const isLow = p.stock <= (p.lowStockThreshold || 5);
    const matchesLow = !onlyLowStock || isLow;

    return matchesSearch && matchesLow;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Parts Stock Control
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Inventory & Stock Manager
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Monitor real-time warehouse stock across Project Kits and Spare Parts. Kit stock automatically mirrors to its linked Digital Lab record.
          </p>
        </div>

        <button
          type="button"
          onClick={loadProducts}
          className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer self-start sm:self-auto"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
          <span className="text-xs font-bold text-stone-500">Total Units in Stock</span>
          <p className="text-2xl font-extrabold text-stone-900">{totalUnits} units</p>
        </div>

        <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
          <span className="text-xs font-bold text-stone-500">Total Catalog Inventory Value</span>
          <p className="text-2xl font-extrabold text-stone-900">
            ₹{totalValuation.toLocaleString()}
          </p>
        </div>

        <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
          <span className="text-xs font-bold text-stone-500">Low Stock Warnings</span>
          <p className="text-2xl font-extrabold text-amber-600">{lowStockCount} items</p>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-4 border border-stone-200/90 rounded-2xl flex flex-col sm:flex-row gap-4 items-center justify-between shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by kit title or SKU..."
            className="w-full pl-9.5 pr-4 py-2 text-xs border border-stone-200 bg-stone-50 text-stone-900 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-stone-900"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-600 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyLowStock}
            onChange={(e) => setOnlyLowStock(e.target.checked)}
            className="w-4 h-4 rounded text-stone-900"
          />
          <span>Show only low stock items</span>
        </label>
      </div>

      {/* Inventory Table */}
      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 border border-stone-200 bg-stone-100 rounded-2xl" />
          ))}
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="overflow-x-auto border border-stone-200/90 bg-white rounded-2xl shadow-2xs">
          <table className="w-full text-left text-xs text-stone-600">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4">Kit & SKU</th>
                <th className="py-3 px-4">Unit Price</th>
                <th className="py-3 px-4">Cost Price</th>
                <th className="py-3 px-4">Threshold</th>
                <th className="py-3 px-4">Current Stock Units</th>
                <th className="py-3 px-4">Inventory Value</th>
                <th className="py-3 px-4 text-right">Quick Stock Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-medium">
              {filteredProducts.map((p) => {
                const isLow = p.stock <= (p.lowStockThreshold || 5);
                const isOut = p.stock === 0;

                return (
                  <tr key={p.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 border border-stone-200">
                          {p.images?.[0] ? (
                            <img
                              src={p.images[0]}
                              alt={p.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-stone-400">
                              <Boxes className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-stone-900">{p.name}</p>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                p.productType === 'kit' || p.product_type === 'kit' || Boolean(p.linkedProjectSlug?.trim())
                                  ? 'bg-[#DBEAFE] text-[#2563EB]'
                                  : 'bg-[#F1F5F9] text-[#334155]'
                              }`}
                            >
                              {p.productType === 'kit' || p.product_type === 'kit' || Boolean(p.linkedProjectSlug?.trim())
                                ? 'Kit'
                                : 'Part'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-stone-400">
                            {p.sku || 'NO-SKU'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-bold text-stone-900">
                      ₹{p.price.toLocaleString()}
                    </td>

                    <td className="py-3.5 px-4 text-stone-500">
                      {p.costPrice ? `₹${p.costPrice.toLocaleString()}` : '—'}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-stone-500">
                      {p.lowStockThreshold || 5} units
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-black text-sm ${
                            isOut
                              ? 'text-rose-600'
                              : isLow
                              ? 'text-amber-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {p.stock}
                        </span>
                        {isOut && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">
                            Out of Stock
                          </span>
                        )}
                        {!isOut && isLow && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800">
                            Low Stock
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-bold text-stone-900">
                      ₹{((p.stock || 0) * (p.price || 0)).toLocaleString()}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStockChange(p.id, Math.max(0, p.stock - 5))}
                          disabled={updatingId === p.id || p.stock === 0}
                          className="px-2 py-1 text-[11px] font-bold border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                          title="Decrease 5"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStockChange(p.id, Math.max(0, p.stock - 1))}
                          disabled={updatingId === p.id || p.stock === 0}
                          className="px-2 py-1 text-[11px] font-bold border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                          title="Decrease 1"
                        >
                          -1
                        </button>

                        <input
                          type="number"
                          min={0}
                          value={p.stock}
                          onChange={(e) => handleStockChange(p.id, Number(e.target.value))}
                          disabled={updatingId === p.id}
                          className="w-16 px-2 py-1 text-center font-mono font-bold text-xs border border-stone-300 rounded-lg bg-stone-50 text-stone-900"
                        />

                        <button
                          type="button"
                          onClick={() => handleStockChange(p.id, p.stock + 1)}
                          disabled={updatingId === p.id}
                          className="px-2 py-1 text-[11px] font-bold border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                          title="Add 1"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStockChange(p.id, p.stock + 10)}
                          disabled={updatingId === p.id}
                          className="px-2 py-1 text-[11px] font-bold border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                          title="Add 10"
                        >
                          +10
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Boxes}
          title="No inventory products found"
          description="Products created in the Store Catalog will appear here with dynamic stock management."
        />
      )}
    </div>
  );
};
