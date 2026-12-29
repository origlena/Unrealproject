import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import {
  addressService,
  requestBrowserGpsLocation,
} from '../../services/addressService';
import { GeoLocationResult, GeoSearchSuggestion } from '../../types';

export interface MapAddressPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCoords?: { lat: number; lng: number } | null;
  onConfirm: (result: GeoLocationResult) => void;
}

// Default map center: Kolkata, West Bengal (primary service hub)
const DEFAULT_CENTER: [number, number] = [22.5726, 88.3639];

export const MapAddressPickerModal: React.FC<MapAddressPickerModalProps> = ({
  isOpen,
  onClose,
  initialCoords,
  onConfirm,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const reverseTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const activeReverseIdRef = useRef(0);
  const skipNextMoveEndRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [centerCoords, setCenterCoords] = useState<{ lat: number; lng: number }>({
    lat: initialCoords?.lat ?? DEFAULT_CENTER[0],
    lng: initialCoords?.lng ?? DEFAULT_CENTER[1],
  });
  const [resolvedGeo, setResolvedGeo] = useState<GeoLocationResult | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [geoError, setGeoError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeoSearchSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const runReverseGeocode = useCallback(async (lat: number, lng: number) => {
    const requestId = ++activeReverseIdRef.current;
    setIsResolving(true);
    setGeoError('');
    try {
      const result = await addressService.reverseGeocode(lat, lng);
      if (requestId !== activeReverseIdRef.current) return;
      setResolvedGeo({
        ...result,
        latitude: Number(lat.toFixed(7)),
        longitude: Number(lng.toFixed(7)),
      });
    } catch (err: any) {
      if (requestId !== activeReverseIdRef.current) return;
      setResolvedGeo(null);
      setGeoError(
        err?.message || 'Could not fetch street name here. You can still confirm this GPS pin.'
      );
    } finally {
      if (requestId === activeReverseIdRef.current) {
        setIsResolving(false);
      }
    }
  }, []);

  const scheduleReverseGeocode = useCallback(
    (lat: number, lng: number, delayMs = 450) => {
      if (reverseTimerRef.current) {
        window.clearTimeout(reverseTimerRef.current);
      }
      reverseTimerRef.current = window.setTimeout(() => {
        runReverseGeocode(lat, lng);
      }, delayMs);
    },
    [runReverseGeocode]
  );

  const placeAccuracyRing = useCallback((lat: number, lng: number, accuracyMeters: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    const radius = Math.min(Math.max(accuracyMeters || 45, 20), 600);
    accuracyCircleRef.current = L.circle([lat, lng], {
      radius,
      color: '#2563EB',
      weight: 1.5,
      opacity: 0.55,
      fillColor: '#2563EB',
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(map);
  }, []);

  // Initialize Leaflet map when modal opens
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const startLat = initialCoords?.lat ?? DEFAULT_CENTER[0];
    const startLng = initialCoords?.lng ?? DEFAULT_CENTER[1];
    const startZoom = initialCoords ? 16 : 13;

    setCenterCoords({ lat: startLat, lng: startLng });
    setGpsError('');
    setGeoError('');
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: startZoom,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    map.on('movestart', () => {
      setIsDragging(true);
      setShowSuggestions(false);
    });

    map.on('moveend', () => {
      setIsDragging(false);
      const c = map.getCenter();
      setCenterCoords({ lat: c.lat, lng: c.lng });
      if (skipNextMoveEndRef.current) {
        skipNextMoveEndRef.current = false;
        return;
      }
      scheduleReverseGeocode(c.lat, c.lng, 450);
    });

    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    // Initial reverse lookup for starting pin
    runReverseGeocode(startLat, startLng);

    return () => {
      window.clearTimeout(resizeTimer);
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current);
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      accuracyCircleRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCoords?.lat, initialCoords?.lng]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Debounced search query
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await addressService.searchPlaces(trimmed);
        setSuggestions(results);
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [isOpen, searchQuery]);

  const handleSelectSuggestion = (item: GeoSearchSuggestion) => {
    setShowSuggestions(false);
    setSearchQuery(item.localityTitle || item.displayName);
    setGpsError('');
    setCenterCoords({ lat: item.lat, lng: item.lng });

    if (mapRef.current) {
      skipNextMoveEndRef.current = true;
      mapRef.current.flyTo([item.lat, item.lng], 16, { duration: 0.7 });
    }
    runReverseGeocode(item.lat, item.lng);
  };

  const handleUseCurrentLocation = async () => {
    setIsLocatingGps(true);
    setGpsError('');
    try {
      const gps = await requestBrowserGpsLocation();
      setCenterCoords({ lat: gps.latitude, lng: gps.longitude });
      if (mapRef.current) {
        skipNextMoveEndRef.current = true;
        mapRef.current.flyTo([gps.latitude, gps.longitude], 17, { duration: 0.8 });
        placeAccuracyRing(gps.latitude, gps.longitude, gps.accuracy);
      }
      await runReverseGeocode(gps.latitude, gps.longitude);
    } catch (err: any) {
      setGpsError(err?.message || 'Unable to detect your current location.');
    } finally {
      setIsLocatingGps(false);
    }
  };

  const handleConfirm = () => {
    const result: GeoLocationResult = resolvedGeo
      ? {
          ...resolvedGeo,
          latitude: Number(centerCoords.lat.toFixed(7)),
          longitude: Number(centerCoords.lng.toFixed(7)),
        }
      : {
          latitude: Number(centerCoords.lat.toFixed(7)),
          longitude: Number(centerCoords.lng.toFixed(7)),
          localityTitle: 'Pinned Location',
          addressLine2: '',
          city: '',
          state: '',
          pincode: '',
          formattedMapAddress: `Pinned at ${centerCoords.lat.toFixed(5)}, ${centerCoords.lng.toFixed(5)}`,
        };
    onConfirm(result);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#0F172A]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select delivery location on map"
    >
      <div className="relative flex h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:h-[680px] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Select Delivery Location</h2>
            <p className="text-xs text-[#334155]">
              Move the map to place the pin at your doorstep or gate
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F7F8FA] text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Map stage */}
        <div className="relative min-h-0 flex-1 bg-[#F1F5F9]">
          <div ref={mapContainerRef} className="h-full w-full" />

          {/* Top search overlay */}
          <div className="absolute left-3 right-3 top-3 z-[500]">
            <div className="relative">
              <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 shadow-md">
                {isSearching ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#2563EB]" />
                ) : (
                  <Search className="h-4 w-4 shrink-0 text-[#334155]" />
                )}
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                  placeholder="Search area, street, landmark or PIN in India..."
                  className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#78847C] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSuggestions([]);
                      setShowSuggestions(false);
                    }}
                    className="rounded-full p-1 text-[#334155] hover:bg-[#F7F8FA]"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {showSuggestions && suggestions.length > 0 && (
                <ul className="mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white py-1 shadow-xl">
                  {suggestions.map((item, idx) => (
                    <li key={`${item.lat}-${item.lng}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectSuggestion(item)}
                        className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#DBEAFE]/70"
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[#0F172A]">
                            {item.localityTitle}
                            {item.pincode ? (
                              <span className="ml-2 rounded bg-[#DBEAFE] px-1.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                                {item.pincode}
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-xs text-[#334155]">{item.displayName}</div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Fixed animated center pin */}
          <div className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center">
            <div className="relative -translate-y-1/2 flex flex-col items-center">
              <div
                className={`mb-1 rounded-full bg-[#0F172A] px-2.5 py-0.5 text-[10px] font-semibold text-white shadow transition-opacity duration-150 ${
                  isDragging ? 'opacity-100' : 'opacity-0'
                }`}
              >
                Release to pin
              </div>
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-[#2563EB] text-white shadow-lg transition-transform duration-150 ${
                  isDragging ? '-translate-y-3 scale-105' : 'translate-y-0 scale-100'
                }`}
              >
                <MapPin className="h-5 w-5 fill-white/20" />
              </div>
              <div
                className={`mt-1 h-2 w-2 rounded-full bg-[#2563EB]/45 transition-transform duration-150 ${
                  isDragging ? 'scale-150 opacity-50' : 'scale-100 opacity-90'
                }`}
              />
            </div>
          </div>

          {/* Floating GPS button */}
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isLocatingGps}
            className="absolute bottom-4 right-3 z-[500] inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] shadow-lg transition-all hover:bg-[#DBEAFE] active:scale-[0.97] disabled:opacity-70"
          >
            {isLocatingGps ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4" />
            )}
            Use My Current Location
          </button>
        </div>

        {/* Bottom preview sheet */}
        <div className="border-t border-[#E5E7EB] bg-white px-4 py-4 sm:px-5">
          {gpsError && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {gpsError}
            </div>
          )}

          {isResolving ? (
            <div className="mb-3.5 space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3">
              <div className="h-4 w-2/5 skeleton-shimmer rounded bg-[#DCE5DF]" />
              <div className="h-3 w-4/5 skeleton-shimmer rounded bg-[#E4ECE6]" />
              <div className="h-3 w-1/3 skeleton-shimmer rounded bg-[#E4ECE6]" />
            </div>
          ) : resolvedGeo ? (
            <div className="mb-3.5 flex items-start gap-3 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-[#2563EB]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-bold text-[#0F172A]">
                    {resolvedGeo.localityTitle || 'Pinned Location'}
                  </span>
                  {resolvedGeo.pincode && (
                    <span className="rounded bg-[#DBEAFE] px-2 py-0.5 text-[11px] font-bold text-[#2563EB]">
                      PIN {resolvedGeo.pincode}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#334155]">
                  {resolvedGeo.formattedMapAddress}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[#78847C]">
                  {centerCoords.lat.toFixed(5)}, {centerCoords.lng.toFixed(5)}
                </p>
              </div>
            </div>
          ) : (
            <div className="mb-3.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3">
              <div className="text-sm font-semibold text-[#0F172A]">Pinned Location</div>
              <p className="mt-0.5 text-xs text-[#334155]">
                {geoError || 'Ready to attach these exact GPS coordinates to your delivery address.'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#78847C]">
                {centerCoords.lat.toFixed(5)}, {centerCoords.lng.toFixed(5)}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#1D4ED8] active:scale-[0.98]"
          >
            <MapPin className="h-4 w-4" />
            Confirm Location &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
};

export default MapAddressPickerModal;
