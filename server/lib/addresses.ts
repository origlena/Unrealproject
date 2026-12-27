import { isValidUuid } from '../payments/webhookProcessor.js';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export type AddressLabel = 'Home' | 'Work' | 'Hostel' | 'Other';

export const ALLOWED_ADDRESS_LABELS: readonly AddressLabel[] = [
  'Home',
  'Work',
  'Hostel',
  'Other',
] as const;

export const MAX_SAVED_ADDRESSES_PER_USER = 10;

export interface SavedAddressRecord {
  id: string;
  userId: string;
  label: AddressLabel;
  customLabel: string;
  fullName: string;
  phone: string;
  altPhone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  deliveryInstructions: string;
  latitude: number | null;
  longitude: number | null;
  formattedMapAddress: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressInputPayload {
  label?: unknown;
  customLabel?: unknown;
  fullName?: unknown;
  phone?: unknown;
  altPhone?: unknown;
  addressLine1?: unknown;
  addressLine2?: unknown;
  landmark?: unknown;
  city?: unknown;
  state?: unknown;
  pincode?: unknown;
  deliveryInstructions?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  formattedMapAddress?: unknown;
  isDefault?: unknown;
}

export interface NormalizedAddressFields {
  label: AddressLabel;
  custom_label: string;
  full_name: string;
  phone: string;
  alt_phone: string;
  address_line1: string;
  address_line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  delivery_instructions: string;
  latitude: number | null;
  longitude: number | null;
  formatted_map_address: string;
  is_default: boolean;
}

export interface AddressStore {
  listByUser(userId: string): Promise<SavedAddressRecord[]>;
  countByUser(userId: string): Promise<number>;
  getById(userId: string, addressId: string): Promise<SavedAddressRecord | null>;
  create(userId: string, fields: NormalizedAddressFields): Promise<SavedAddressRecord>;
  update(
    userId: string,
    addressId: string,
    fields: Partial<NormalizedAddressFields>
  ): Promise<SavedAddressRecord | null>;
  setDefault(userId: string, addressId: string): Promise<SavedAddressRecord | null>;
  remove(userId: string, addressId: string): Promise<boolean>;
}

const ADDRESS_SELECT_COLUMNS = [
  'id',
  'user_id',
  'label',
  'custom_label',
  'full_name',
  'phone',
  'alt_phone',
  'address_line1',
  'address_line2',
  'landmark',
  'city',
  'state',
  'pincode',
  'delivery_instructions',
  'latitude',
  'longitude',
  'formatted_map_address',
  'is_default',
  'created_at',
  'updated_at',
].join(', ');

export function isValidCoordinatePair(
  lat: unknown,
  lng: unknown
): lat is number {
  const latNum = typeof lat === 'number' ? lat : Number(lat);
  const lngNum = typeof lng === 'number' ? lng : Number(lng);
  return (
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180
  );
}

export function sanitizeCoordinates(
  latRaw: unknown,
  lngRaw: unknown
): { ok: true; latitude: number | null; longitude: number | null } | { ok: false; error: string } {
  const latMissing = latRaw === undefined || latRaw === null || latRaw === '';
  const lngMissing = lngRaw === undefined || lngRaw === null || lngRaw === '';

  if (latMissing && lngMissing) {
    return { ok: true, latitude: null, longitude: null };
  }
  if (latMissing || lngMissing) {
    return { ok: false, error: 'Both latitude and longitude must be provided together.' };
  }

  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Latitude must be a valid number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Longitude must be a valid number between -180 and 180.' };
  }

  return {
    ok: true,
    latitude: Number(lat.toFixed(7)),
    longitude: Number(lng.toFixed(7)),
  };
}

