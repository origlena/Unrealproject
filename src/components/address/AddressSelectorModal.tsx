import React, { useEffect } from 'react';
import { Check, Edit3, MapPin, Plus, X } from 'lucide-react';
import {
  formatAddressDisplayLabel,
  formatAddressOneLine,
  hasValidGpsCoords,
} from '../../services/addressService';
import { SavedAddress } from '../../types';

export interface AddressSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  addresses: SavedAddress[];
  selectedId?: string | null;
  onSelect: (address: SavedAddress) => void;
  onAddNew: () => void;
  onEdit: (address: SavedAddress) => void;
}

export const AddressSelectorModal: React.FC<AddressSelectorModalProps> = ({
  isOpen,
  onClose,
  addresses,
  selectedId,
  onSelect,
  onAddNew,
  onEdit,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0F172A]/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select delivery address"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Select Delivery Address</h2>
            <p className="text-xs text-[#334155]">
              Choose where we should ship your CraftoLearn kit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close address selector"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F7F8FA] text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {addresses.map((addr) => {
            const isSelected = addr.id === selectedId;
            return (
              <div
                key={addr.id}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => {
                  onSelect(addr);
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(addr);
                    onClose();
                  }
                }}
                className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'border-[#2563EB] bg-[#DBEAFE]/60 ring-1 ring-[#2563EB]/20'
                    : 'border-[#E5E7EB] bg-white hover:border-[#2563EB]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[#B6C0B9] bg-white'
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#0F172A]">{addr.fullName}</span>
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#334155]">
                          {formatAddressDisplayLabel(addr)}
                        </span>
                        {addr.isDefault && (
                          <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 text-[10px] font-bold text-[#2563EB]">
                            Default
                          </span>
                        )}
                        {hasValidGpsCoords(addr) && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#DBEAFE] px-1.5 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                            <MapPin className="h-2.5 w-2.5" />
                            GPS Pin
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                        {formatAddressOneLine(addr)}
                      </p>
                      <p className="mt-1 text-xs font-medium text-[#0F172A]">
                        Phone: +91 {addr.phone}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(addr);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-bold text-[#2563EB] transition-colors hover:bg-[#DBEAFE]"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t border-[#E5E7EB] bg-[#F7F8FA] px-5 py-3.5">
          <button
            type="button"
            onClick={onAddNew}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/50 bg-white px-4 py-2.5 text-xs font-bold text-[#2563EB] transition-all hover:bg-[#DBEAFE] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Add New Address
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddressSelectorModal;
