import React, { useEffect, useState } from 'react';
import { Bell, Mail, Send, RefreshCw, Users, User, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { AppNotification, NotificationType } from '../../context/NotificationContext';
import { AdminEmailPanel } from './AdminEmailPanel';

export const AdminNotificationsView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'push' | 'email'>('push');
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
      <div className="bg-white border border-[#E1EAE1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111C15] tracking-tight">
            Notifications &amp; Email
          </h1>
          <p className="text-xs text-[#5B6B60] mt-0.5">
            Send real-time push broadcasts or inspect Gmail SMTP health, daily quota, and delivery logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#F7FAF6] border border-[#E1EAE1]">
            <button
              type="button"
              onClick={() => setActiveSubTab('push')}
              className={`h-8 px-3 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeSubTab === 'push'
                  ? 'bg-[#0D5C23] text-white'
                  : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Push Broadcasts</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('email')}
              className={`h-8 px-3 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeSubTab === 'email'
                  ? 'bg-[#0D5C23] text-white'
                  : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &amp; SMTP</span>
            </button>
          </div>
          {activeSubTab === 'push' && (
            <button
              type="button"
              onClick={() => void loadRecent()}
              className="h-9 w-9 rounded-lg border border-[#E1EAE1] bg-[#F7FAF6] hover:bg-[#EEF6EC] text-[#111C15] flex items-center justify-center cursor-pointer"
              title="Refresh log"
            >
              <RefreshCw className={`w-4 h-4 ${loadingLog ? 'animate-spin text-[#0D5C23]' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {activeSubTab === 'email' ? (
        <AdminEmailPanel />
      ) : (
        <>
          {/* Broadcast Form */}
          <form
            onSubmit={handleBroadcast}
        className="bg-white border border-[#E1EAE1] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Send className="w-4 h-4 text-[#0D5C23]" />
          <h2 className="text-sm font-bold text-[#111C15]">Send New Notification</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTarget('all')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
              target === 'all'
                ? 'bg-[#0D5C23] text-white border-[#0D5C23]'
                : 'bg-white text-[#5B6B60] border-[#E1EAE1] hover:border-[#0D5C23]/40'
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
                ? 'bg-[#0D5C23] text-white border-[#0D5C23]'
                : 'bg-white text-[#5B6B60] border-[#E1EAE1] hover:border-[#0D5C23]/40'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Specific User (Email)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {target === 'user' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#111C15] mb-1">Recipient Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full h-10 px-3 rounded-lg border border-[#E1EAE1] text-xs text-[#111C15] focus:outline-none focus:border-[#0D5C23]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#111C15] mb-1">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as NotificationType)}
              className="w-full h-10 px-3 rounded-lg border border-[#E1EAE1] text-xs text-[#111C15] bg-white focus:outline-none focus:border-[#0D5C23]"
            >
              <option value="promo">Promo / Announcement</option>
              <option value="order">Order Update</option>
              <option value="shipping">Shipping</option>
              <option value="lab">Digital Lab</option>
              <option value="system">System Alert</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#111C15] mb-1">Action URL (Optional)</label>
            <input
              type="text"
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="/kits or /orders/..."
              className="w-full h-10 px-3 rounded-lg border border-[#E1EAE1] text-xs font-mono text-[#111C15] focus:outline-none focus:border-[#0D5C23]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#111C15] mb-1">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Lab Drop: ESP32 Smart Car Kits Restocked"
              className="w-full h-10 px-3 rounded-lg border border-[#E1EAE1] text-xs font-semibold text-[#111C15] focus:outline-none focus:border-[#0D5C23]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#111C15] mb-1">Message Body</label>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Short, clear announcement shown inside the notification bell and live toast..."
              className="w-full p-3 rounded-lg border border-[#E1EAE1] text-xs text-[#111C15] focus:outline-none focus:border-[#0D5C23]"
            />
          </div>
        </div>

        {successMsg && (
          <p className="text-xs font-semibold text-[#0D5C23] flex items-center gap-1.5">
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
            className="h-10 px-5 rounded-lg bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{target === 'all' ? 'Send Broadcast' : 'Send to User'}</span>
          </button>
        </div>
      </form>

      {/* Recent Sent Log */}
      <div className="bg-white border border-[#E1EAE1] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E1EAE1] flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#0D5C23]" />
          <h2 className="text-sm font-bold text-[#111C15]">Recent Notifications Log</h2>
          <span className="text-[11px] font-mono text-[#5B6B60]">({recent.length})</span>
        </div>

        {loadingLog && recent.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5B6B60]">Loading log…</div>
        ) : recent.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5B6B60]">No notifications recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#F2F4F3] max-h-96 overflow-y-auto">
            {recent.map((n) => (
              <div key={n.id} className="px-5 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-[#F7FAF6] border border-[#E1EAE1] text-[10px] font-bold uppercase text-[#5B6B60]">
                      {n.type}
                    </span>
                    <span className="text-xs font-bold text-[#111C15] truncate">{n.title}</span>
                  </div>
                  <p className="text-[11px] text-[#5B6B60] mt-0.5 line-clamp-2">{n.body}</p>
                </div>
                <span className="text-[10px] font-mono text-[#8A998E] shrink-0">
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
        </>
      )}
    </div>
  );
};
