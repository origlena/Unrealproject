import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

export const NetworkStatusPill: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [reconnecting, setReconnecting] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: number | null = null;

    const handleOffline = () => {
      if (timer) window.clearTimeout(timer);
      setReconnecting(false);
      setIsOffline(true);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setReconnecting(true);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setReconnecting(false);
      }, 2600);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!isOffline && !reconnecting) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-toast-in"
    >
      {isOffline ? (
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1F2421] text-white border border-white/15 shadow-lg text-[11px] font-semibold whitespace-nowrap">
          <WifiOff className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
          <span>Offline — showing cached data</span>
        </div>
      ) : (
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#062811] text-white border border-[#145C2E] shadow-lg text-[11px] font-semibold whitespace-nowrap">
          <RefreshCw className="w-3.5 h-3.5 text-[#86EFAC] animate-spin shrink-0" />
          <span>Back online · Syncing...</span>
        </div>
      )}
    </div>
  );
};