export function normalizeIndianPhone(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeAddressLabel(raw: unknown): AddressLabel {
  const text = String(raw ?? '').trim().toLowerCase();
  if (text === 'work' || text === 'office') return 'Work';
  if (text === 'hostel' || text === 'campus' || text === 'dorm') return 'Hostel';
  if (text === 'other') return 'Other';
  return 'Home';
}

export function mapAddressRowToApi(row: Record<string, any>): SavedAddressRecord {
  const lat = row.latitude === null || row.latitude === undefined ? null : Number(row.latitude);
  const lng = row.longitude === null || row.longitude === undefined ? null : Number(row.longitude);
  const validCoords =
    lat !== null &&
    lng !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  return {
    id: String(row.id || ''),
    userId: String(row.user_id || ''),
    label: normalizeAddressLabel(row.label),
    customLabel: String(row.custom_label || ''),
    fullName: String(row.full_name || ''),
    phone: String(row.phone || ''),
    altPhone: String(row.alt_phone || ''),
    addressLine1: String(row.address_line1 || ''),
    addressLine2: String(row.address_line2 || ''),
    landmark: String(row.landmark || ''),
    city: String(row.city || ''),
    state: String(row.state || ''),
    pincode: String(row.pincode || ''),
    deliveryInstructions: String(row.delivery_instructions || ''),
    latitude: validCoords ? lat : null,
    longitude: validCoords ? lng : null,
    formattedMapAddress: String(row.formatted_map_address || ''),
    isDefault: Boolean(row.is_default),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function validateCreateAddressPayload(
  input: AddressInputPayload
): { ok: true; fields: NormalizedAddressFields } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Address payload is required.' };
  }

  const labelRaw = input.label;
  if (labelRaw !== undefined && labelRaw !== null && String(labelRaw).trim() !== '') {
    const labelStr = String(labelRaw).trim();
    if (!ALLOWED_ADDRESS_LABELS.some((l) => l.toLowerCase() === labelStr.toLowerCase())) {
      return {
        ok: false,
        error: 'Address label must be one of: Home, Work, Hostel, or Other.',
      };
    }
  }
  const label = normalizeAddressLabel(labelRaw);
  const customLabel = label === 'Other' ? cleanText(input.customLabel, 40) : '';

  const fullName = cleanText(input.fullName, 100);
  if (fullName.length < 2) {
    return { ok: false, error: 'Full name is required (at least 2 characters).' };
  }

  const phone = normalizeIndianPhone(input.phone);
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }

  const altPhoneRaw = String(input.altPhone ?? '').trim();
  let altPhone = '';
  if (altPhoneRaw) {
    altPhone = normalizeIndianPhone(altPhoneRaw);
    if (!/^[6-9]\d{9}$/.test(altPhone)) {
      return { ok: false, error: 'Alternate phone must be a valid 10-digit Indian mobile number.' };
    }
  }

  const addressLine1 = cleanText(input.addressLine1, 200);
  if (addressLine1.length < 3) {
    return { ok: false, error: 'Flat / House No. / Building / Hostel Room is required.' };
  }

  const addressLine2 = cleanText(input.addressLine2, 200);
  const landmark = cleanText(input.landmark, 120);

  const city = cleanText(input.city, 100);
  if (city.length < 2) {
    return { ok: false, error: 'City / District is required.' };
  }

  const state = cleanText(input.state, 100);
  if (state.length < 2) {
    return { ok: false, error: 'State is required.' };
  }

  const pincode = String(input.pincode ?? '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(pincode)) {
    return { ok: false, error: 'Please enter a valid 6-digit Indian PIN code.' };
  }

  const deliveryInstructions = cleanText(input.deliveryInstructions, 240);
  const formattedMapAddress = cleanText(input.formattedMapAddress, 320);

  const coords = sanitizeCoordinates(input.latitude, input.longitude);
  if (coords.ok === false) {
    return { ok: false, error: coords.error };
  }

  return {
    ok: true,
    fields: {
      label,
      custom_label: customLabel,
      full_name: fullName,
      phone,
      alt_phone: altPhone,
      address_line1: addressLine1,
      address_line2: addressLine2,
      landmark,
      city,
      state,
      pincode,
      delivery_instructions: deliveryInstructions,
      latitude: coords.latitude,
      longitude: coords.longitude,
      formatted_map_address: formattedMapAddress,
      is_default: Boolean(input.isDefault),
    },
  };
}

