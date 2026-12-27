import React, { useEffect, useState } from 'react';
import { Bell, Send, RefreshCw, Users, User, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { AppNotification, NotificationType } from '../../context/NotificationContext';

export const AdminNotificationsView: React.FC = () => {
  const [target, setTarget] = useState<'all' | 'user'>('all');
  const [email, setEmail] = useState('');
  const [type, setType] = useState<NotificationType>('promo');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [actionUrl, setActionUrl] = useState('/kits');
  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [recent, setRecent] = useState<AppNotification[]>([]);
  const [loadingLog, setLoadingLog] = useState(true);

  const loadRecent = async () => {
    try {
      setLoadingLog(true);
      const res = await apiRequest<{ notifications: AppNotification[] }>(
        '/api/admin/notifications/recent',
        { authRequired: true }
      );
      setRecent(Array.isArray(res?.notifications) ? res.notifications : []);
    } catch (err: any) {
      console.warn('Could not load notification log:', err?.message || err);
    } finally {
      setLoadingLog(false);
    }
  };

  useEffect(() => {
    void loadRecent();
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    if (!title.trim() || !body.trim()) {
      setErrorMsg('Please enter both a title and a message.');
      return;
    }
    if (target === 'user' && !email.trim()) {
      setErrorMsg('Please enter the recipient email address.');
      return;
    }

    try {
      setSending(true);
      const res = await apiRequest<{ ok: boolean; sentCount: number }>(
        '/api/admin/notifications/broadcast',
        {
          method: 'POST',
          authRequired: true,
          body: JSON.stringify({
            target,
            email: target === 'user' ? email.trim() : undefined,
            type,
            title: title.trim(),
            body: body.trim(),
            actionUrl: actionUrl.trim() || undefined,
          }),
        }
      );

      setSuccessMsg(`Delivered notification to ${res.sentCount} user${res.sentCount === 1 ? '' : 's'}.`);
      setTitle('');
      setBody('');
      if (target === 'user') setEmail('');
      await loadRecent();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send notification.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#EAECEB] rounded-xl p-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111613] tracking-tight">
            Notifications &amp; Broadcasts
          </h1>
          <p className="text-xs text-[#647068] mt-0.5">
            Send real-time in-app alerts to all makers or a specific customer email, and audit recent system events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRecent()}
          className="h-9 w-9 rounded-lg border border-[#EAECEB] bg-[#F6F7F6] hover:bg-[#EEF6F1] text-[#111613] flex items-center justify-center cursor-pointer"
          title="Refresh log"
        >
          <RefreshCw className={`w-4 h-4 ${loadingLog ? 'animate-spin text-[#0B5D2A]' : ''}`} />
        </button>
      </div>

      {/* Broadcast Form */}
      <form
        onSubmit={handleBroadcast}
        className="bg-white border border-[#EAECEB] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Send className="w-4 h-4 text-[#0B5D2A]" />
          <h2 className="text-sm font-bold text-[#111613]">Send New Notification</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTarget('all')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
              target === 'all'
                ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                : 'bg-white text-[#5A655E] border-[#EAECEB] hover:border-[#0B5D2A]/40'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>All Users</span>
          </button>
          <button
            type="button"
            onClick={() => setTarget('user')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
              target === 'user'
                ? 'bg-[#0B5D2A] text-white border-[#0B5D2A]'
                : 'bg-white text-[#5A655E] border-[#EAECEB] hover:border-[#0B5D2A]/40'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Specific User (Email)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {target === 'user' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#111613] mb-1">Recipient Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full h-10 px-3 rounded-lg border border-[#EAECEB] text-xs text-[#111613] focus:outline-none focus:border-[#0B5D2A]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#111613] mb-1">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as NotificationType)}
              className="w-full h-10 px-3 rounded-lg border border-[#EAECEB] text-xs text-[#111613] bg-white focus:outline-none focus:border-[#0B5D2A]"
            >
              <option value="promo">Promo / Announcement</option>
              <option value="order">Order Update</option>
              <option value="shipping">Shipping</option>
              <option value="lab">Digital Lab</option>
              <option value="system">System Alert</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#111613] mb-1">Action URL (Optional)</label>
            <input
              type="text"
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="/kits or /orders/..."
              className="w-full h-10 px-3 rounded-lg border border-[#EAECEB] text-xs font-mono text-[#111613] focus:outline-none focus:border-[#0B5D2A]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#111613] mb-1">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Lab Drop: ESP32 Smart Car Kits Restocked"
              className="w-full h-10 px-3 rounded-lg border border-[#EAECEB] text-xs font-semibold text-[#111613] focus:outline-none focus:border-[#0B5D2A]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#111613] mb-1">Message Body</label>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Short, clear announcement shown inside the notification bell and live toast..."
              className="w-full p-3 rounded-lg border border-[#EAECEB] text-xs text-[#111613] focus:outline-none focus:border-[#0B5D2A]"
            />
          </div>
        </div>

        {successMsg && (
          <p className="text-xs font-semibold text-[#0B5D2A] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </p>
        )}
        {errorMsg && (
          <p className="text-xs font-semibold text-[#DC2626] flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className="h-10 px-5 rounded-lg bg-[#0B5D2A] hover:bg-[#07421D] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{target === 'all' ? 'Send Broadcast' : 'Send to User'}</span>
          </button>
        </div>
      </form>

      {/* Recent Sent Log */}
      <div className="bg-white border border-[#EAECEB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAECEB] flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#0B5D2A]" />
          <h2 className="text-sm font-bold text-[#111613]">Recent Notifications Log</h2>
          <span className="text-[11px] font-mono text-[#647068]">({recent.length})</span>
        </div>

        {loadingLog && recent.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#647068]">Loading log…</div>
        ) : recent.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#647068]">No notifications recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#F2F4F3] max-h-96 overflow-y-auto">
            {recent.map((n) => (
              <div key={n.id} className="px-5 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-[#F6F7F6] border border-[#EAECEB] text-[10px] font-bold uppercase text-[#5A655E]">
                      {n.type}
                    </span>
                    <span className="text-xs font-bold text-[#111613] truncate">{n.title}</span>
                  </div>
                  <p className="text-[11px] text-[#5A655E] mt-0.5 line-clamp-2">{n.body}</p>
                </div>
                <span className="text-[10px] font-mono text-[#8A948E] shrink-0">
                  {new Date(n.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
