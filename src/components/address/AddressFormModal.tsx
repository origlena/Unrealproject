import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Crosshair,
  Home,
  Loader2,
  Map as MapIcon,
  MapPin,
  X,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { addressService, hasValidGpsCoords } from '../../services/addressService';
import {
  AddressLabel,
  AddressPayload,
  GeoLocationResult,
  SavedAddress,
} from '../../types';
import { checkShippingServiceability, isValidIndianPincode } from '../../utils/shipping';

const LazyMapAddressPickerModal = lazy(() => import('./MapAddressPickerModal'));

export interface AddressFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (address: SavedAddress) => void;
  editingAddress?: SavedAddress | null;
  defaultUserName?: string;
  defaultUserPhone?: string;
  forceDefault?: boolean;
  initialAction?: 'gps' | 'map' | null;
}

const LABEL_OPTIONS: Array<{ value: AddressLabel; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'Home', label: 'Home', icon: Home },
  { value: 'Work', label: 'Work', icon: Briefcase },
  { value: 'Hostel', label: 'Hostel', icon: Building2 },
  { value: 'Other', label: 'Other', icon: MapPin },
];

export const AddressFormModal: React.FC<AddressFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  editingAddress,
  defaultUserName = '',
  defaultUserPhone = '',
  forceDefault = false,
  initialAction = null,
}) => {
  const [label, setLabel] = useState<AddressLabel>('Home');
  const [customLabel, setCustomLabel] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [pincode, setPincode] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState(BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal' : '');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [formattedMapAddress, setFormattedMapAddress] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [pinWarning, setPinWarning] = useState('');
  const [pinSuccess, setPinSuccess] = useState('');
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [geoMessage, setGeoMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Populate fields when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setGeoMessage(null);
    setPinWarning('');
    setPinSuccess('');
    setShowMapPicker(false);

    if (editingAddress) {
      setLabel(editingAddress.label || 'Home');
      setCustomLabel(editingAddress.customLabel || '');
      setFullName(editingAddress.fullName || '');
      setPhone(editingAddress.phone || '');
      setAltPhone(editingAddress.altPhone || '');
      setPincode(editingAddress.pincode || '');
      setAddressLine1(editingAddress.addressLine1 || '');
      setAddressLine2(editingAddress.addressLine2 || '');
      setLandmark(editingAddress.landmark || '');
      setCity(editingAddress.city || '');
      setState(editingAddress.state || '');
      setDeliveryInstructions(editingAddress.deliveryInstructions || '');
      setLatitude(editingAddress.latitude ?? null);
      setLongitude(editingAddress.longitude ?? null);
      setFormattedMapAddress(editingAddress.formattedMapAddress || '');
      setIsDefault(Boolean(editingAddress.isDefault));
    } else {
      setLabel('Home');
      setCustomLabel('');
      setFullName(defaultUserName || '');
      setPhone((defaultUserPhone || '').replace(/\D/g, '').slice(-10));
      setAltPhone('');
      setPincode('');
      setAddressLine1('');
      setAddressLine2('');
      setLandmark('');
      setCity('');
      setState(BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal' : '');
      setDeliveryInstructions('');
      setLatitude(null);
      setLongitude(null);
      setFormattedMapAddress('');
      setIsDefault(forceDefault);
    }

    if (!editingAddress && initialAction === 'map') {
      setShowMapPicker(true);
    } else if (!editingAddress && initialAction === 'gps') {
      void handleUseGps();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingAddress?.id, forceDefault, initialAction]);

  // Escape key closes form (unless map picker is open on top)
  useEffect(() => {
    if (!isOpen || showMapPicker) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showMapPicker, onClose]);

  const applyPincodeLookup = async (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    setPinWarning('');
    setPinSuccess('');
    if (clean.length !== 6 || !isValidIndianPincode(clean)) return;

    const serviceability = checkShippingServiceability(clean, BRAND.shippingScope);
    if (!serviceability.serviceable) {
      setPinWarning(serviceability.reason || 'Delivery may not be available for this PIN code.');
    }

    setIsLookingUpPin(true);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${encodeURIComponent(clean)}`);
      const data = await res.json();
      const first = Array.isArray(data) ? data[0] : null;
      const office =
        first?.Status === 'Success' && Array.isArray(first.PostOffice) ? first.PostOffice[0] : null;
      if (office) {
        if (office.District) setCity(String(office.District));
        if (office.State) setState(String(office.State));
        if (serviceability.serviceable) {
          setPinSuccess(`Serviceable: ${office.District || ''}${office.State ? `, ${office.State}` : ''}`);
        }
      }
    } catch {
      // Allow manual city/state entry seamlessly if India Post lookup is unreachable
    } finally {
      setIsLookingUpPin(false);
    }
  };

  const applyGeoResult = (geo: GeoLocationResult) => {
    setLatitude(geo.latitude);
    setLongitude(geo.longitude);
    if (geo.formattedMapAddress) setFormattedMapAddress(geo.formattedMapAddress);
    if (geo.addressLine2) setAddressLine2(geo.addressLine2);
    if (geo.city) setCity(geo.city);
    if (geo.state) setState(geo.state);
    if (geo.pincode) {
      setPincode(geo.pincode);
      const serviceability = checkShippingServiceability(geo.pincode, BRAND.shippingScope);
      if (!serviceability.serviceable) {
        setPinWarning(serviceability.reason || 'Delivery may not be available for this PIN code.');
        setPinSuccess('');
      } else {
        setPinWarning('');
        setPinSuccess(`Serviceable PIN ${geo.pincode}`);
      }
    }
  };

  const handleUseGps = async () => {
    setIsLocatingGps(true);
    setGeoMessage(null);
    setFormError('');
    try {
      const { gps, geo } = await addressService.detectCurrentLocationWithAddress();
      if (geo) {
        applyGeoResult(geo);
        setGeoMessage({
          tone: 'info',
          text: 'Current location detected and address details filled. Please enter your flat/house number.',
        });
      } else {
        setLatitude(Number(gps.latitude.toFixed(7)));
        setLongitude(Number(gps.longitude.toFixed(7)));
        setFormattedMapAddress(`GPS pin at ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}`);
        setGeoMessage({
          tone: 'info',
          text: 'GPS coordinates attached! Please fill in the street & PIN code below.',
        });
      }
    } catch (err: any) {
      setGeoMessage({
        tone: 'error',
        text: err?.message || 'Unable to detect your current location right now.',
      });
    } finally {
      setIsLocatingGps(false);
    }
  };

  const handleMapConfirm = (geo: GeoLocationResult) => {
    applyGeoResult(geo);
    setShowMapPicker(false);
    setGeoMessage({
      tone: 'info',
      text: 'Map pin confirmed! Please double-check your flat/house number and landmark.',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const cleanName = fullName.trim();
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const cleanAltPhone = altPhone.replace(/\D/g, '');
    const cleanPin = pincode.replace(/\D/g, '');
    const cleanLine1 = addressLine1.trim();
    const cleanCity = city.trim();
    const cleanState = state.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter the recipient full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (cleanAltPhone && !/^[6-9]\d{9}$/.test(cleanAltPhone.slice(-10))) {
      setFormError('Alternate phone must be a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (cleanLine1.length < 3) {
      setFormError('Please enter your Flat / House No. / Building / Hostel Room.');
      return;
    }
    if (cleanCity.length < 2 || cleanState.length < 2) {
      setFormError('Please enter both City and State.');
      return;
    }

    const payload: AddressPayload = {
      label,
      customLabel: label === 'Other' ? customLabel.trim() : '',
      fullName: cleanName,
      phone: cleanPhone,
      altPhone: cleanAltPhone ? cleanAltPhone.slice(-10) : '',
      pincode: cleanPin,
      addressLine1: cleanLine1,
      addressLine2: addressLine2.trim(),
      landmark: landmark.trim(),
      city: cleanCity,
      state: cleanState,
      deliveryInstructions: deliveryInstructions.trim(),
      latitude,
      longitude,
      formattedMapAddress: formattedMapAddress.trim(),
      isDefault: forceDefault ? true : isDefault,
    };

    setSubmitting(true);
    try {
      const saved = editingAddress
        ? await addressService.updateAddress(editingAddress.id, payload)
        : await addressService.createAddress(payload);
      onSaved(saved);
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save this address. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const gpsAttached = hasValidGpsCoords({ latitude, longitude });

  return (
    <>
      <div
        className="fixed inset-0 z-[90] flex items-end justify-center bg-[#0F172A]/50 backdrop-blur-[2px] sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={editingAddress ? 'Edit delivery address' : 'Add new delivery address'}
      >
        <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingAddress ? 'Edit Address' : 'Add New Delivery Address'}
              </h2>
              <p className="text-xs text-[#334155]">
                Fast courier dispatch across {BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal' : 'India'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close address form"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F7F8FA] text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Quick location pills */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={isLocatingGps}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2563EB]/25 bg-[#DBEAFE] px-3.5 py-2.5 text-xs font-bold text-[#2563EB] transition-all hover:bg-[#D7EDDF] active:scale-[0.98] disabled:opacity-70"
                >
                  {isLocatingGps ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Crosshair className="h-4 w-4" />
                  )}
                  Use Current Location (GPS)
                </button>
                <button
                  type="button"
                  onClick={() => setShowMapPicker(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#0F172A] transition-all hover:border-[#2563EB]/40 hover:bg-[#F7F8FA] active:scale-[0.98]"
                >
                  <MapIcon className="h-4 w-4 text-[#2563EB]" />
                  Select on Map
                </button>
              </div>

              {/* GPS Pin Status Bar */}
              {gpsAttached && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2563EB]/20 bg-[#DBEAFE] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#2563EB]">GPS Pin Attached</div>
                      {formattedMapAddress && (
                        <div className="truncate text-[11px] text-[#335C41]">
                          {formattedMapAddress}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMapPicker(true)}
                    className="shrink-0 text-xs font-bold text-[#2563EB] underline-offset-2 hover:underline"
                  >
                    Edit on Map
                  </button>
                </div>
              )}

              {geoMessage && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                    geoMessage.tone === 'error'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-[#2563EB]/20 bg-[#F7F8FA] text-[#0F172A]'
                  }`}
                >
                  <AlertCircle
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      geoMessage.tone === 'error' ? 'text-amber-600' : 'text-[#2563EB]'
                    }`}
                  />
                  <span>{geoMessage.text}</span>
                </div>
              )}

              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Contact Fields */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sen"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Alternate Phone <span className="font-normal text-[#334155]">(Optional)</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={altPhone}
                    onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Backup contact"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              </div>

              {/* PIN + City + State */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    PIN Code <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={pincode}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setPincode(clean);
                        if (clean.length === 6) {
                          void applyPincodeLookup(clean);
                        } else {
                          setPinWarning('');
                          setPinSuccess('');
                        }
                      }}
                      placeholder="700001"
                      className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                    {isLookingUpPin && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#2563EB]" />
                    )}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    City / District <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Kolkata"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    State <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="West Bengal"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              </div>

              {pinWarning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{pinWarning}</span>
                </div>
              )}
              {pinSuccess && !pinWarning && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{pinSuccess}</span>
                </div>
              )}

              {/* Address lines */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Flat / House No. / Building / Hostel Room <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="e.g. Flat 3B, Greenview Apartments"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Area / Street / Sector / Locality
                  </label>
                  <input
                    type="text"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder="e.g. Salt Lake Sector V"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Landmark <span className="font-normal text-[#334155]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Near Metro Gate 2"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Delivery Instructions <span className="font-normal text-[#334155]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="e.g. Call on arrival / Leave with hostel warden"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              </div>

              {/* Address type pills */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-[#0F172A]">
                  Save Address As
                </label>
                <div className="flex flex-wrap gap-2">
                  {LABEL_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = label === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setLabel(opt.value)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                          active
                            ? 'border-[#2563EB] bg-[#DBEAFE] text-[#2563EB]'
                            : 'border-[#E5E7EB] bg-white text-[#334155] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {label === 'Other' && (
                  <input
                    type="text"
                    maxLength={40}
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="e.g. School Lab, Uncle's House"
                    className="mt-2.5 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#86928A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                )}
              </div>

              {/* Default checkbox */}
              {!forceDefault && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="h-4 w-4 rounded border-[#C6CFC8] accent-[#2563EB]"
                  />
                  <span>Make this my default delivery address</span>
                </label>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-bold text-[#334155] transition-colors hover:bg-[#F7F8FA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-w-[148px] items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-70"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingAddress ? 'Save Changes' : 'Save Address'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {showMapPicker && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[105] flex items-center justify-center bg-[#0F172A]/55 backdrop-blur-[2px]">
              <div className="flex items-center gap-2.5 rounded-xl bg-white px-5 py-3.5 text-sm font-semibold text-[#0F172A] shadow-xl">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                Loading interactive map...
              </div>
            </div>
          }
        >
          <LazyMapAddressPickerModal
            isOpen={showMapPicker}
            onClose={() => setShowMapPicker(false)}
            initialCoords={
              hasValidGpsCoords({ latitude, longitude })
                ? { lat: latitude!, lng: longitude! }
                : null
            }
            onConfirm={handleMapConfirm}
          />
        </Suspense>
      )}
    </>
  );
};

export default AddressFormModal;