export function validatePatchAddressPayload(
  input: AddressInputPayload
): { ok: true; fields: Partial<NormalizedAddressFields> } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Update payload is required.' };
  }

  const fields: Partial<NormalizedAddressFields> = {};

  if (input.label !== undefined) {
    const labelStr = String(input.label ?? '').trim();
    if (!ALLOWED_ADDRESS_LABELS.some((l) => l.toLowerCase() === labelStr.toLowerCase())) {
      return {
        ok: false,
        error: 'Address label must be one of: Home, Work, Hostel, or Other.',
      };
    }
    fields.label = normalizeAddressLabel(labelStr);
    if (fields.label !== 'Other' && input.customLabel === undefined) {
      fields.custom_label = '';
    }
  }

  if (input.customLabel !== undefined) {
    fields.custom_label = cleanText(input.customLabel, 40);
  }

  if (input.fullName !== undefined) {
    const fullName = cleanText(input.fullName, 100);
    if (fullName.length < 2) {
      return { ok: false, error: 'Full name must be at least 2 characters.' };
    }
    fields.full_name = fullName;
  }

  if (input.phone !== undefined) {
    const phone = normalizeIndianPhone(input.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
    }
    fields.phone = phone;
  }

  if (input.altPhone !== undefined) {
    const altPhoneRaw = String(input.altPhone ?? '').trim();
    if (!altPhoneRaw) {
      fields.alt_phone = '';
    } else {
      const altPhone = normalizeIndianPhone(altPhoneRaw);
      if (!/^[6-9]\d{9}$/.test(altPhone)) {
        return { ok: false, error: 'Alternate phone must be a valid 10-digit Indian mobile number.' };
      }
      fields.alt_phone = altPhone;
    }
  }

  if (input.addressLine1 !== undefined) {
    const addressLine1 = cleanText(input.addressLine1, 200);
    if (addressLine1.length < 3) {
      return { ok: false, error: 'Flat / House No. / Building / Hostel Room is required.' };
    }
    fields.address_line1 = addressLine1;
  }

  if (input.addressLine2 !== undefined) {
    fields.address_line2 = cleanText(input.addressLine2, 200);
  }

  if (input.landmark !== undefined) {
    fields.landmark = cleanText(input.landmark, 120);
  }

  if (input.city !== undefined) {
    const city = cleanText(input.city, 100);
    if (city.length < 2) {
      return { ok: false, error: 'City / District is required.' };
    }
    fields.city = city;
  }

  if (input.state !== undefined) {
    const state = cleanText(input.state, 100);
    if (state.length < 2) {
      return { ok: false, error: 'State is required.' };
    }
    fields.state = state;
  }

  if (input.pincode !== undefined) {
    const pincode = String(input.pincode ?? '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pincode)) {
      return { ok: false, error: 'Please enter a valid 6-digit Indian PIN code.' };
    }
    fields.pincode = pincode;
  }

  if (input.deliveryInstructions !== undefined) {
    fields.delivery_instructions = cleanText(input.deliveryInstructions, 240);
  }

  if (input.formattedMapAddress !== undefined) {
    fields.formatted_map_address = cleanText(input.formattedMapAddress, 320);
  }

  if (input.latitude !== undefined || input.longitude !== undefined) {
    const coords = sanitizeCoordinates(input.latitude, input.longitude);
    if (coords.ok === false) {
      return { ok: false, error: coords.error };
    }
    fields.latitude = coords.latitude;
    fields.longitude = coords.longitude;
  }

  if (input.isDefault !== undefined) {
    fields.is_default = Boolean(input.isDefault);
  }

  if (Object.keys(fields).length === 0) {
    return { ok: false, error: 'No valid address fields provided for update.' };
  }

  return { ok: true, fields };
}

