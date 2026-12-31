import React, { useState, useEffect } from 'react';
import { Coupon } from '../../types';
import { couponService } from '../../services/couponService';
import { evaluateCouponRisk, CouponRiskAssessment } from '../../utils/v76Guardrails';
import {
  Plus,
  Trash2,
  Check,
  X,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';

export const AdminCouponsView: React.FC = () => {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [minSpend, setMinSpend] = useState<number>(0);
  const [expiryDays, setExpiryDays] = useState<number>(30);
  const [usageLimit, setUsageLimit] = useState<number>(100);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingRisk, setPendingRisk] = useState<{
    risk: CouponRiskAssessment;
    payload: Omit<Coupon, 'id'>;
    sourceLabel: string;
  } | null>(null);
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);

  const loadCoupons = async () => {
    try {
      const data = await couponService.getCouponsAsync();
      setCoupons(data);
    } catch (err) {
      console.error('Failed to load coupons:', err);
      setCoupons(couponService.getCoupons());
    }
  };

  useEffect(() => {
    void loadCoupons();
  }, []);

  const commitCoupon = async (payload: Omit<Coupon, 'id'>, sourceLabel: string) => {
    await couponService.saveCoupon(payload);
    setMessage(`${sourceLabel} ${payload.code} created successfully!`);
    setCode('');
    setIsAdding(false);
    setPendingRisk(null);
    setRiskAcknowledged(false);
    await loadCoupons();
    setTimeout(() => setMessage(null), 3000);
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;

    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + expiryDays);

    const newCoupon: Omit<Coupon, 'id'> = {
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: Number(discountValue),
      minSpend: Number(minSpend) || 0,
      expiryDate: expiryDate.toISOString(),
      usageLimit: Number(usageLimit) || 100,
      usedCount: 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const risk = evaluateCouponRisk(newCoupon);
    if (risk.requiresConfirmation) {
      setRiskAcknowledged(false);
      setPendingRisk({ risk, payload: newCoupon, sourceLabel: 'Coupon' });
      return;
    }

    await commitCoupon(newCoupon, 'Coupon');
  };

  const handleToggleActive = async (id: string, currentStatus: boolean) => {
    await couponService.toggleCouponStatus(id, !currentStatus);
    await loadCoupons();
  };

  const handleDelete = async (id: string, couponCode: string) => {
    if (confirm(`Are you sure you want to delete coupon ${couponCode}?`)) {
      setCoupons((prev) => prev.filter((c) => c.id !== id));
      await couponService.deleteCoupon(id);
      setMessage(`Coupon ${couponCode} deleted.`);
      await loadCoupons();
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const handleAddPreset = async (
    presetCode: string,
    type: 'percentage' | 'fixed',
    val: number
  ) => {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 60);

    const payload: Omit<Coupon, 'id'> = {
      code: presetCode,
      discountType: type,
      discountValue: val,
      minSpend: 0,
      expiryDate: expiryDate.toISOString(),
      usageLimit: 500,
      usedCount: 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const risk = evaluateCouponRisk(payload);
    if (risk.requiresConfirmation) {
      setRiskAcknowledged(false);
      setPendingRisk({ risk, payload, sourceLabel: 'Preset coupon' });
      return;
    }

    await commitCoupon(payload, 'Preset coupon');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Marketing & Discounts
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Coupons & Promo Codes
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Create and distribute percentage or flat checkout discounts for student cohorts and schools.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer self-start sm:self-auto"
        >
          {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4 text-orange-400" />}
          <span>{isAdding ? 'Cancel' : 'Create Coupon'}</span>
        </button>
      </div>

      {message && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {pendingRisk && (
        <div
          role="alertdialog"
          aria-labelledby="coupon-risk-title"
          className={`p-5 rounded-2xl border space-y-3 ${
            pendingRisk.risk.riskLevel === 'high'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 id="coupon-risk-title" className="text-sm font-extrabold">
                Confirm Risky Coupon: {pendingRisk.payload.code}
              </h2>
              <ul className="list-disc pl-5 text-xs space-y-0.5">
                {pendingRisk.risk.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={riskAcknowledged}
              onChange={(e) => setRiskAcknowledged(e.target.checked)}
              className="rounded border-stone-400"
            />
            <span>I understand this coupon can significantly reduce order revenue on live checkout.</span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!riskAcknowledged}
              onClick={() => void commitCoupon(pendingRisk.payload, pendingRisk.sourceLabel)}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
            >
              Confirm &amp; Activate
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingRisk(null);
                setRiskAcknowledged(false);
              }}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Preset Buttons */}
      <div className="p-4 bg-stone-50 border border-stone-200/90 rounded-2xl flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-stone-600 mr-2 flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5 text-orange-500" />
          Quick Presets:
        </span>
        <button
          type="button"
          onClick={() => handleAddPreset('STUDENT10', 'percentage', 10)}
          className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-100 text-stone-800 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer shadow-2xs"
        >
          + STUDENT10 (10% Off)
        </button>
        <button
          type="button"
          onClick={() => handleAddPreset('MAKER20', 'percentage', 20)}
          className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-100 text-stone-800 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer shadow-2xs"
        >
          + MAKER20 (20% Off)
        </button>
        <button
          type="button"
          onClick={() => handleAddPreset('STEM500', 'fixed', 500)}
          className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-100 text-stone-800 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer shadow-2xs"
        >
          + STEM500 (₹500 Flat Off)
        </button>
      </div>

      {/* New Coupon Form */}
      {isAdding && (
        <form
          onSubmit={handleCreateCoupon}
          className="p-6 bg-white border border-stone-200 rounded-2xl space-y-4 shadow-xs"
        >
          <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-orange-500" /> Create New Promo Code
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Coupon Code *</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. SUMMER25"
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) =>
                  setDiscountType(e.target.value as 'percentage' | 'fixed')
                }
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Value ({discountType === 'percentage' ? '%' : '₹'})
              </label>
              <input
                type="number"
                min={1}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 font-bold text-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Min Order Spend (₹)
              </label>
              <input
                type="number"
                min={0}
                value={minSpend}
                onChange={(e) => setMinSpend(Number(e.target.value))}
                placeholder="0 for none"
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                value={expiryDays}
                onChange={(e) => setExpiryDays(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Usage Limit</label>
              <input
                type="number"
                min={1}
                value={usageLimit}
                onChange={(e) => setUsageLimit(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
            >
              Save Coupon
            </button>
          </div>
        </form>
      )}

      {/* Coupons Table */}
      <div className="overflow-x-auto border border-stone-200/90 bg-white rounded-2xl shadow-2xs">
        <table className="w-full text-left text-xs text-stone-600">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px] font-bold tracking-wider">
            <tr>
              <th className="py-3.5 px-4">Code</th>
              <th className="py-3.5 px-4">Discount</th>
              <th className="py-3.5 px-4">Min Spend</th>
              <th className="py-3.5 px-4">Usage</th>
              <th className="py-3.5 px-4">Expires</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 font-medium">
            {coupons.map((c) => {
              const isExpired = c.expiryDate && new Date(c.expiryDate) < new Date();

              return (
                <tr key={c.id} className="hover:bg-stone-50/80 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-stone-900 text-sm">
                    {c.code}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-stone-900">
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}% OFF`
                      : `₹${c.discountValue} FLAT OFF`}
                  </td>
                  <td className="py-3.5 px-4 text-stone-500">
                    {c.minSpend ? `₹${c.minSpend}` : 'No minimum'}
                  </td>
                  <td className="py-3.5 px-4 text-stone-600">
                    {c.usedCount || 0} / {c.usageLimit || '∞'}
                  </td>
                  <td className="py-3.5 px-4 text-stone-500">
                    {c.expiryDate ? new Date(c.expiryDate).toLocaleDateString() : 'No expiry'}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        isExpired
                          ? 'bg-rose-50 text-rose-700'
                          : c.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {isExpired ? 'Expired' : c.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(c.id, c.isActive)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors cursor-pointer ${
                          c.isActive
                            ? 'border-stone-200 text-stone-600 hover:bg-stone-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {c.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id, c.code)}
                        className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
