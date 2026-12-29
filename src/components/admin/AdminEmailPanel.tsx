import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

interface EmailLogItem {
  id: string;
  to_email: string;
  from_email: string;
  subject: string;
  category: string;
  source: string;
  status: 'sent' | 'failed';
  message_id: string | null;
  error_message: string | null;
  triggered_by: string | null;
  created_at: string;
}

interface EmailStatusResponse {
  ok: boolean;
  configured: boolean;
  senderEmail: string;
  fromName: string;
  host: string;
  port: number;
  sentToday: number;
  failedToday: number;
  dailySoftLimit: number;
  gmailDailyLimit: number;
  recentLogs: EmailLogItem[];
}

export const AdminEmailPanel: React.FC = () => {
  const { currentUser } = useAuth();
  const [status, setStatus] = useState<EmailStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [testRecipient, setTestRecipient] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await apiRequest<EmailStatusResponse>('/api/admin/email/status?limit=25', {
        authRequired: true,
      });
      setStatus(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load SMTP email status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestResult(null);
    const toEmail = testRecipient.trim() || currentUser?.email || '';
    if (!toEmail) {
      setTestResult({ ok: false, text: 'Enter a recipient email address first.' });
      return;
    }

    try {
      setSendingTest(true);
      const res = await apiRequest<{
        ok: boolean;
        fromEmail: string;
        toEmail: string;
        messageId?: string | null;
      }>('/api/admin/email/test', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({ toEmail }),
      });
      setTestResult({
        ok: true,
        text: `Test email delivered to ${res.toEmail} from ${res.fromEmail}${res.messageId ? ` (${res.messageId})` : ''}.`,
      });
      await loadStatus();
    } catch (err: any) {
      setTestResult({
        ok: false,
        text: err?.message || 'SMTP test delivery failed.',
      });
      await loadStatus();
    } finally {
      setSendingTest(false);
    }
  };

  const sentToday = status?.sentToday ?? 0;
  const softLimit = status?.dailySoftLimit ?? 400;
  const gmailLimit = status?.gmailDailyLimit ?? 500;
  const quotaPct = Math.min(100, Math.round((sentToday / Math.max(1, softLimit)) * 100));
  const quotaBarColor =
    quotaPct >= 90 ? 'bg-[#C81E1E]' : quotaPct >= 70 ? 'bg-[#D97706]' : 'bg-[#0D5C23]';

  return (
    <div className="space-y-5">
      {/* SMTP Connection & Quota Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E1EAE1] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B60]">
              Connected Sender
            </span>
            {status?.configured ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E3F4E0] text-[#0D5C23] text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                SMTP Ready
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold">
                <AlertCircle className="w-3 h-3" />
                Config Needed
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#0D5C23] shrink-0" />
            <span className="text-sm font-extrabold text-[#111C15] truncate font-mono">
              {status?.senderEmail || 'craftolearn@gmail.com'}
            </span>
          </div>
          <p className="text-[11px] text-[#5B6B60] font-mono">
            {status ? `${status.host}:${status.port}` : 'smtp.gmail.com:465'}
          </p>
        </div>

        <div className="md:col-span-2 bg-white border border-[#E1EAE1] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B60]">
              Today&apos;s Email Quota Usage (UTC)
            </span>
            <button
              type="button"
              onClick={() => void loadStatus()}
              className="h-7 px-2.5 rounded-lg border border-[#E1EAE1] bg-[#F7FAF6] hover:bg-[#EEF6EC] text-[11px] font-bold text-[#111C15] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin text-[#0D5C23]' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-2xl font-extrabold text-[#111C15] font-mono">{sentToday}</span>
              <span className="text-xs text-[#5B6B60] ml-1.5">
                / {softLimit} soft limit ({gmailLimit} Gmail daily cap)
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-[#5B6B60]">
              {status?.failedToday ?? 0} failed today
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#EEF4EE] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${quotaBarColor}`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          {!status?.configured && !loading && (
            <p className="text-[11px] text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
              Set <code className="font-mono font-bold">SMTP_USER</code> and{' '}
              <code className="font-mono font-bold">SMTP_PASS</code> (16-character Gmail App Password) in server environment variables.
            </p>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl border border-[#F8C9C9] bg-[#FDE6E6] text-xs text-[#C81E1E] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1-Click Send Test Email */}
      <form
        onSubmit={handleSendTest}
        className="bg-white border border-[#E1EAE1] rounded-xl p-5 space-y-3.5"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0D5C23]" />
          <h2 className="text-sm font-bold text-[#111C15]">Send Test Email</h2>
        </div>
        <p className="text-xs text-[#5B6B60]">
          Verify live Gmail SMTP delivery using the branded CraftoLearn template. Leave blank to send to your signed-in admin email ({currentUser?.email || 'not set'}).
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="email"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder={currentUser?.email || 'you@example.com'}
            className="flex-1 h-10 px-3 rounded-lg border border-[#E1EAE1] text-xs text-[#111C15] focus:outline-none focus:border-[#0D5C23]"
          />
          <button
            type="submit"
            disabled={sendingTest}
            className="h-10 px-5 rounded-lg bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
          >
            {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Send Test Email</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
              testResult.ok
                ? 'bg-[#F7FAF6] border-[#C6E6D0] text-[#0D5C23]'
                : 'bg-[#FDE6E6] border-[#F8C9C9] text-[#C81E1E]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="break-all">{testResult.text}</span>
          </div>
        )}
      </form>

      {/* Recent email_logs Table */}
      <div className="bg-white border border-[#E1EAE1] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E1EAE1] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#0D5C23]" />
            <h2 className="text-sm font-bold text-[#111C15]">Recent Email Delivery Logs</h2>
            <span className="text-[11px] font-mono text-[#5B6B60]">
              ({status?.recentLogs.length ?? 0})
            </span>
          </div>
          <span className="text-[10px] font-mono text-[#8A998E]">public.email_logs</span>
        </div>

        {loading && !status ? (
          <div className="p-8 text-center text-xs text-[#5B6B60]">Loading SMTP logs…</div>
        ) : !status || status.recentLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5B6B60]">
            No email deliveries logged yet. Send a test email above to verify delivery.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7FAF6] border-b border-[#E1EAE1] text-[10px] font-bold uppercase tracking-wider text-[#5B6B60]">
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Recipient</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Category / Source</th>
                  <th className="px-4 py-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F3] text-xs">
                {status.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F7FAF6]/60">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {log.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E3F4E0] text-[#0D5C23] text-[10px] font-bold uppercase">
                          Sent
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDE6E6] text-[#C81E1E] text-[10px] font-bold uppercase"
                          title={log.error_message || 'Delivery failed'}
                        >
                          Failed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#111C15]">
                      {log.to_email}
                    </td>
                    <td className="px-4 py-2.5 max-w-xs">
                      <div className="font-semibold text-[#111C15] truncate">{log.subject}</div>
                      {log.error_message && (
                        <div className="text-[10px] text-[#C81E1E] truncate" title={log.error_message}>
                          {log.error_message}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F7FAF6] border border-[#E1EAE1] text-[#5B6B60]">
                        {log.category} · {log.source}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[10px] text-[#8A998E] whitespace-nowrap">
                      {log.created_at
                        ? new Date(log.created_at).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
