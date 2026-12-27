import { apiRequest } from '../lib/api';
import {
  AddressPayload,
  GeoLocationResult,
  GeoSearchSuggestion,
  SavedAddress,
} from '../types';

export {
  hasValidGpsCoords,
  buildSafeGoogleMapsUrl,
  formatAddressDisplayLabel,
  formatAddressOneLine,
} from '../utils/addressFormat';

export interface BrowserGpsResult {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function requestBrowserGpsLocation(): Promise<BrowserGpsResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS location is not supported on this browser. Please select on map or enter manually.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy || 0,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location permission was denied. Allow location access in your browser or use Select on Map.'
            )
          );
          return;
        }
        if (err.code === err.TIMEOUT) {
          reject(
            new Error('GPS lookup timed out. Please try again or pick your exact spot on the map.')
          );
          return;
        }
        reject(
          new Error('Unable to detect your current location right now. Please select on map.')
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  });
}

export const addressService = {
  async getAddresses(): Promise<SavedAddress[]> {
    const res = await apiRequest<{ addresses: SavedAddress[] }>('/api/addresses', {
      authRequired: true,
    });
    return Array.isArray(res?.addresses) ? res.addresses : [];
  },

  async createAddress(payload: AddressPayload): Promise<SavedAddress> {
    const res = await apiRequest<{ address: SavedAddress }>('/api/addresses', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify(payload),
    });
    return res.address;
  },

  async updateAddress(id: string, payload: Partial<AddressPayload>): Promise<SavedAddress> {
    const res = await apiRequest<{ address: SavedAddress }>(
      `/api/addresses/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        authRequired: true,
        body: JSON.stringify(payload),
      }
    );
    return res.address;
  },

  async setDefaultAddress(id: string): Promise<SavedAddress> {
    const res = await apiRequest<{ address: SavedAddress }>(
      `/api/addresses/${encodeURIComponent(id)}/default`,
      {
        method: 'POST',
        authRequired: true,
      }
    );
    return res.address;
  },

  async deleteAddress(id: string): Promise<{ deleted: boolean; id: string }> {
    return apiRequest<{ deleted: boolean; id: string }>(
      `/api/addresses/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        authRequired: true,
      }
    );
  },

  async reverseGeocode(lat: number, lng: number): Promise<GeoLocationResult> {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    const res = await apiRequest<{ data: GeoLocationResult }>(
      `/api/geo/reverse?${params.toString()}`
    );
    return res.data;
  },

  async searchPlaces(query: string): Promise<GeoSearchSuggestion[]> {
    const params = new URLSearchParams({ q: query.trim() });
    const res = await apiRequest<{ results: GeoSearchSuggestion[] }>(
      `/api/geo/search?${params.toString()}`
    );
    return Array.isArray(res?.results) ? res.results : [];
  },

  async detectCurrentLocationWithAddress(): Promise<{
    gps: BrowserGpsResult;
    geo: GeoLocationResult | null;
  }> {
    const gps = await requestBrowserGpsLocation();
    try {
      const geo = await addressService.reverseGeocode(gps.latitude, gps.longitude);
      return { gps, geo };
    } catch {
      return { gps, geo: null };
    }
  },
};
