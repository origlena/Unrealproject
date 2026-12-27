import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  addressService,
  formatAddressDisplayLabel,
  formatAddressOneLine,
  hasValidGpsCoords,
} from '../../services/addressService';
import { SavedAddress } from '../../types';
import { AddressFormModal } from '../address/AddressFormModal';

interface SavedAddressesTabProps {
  defaultUserName?: string;
  defaultUserPhone?: string;
  onAddressesChanged?: (addresses: SavedAddress[]) => void;
}

export const SavedAddressesTab: React.FC<SavedAddressesTabProps> = ({
  defaultUserName = '',
  defaultUserPhone = '',
  onAddressesChanged,
}) => {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await addressService.getAddresses();
      setAddresses(list);
      onAddressesChanged?.(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your saved addresses.');
    } finally {
      setLoading(false);
    }
  }, [onAddressesChanged]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const handleSetDefault = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await addressService.setDefaultAddress(id);
      await loadAddresses();
    } catch (err: any) {
      setError(err?.message || 'Unable to update default address.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await addressService.deleteAddress(id);
      setConfirmDeleteId(null);
      await loadAddresses();
    } catch (err: any) {
      setError(err?.message || 'Unable to delete address.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-[#111814]">Saved Addresses</h2>
          <p className="text-xs text-[#5A655E]">
            Manage delivery addresses and GPS pins for faster checkout (up to 10 addresses).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingAddress(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B5D2A] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#07421D] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Add New Address
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#E2E8E4] bg-white p-5 space-y-3"
            >
              <div className="flex gap-2">
                <div className="h-5 w-16 animate-pulse rounded bg-[#EDF1EE]" />
                <div className="h-5 w-20 animate-pulse rounded bg-[#E8F5EC]" />
              </div>
              <div className="h-4 w-1/2 animate-pulse rounded bg-[#EDF1EE]" />
              <div className="h-3 w-full animate-pulse rounded bg-[#F5F7F6]" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-[#F5F7F6]" />
            </div>
          ))}
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD5CF] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F5EC] text-[#0B5D2A]">
            <MapPin className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-[#111814]">No saved addresses yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-[#5A655E]">
            Add your home, school, or hostel address with GPS pinning for one-tap checkout on every STEM kit order.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingAddress(null);
              setModalOpen(true);
            }}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#0B5D2A] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#07421D] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Add Your First Address
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {addresses.map((addr) => {
            const isBusy = busyId === addr.id;
            const isConfirmingDelete = confirmDeleteId === addr.id;
            return (
              <div
                key={addr.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition-colors ${
                  addr.isDefault ? 'border-[#0B5D2A]/45 ring-1 ring-[#0B5D2A]/10' : 'border-[#E2E8E4]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#EDF1EE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#111814]">
                      {formatAddressDisplayLabel(addr)}
                    </span>
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#E8F5EC] px-2 py-0.5 text-[10px] font-bold text-[#0B5D2A]">
                        <CheckCircle2 className="h-3 w-3" />
                        Default
                      </span>
                    )}
                    {hasValidGpsCoords(addr) && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#E8F5EC] px-2 py-0.5 text-[10px] font-semibold text-[#0B5D2A]">
                        <MapPin className="h-3 w-3" />
                        GPS Verified
                      </span>
                    )}
                  </div>

                  <div className="mt-3 text-sm font-bold text-[#111814]">
                    {addr.fullName}
                    <span className="ml-2 text-xs font-medium text-[#5A655E]">
                      +91 {addr.phone}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5A655E]">
                    {formatAddressOneLine(addr)}
                  </p>
                  {addr.deliveryInstructions && (
                    <p className="mt-2 rounded-lg bg-[#F5F7F6] px-2.5 py-1.5 text-[11px] text-[#5A655E]">
                      Note: {addr.deliveryInstructions}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EDF1EE] pt-3">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSetDefault(addr.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8E4] bg-[#F5F7F6] px-2.5 py-1.5 text-[11px] font-semibold text-[#111814] transition-colors hover:bg-[#E8F5EC] hover:text-[#0B5D2A] disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Star className="h-3 w-3" />
                      )}
                      Set as Default
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingAddress(addr);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8E4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B5D2A] transition-colors hover:bg-[#E8F5EC] disabled:opacity-60"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>

                  {isConfirmingDelete ? (
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(addr.id)}
                        className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                      >
                        {isBusy ? 'Removing...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-[#E2E8E4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5A655E] hover:bg-[#F5F7F6]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(addr.id)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#5A655E] transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AddressFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingAddress(null);
        }}
        onSaved={() => {
          void loadAddresses();
        }}
        editingAddress={editingAddress}
        defaultUserName={defaultUserName}
        defaultUserPhone={defaultUserPhone}
        forceDefault={!editingAddress && addresses.length === 0}
      />
    </div>
  );
};

export default SavedAddressesTab;
