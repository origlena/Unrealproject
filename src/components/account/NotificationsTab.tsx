import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Package,
  CreditCard,
  Truck,
  GraduationCap,
  AlertTriangle,
  Tag,
  Trash2,
  Loader2,
} from 'lucide-react';
import {
  AppNotification,
  navigateToActionUrl,
  useNotifications,
} from '../../context/NotificationContext';

type FilterMode = 'all' | 'unread' | 'orders';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getNotifIcon(type: AppNotification['type']) {
  switch (type) {
    case 'order':
      return Package;
    case 'payment':
      return CreditCard;
    case 'shipping':
      return Truck;
    case 'lab':
      return GraduationCap;
    case 'stock':
      return AlertTriangle;
    case 'promo':
      return Tag;
    default:
      return Bell;
  }
}

export const NotificationsTab: React.FC = () => {
  const { notifications, unreadCount, loading, markRead, markAllRead, removeNotification } =
    useNotifications();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  const filtered = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.isRead);
    if (filter === 'orders') {
      return notifications.filter(
        (n) => n.type === 'order' || n.type === 'payment' || n.type === 'shipping' || n.type === 'lab'
      );
    }
    return notifications;
  }, [notifications, filter]);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore unsupported permission errors
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E1EAE1] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#111C15] flex items-center gap-2">
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#0D5C23] text-white text-[10px] font-mono font-bold">
                {unreadCount} new
              </span>
            )}
          </h2>
          <p className="text-xs text-[#5B6B60] mt-0.5">
            Real-time order confirmations, UPI status, shipping updates, and kit alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {browserPermission === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnableBrowserAlerts()}
              className="h-8 px-3 rounded-lg border border-[#E1EAE1] hover:border-[#0D5C23]/40 bg-[#F7FAF6] text-[#111C15] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-[#0D5C23]" />
              <span>Enable Browser Alerts</span>
            </button>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="h-8 px-3 rounded-lg bg-[#EEF6EC] hover:bg-[#DCE9E1] text-[#0D5C23] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5">
        {([
          { id: 'all', label: 'All' },
          { id: 'unread', label: `Unread (${unreadCount})` },
          { id: 'orders', label: 'Orders' },
        ] as Array<{ id: FilterMode; label: string }>).map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`h-8 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D5C23] text-white border-[#0D5C23]'
                  : 'bg-white text-[#5B6B60] border-[#E1EAE1] hover:border-[#0D5C23]/40'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* List */}
      <div className="bg-white border border-[#E1EAE1] rounded-xl overflow-hidden">
        {loading && notifications.length === 0 ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-[#5B6B60]">
            <Loader2 className="w-5 h-5 animate-spin text-[#0D5C23]" />
            <span className="text-xs font-medium">Loading notifications…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-[#F7FAF6] text-[#8A998E] mx-auto flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-[#111C15]">You&apos;re all caught up</p>
            <p className="text-xs text-[#5B6B60]">
              {filter === 'all'
                ? 'Order updates, dispatch tracking, and announcements will appear here live.'
                : 'No notifications match this filter.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F2F4F3]">
            {filtered.map((n) => {
              const Icon = getNotifIcon(n.type);
              return (
                <li
                  key={n.id}
                  className={`flex items-start gap-3 p-4 transition-colors ${
                    n.isRead ? 'bg-white' : 'bg-[#EEF6EC]/45'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.isRead) void markRead(n.id);
                      if (n.actionUrl) navigateToActionUrl(n.actionUrl);
                    }}
                    className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        n.isRead ? 'bg-[#F7FAF6] text-[#5B6B60]' : 'bg-[#0D5C23] text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs sm:text-sm font-bold text-[#111C15] leading-snug">
                          {n.title}
                        </p>
                        <span className="text-[10px] font-mono text-[#8A998E] shrink-0">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#5B6B60] mt-0.5 leading-relaxed">{n.body}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeNotification(n.id)}
                    className="p-1.5 rounded-lg text-[#8A998E] hover:text-[#DC2626] hover:bg-[#FDE6E6]/60 transition-colors cursor-pointer shrink-0"
                    aria-label="Delete notification"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