export function createSupabaseAddressStore(): AddressStore {
  return {
    async listByUser(userId: string) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .select(ADDRESS_SELECT_COLUMNS)
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return (data || []).map(mapAddressRowToApi);
    },

    async countByUser(userId: string) {
      const supabase = requireSupabaseAdmin();
      const { count, error } = await supabase
        .from('user_addresses')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);

      if (error) throw error;
      return Number(count || 0);
    },

    async getById(userId: string, addressId: string) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .select(ADDRESS_SELECT_COLUMNS)
        .eq('id', addressId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      return data ? mapAddressRowToApi(data) : null;
    },

    async create(userId: string, fields: NormalizedAddressFields) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .insert({
          ...fields,
          user_id: userId,
        })
        .select(ADDRESS_SELECT_COLUMNS)
        .single();

      if (error) throw error;
      return mapAddressRowToApi(data);
    },

    async update(userId: string, addressId: string, fields: Partial<NormalizedAddressFields>) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .update(fields)
        .eq('id', addressId)
        .eq('user_id', userId)
        .select(ADDRESS_SELECT_COLUMNS)
        .maybeSingle();

      if (error) throw error;
      return data ? mapAddressRowToApi(data) : null;
    },

    async setDefault(userId: string, addressId: string) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .update({ is_default: true })
        .eq('id', addressId)
        .eq('user_id', userId)
        .select(ADDRESS_SELECT_COLUMNS)
        .maybeSingle();

      if (error) throw error;
      return data ? mapAddressRowToApi(data) : null;
    },

    async remove(userId: string, addressId: string) {
      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase
        .from('user_addresses')
        .delete()
        .eq('id', addressId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      return Boolean(data);
    },
  };
}

function resolveStore(store?: AddressStore): AddressStore {
  return store || createSupabaseAddressStore();
}

export async function listUserAddresses(userId: string, store?: AddressStore) {
  return resolveStore(store).listByUser(userId);
}

export async function createUserAddress(
  userId: string,
  payload: AddressInputPayload,
  store?: AddressStore
) {
  const validated = validateCreateAddressPayload(payload);
  if (validated.ok === false) {
    throw Object.assign(new Error(validated.error), { status: 400 });
  }

  const repo = resolveStore(store);
  const existingCount = await repo.countByUser(userId);
  if (existingCount >= MAX_SAVED_ADDRESSES_PER_USER) {
    throw Object.assign(
      new Error(`You can save up to ${MAX_SAVED_ADDRESSES_PER_USER} addresses. Please delete one to add a new address.`),
      { status: 400 }
    );
  }

  // First address for a user is automatically marked default.
  const fields: NormalizedAddressFields = {
    ...validated.fields,
    is_default: existingCount === 0 ? true : validated.fields.is_default,
  };

  return repo.create(userId, fields);
}

export async function updateUserAddress(
  userId: string,
  addressId: string,
  payload: AddressInputPayload,
  store?: AddressStore
) {
  if (!isValidUuid(addressId)) {
    throw Object.assign(new Error('Invalid address ID.'), { status: 400 });
  }

  const validated = validatePatchAddressPayload(payload);
  if (validated.ok === false) {
    throw Object.assign(new Error(validated.error), { status: 400 });
  }

  const repo = resolveStore(store);
  const updated = await repo.update(userId, addressId, validated.fields);
  if (!updated) {
    throw Object.assign(new Error('Address not found.'), { status: 404 });
  }
  return updated;
}

export async function setDefaultUserAddress(
  userId: string,
  addressId: string,
  store?: AddressStore
) {
  if (!isValidUuid(addressId)) {
    throw Object.assign(new Error('Invalid address ID.'), { status: 400 });
  }

  const repo = resolveStore(store);
  const updated = await repo.setDefault(userId, addressId);
  if (!updated) {
    throw Object.assign(new Error('Address not found.'), { status: 404 });
  }
  return updated;
}

export async function deleteUserAddress(
  userId: string,
  addressId: string,
  store?: AddressStore
) {
  if (!isValidUuid(addressId)) {
    throw Object.assign(new Error('Invalid address ID.'), { status: 400 });
  }

  const repo = resolveStore(store);
  const deleted = await repo.remove(userId, addressId);
  if (!deleted) {
    throw Object.assign(new Error('Address not found.'), { status: 404 });
  }
  return { deleted: true, id: addressId };
}
