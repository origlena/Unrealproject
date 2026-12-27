import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Bell, X, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { supabase, isBrowserSupabaseConfigured } from '../lib/supabase';
import { useAuth } from './AuthContext';

export type NotificationType =
  | 'order'
  | 'payment'
  | 'shipping'
  | 'lab'
  | 'stock'
  | 'promo'
  | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  metadata: Record<string, any>;
  createdAt: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  loading: false,
  refresh: async () => {},
  markRead: async () => {},
  markAllRead: async () => {},
  removeNotification: async () => {},
});

export function navigateToActionUrl(actionUrl: string | null) {
  if (!actionUrl) return;
  const trimmed = actionUrl.trim();
  if (!trimmed) return;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    window.history.pushState({}, '', trimmed);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      window.location.href = parsed.toString();
    }
  } catch {
    // Ignore malformed URLs
  }
}

function mapRealtimeRow(row: Record<string, any>): AppNotification {
  return {
    id: String(row.id || ''),
    userId: String(row.user_id || row.userId || ''),
    type: (row.type || 'system') as NotificationType,
    title: String(row.title || ''),
    body: String(row.body || ''),
    actionUrl: row.action_url ?? row.actionUrl ?? null,
    isRead: Boolean(row.is_read ?? row.isRead ?? false),
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<AppNotification | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((notif: AppNotification) => {
    setToast(notif);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5500);

    // Optional native browser alert if permission already granted
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted' &&
      document.visibilityState !== 'visible'
    ) {
      try {
        new window.Notification(notif.title, {
          body: notif.body,
          icon: '/brand/logo-mark.png',
        });
      } catch {
        // Ignore browser notification errors
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        notifications: AppNotification[];
        unreadCount: number;
      }>('/api/notifications?limit=40', { authRequired: true });
      const list = Array.isArray(res?.notifications) ? res.notifications : [];
      setNotifications(list);
      setUnreadCount(
        typeof res?.unreadCount === 'number'
          ? res.unreadCount
          : list.filter((n) => !n.isRead).length
      );
    } catch {
      // Non-fatal: keep existing list
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!currentUser || !isBrowserSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel(`user-notifications-${currentUser.uid}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${currentUser.uid}`,
        },
        (payload) => {
          const incoming = mapRealtimeRow((payload.new || {}) as Record<string, any>);
          if (!incoming.id) return;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, 60);
          });
          if (!incoming.isRead) {
            setUnreadCount((c) => c + 1);
          }
          showToast(incoming);
        }
      )
      .subscribe();

    return () => {
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [currentUser, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    });
    try {
      await apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        authRequired: true,
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await apiRequest('/api/notifications/read-all', {
        method: 'POST',
        authRequired: true,
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const removeNotification = useCallback(async (id: string) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id);
    });
    try {
      await apiRequest(`/api/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        authRequired: true,
      });
    } catch {
      // Non-fatal
    }
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refresh,
        markRead,
        markAllRead,
        removeNotification,
      }}
    >
      {children}

      {/* Sleek Non-Blocking Real-Time Slide-In Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-5 right-4 z-[90] w-[calc(100vw-2rem)] max-w-sm bg-white border border-[#EAECEB] rounded-xl shadow-lg p-3.5 flex items-start gap-3 animate-fade-slide-in"
        >
          <div className="w-8 h-8 rounded-lg bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#111613] leading-snug">{toast.title}</p>
            <p className="text-[11px] text-[#5A655E] line-clamp-2 mt-0.5">{toast.body}</p>
            {toast.actionUrl && (
              <button
                type="button"
                onClick={() => {
                  void markRead(toast.id);
                  const url = toast.actionUrl;
                  setToast(null);
                  navigateToActionUrl(url);
                }}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
              >
                <span>View</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-md text-[#8A948E] hover:text-[#111613] hover:bg-[#F6F7F6] cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </NotificationContext.Provider>
  );
};

export function useNotifications() {
  return useContext(NotificationContext);
}
