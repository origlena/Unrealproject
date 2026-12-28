import React, { useEffect, useState } from 'react';
import { learningService } from '../../services/learningService';
import {
  Award,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertCircle,
  Image as ImageIcon,
  XCircle,
  ExternalLink,
} from 'lucide-react';

interface AdminBuildSubmissionsQueueProps {
  navigate: (path: string) => void;
}

export const AdminBuildSubmissionsQueue: React.FC<AdminBuildSubmissionsQueueProps> = ({
  navigate,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadQueue = async (status = statusFilter) => {
    try {
      setLoading(true);
      setError(null);
      const rows = await learningService.fetchAdminSubmissions(status);
      setItems(rows);
    } catch (err: any) {
      setError(err?.message || 'Unable to load build photo submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue(statusFilter);
  }, [statusFilter]);

  const handleReview = async (submissionId: string, action: 'approve' | 'reject') => {
    const note = (notesById[submissionId] || '').trim();
    if (action === 'reject' && !note) {
      setBanner({
        type: 'err',
        text: 'Please write a short note explaining what the student should fix before rejecting.',
      });
      return;
    }

    try {
      setBusyId(submissionId);
      setBanner(null);
      const res = await learningService.reviewAdminSubmission(submissionId, action, note);
      setBanner({
        type: 'ok',
        text:
          action === 'approve'
            ? `Approved! Certificate ${res.certificate?.certificateId || ''} issued & student notified.`
            : 'Rejected with feedback. Student has been asked to re-upload a fresh photo.',
      });
      await loadQueue(statusFilter);
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.message || 'Review action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-stone-900">
            V9 Build Photo Submissions (5-Day Auto-Purge)
          </h3>
          <p className="text-xs text-stone-500">
            Review private expiring build photos (15-min signed preview URLs) and issue dual-signature CL-CERT certificates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white font-bold text-stone-900"
          >
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
            <option value="all">All</option>
          </select>
          <button
            type="button"
            onClick={() => void loadQueue(statusFilter)}
            className="p-2 border border-stone-200 rounded-xl bg-white hover:bg-stone-50 text-stone-600 cursor-pointer"
            title="Refresh Queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {error && (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-2">
          <p className="text-xs font-bold text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadQueue(statusFilter)}
            className="px-4 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!error && !loading && items.length === 0 && (
        <div className="p-10 rounded-2xl border border-stone-200 bg-white text-center space-y-1">
          <p className="text-sm font-bold text-stone-900">No submissions in this queue</p>
          <p className="text-xs text-stone-500">
            Student build photos submitted from the Web or Android Digital Lab will appear here.
          </p>
        </div>
      )}

      {!error && items.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((item) => {
            const isExpired = item.status === 'expired';
            const isApproved = item.status === 'approved';
            const hoursLeft = typeof item.hoursRemaining === 'number' ? item.hoursRemaining : null;
            const daysText =
              hoursLeft === null
                ? 'No active photo'
                : hoursLeft <= 0
                  ? 'Expired'
                  : hoursLeft >= 24
                    ? `${Math.ceil(hoursLeft / 24)}d left (${hoursLeft}h)`
                    : `${hoursLeft}h left`;

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-white border border-stone-200 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-stone-900 truncate">
                        {item.projectTitle}
                      </h4>
                      <p className="text-xs text-stone-600">
                        {item.studentName} · <span className="font-mono text-[11px] text-stone-500">{item.studentEmail}</span>
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        isApproved
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : isExpired
                              ? 'bg-stone-200 text-stone-700'
                              : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  {/* Photo Preview or Purged Placeholder */}
                  {item.photoSignedUrl ? (
                    <a
                      href={item.photoSignedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl overflow-hidden border border-stone-200 bg-stone-100 aspect-video"
                    >
                      <img
                        src={item.photoSignedUrl}
                        alt={`Build by ${item.studentName}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ) : (
                    <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 aspect-video flex flex-col items-center justify-center text-stone-500 p-4 text-center">
                      <ImageIcon className="w-6 h-6 mb-1 opacity-60" />
                      <span className="text-xs font-bold">
                        {item.photoPurgedAt
                          ? 'Photo auto-purged after 5-day retention'
                          : 'No private photo preview available'}
                      </span>
                    </div>
                  )}

                  {/* Countdown & Metadata */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-bold ${
                        hoursLeft !== null && hoursLeft > 0 && hoursLeft <= 24
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-[#EEF6EC] text-[#0D5C23] border border-[#C6E6D0]'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {daysText}
                    </span>
                    <span className="text-stone-400 font-mono">
                      {new Date(item.submittedAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  {item.buildNote && (
                    <p className="text-xs text-stone-700 bg-stone-50 border border-stone-100 p-2.5 rounded-xl italic">
                      "{item.buildNote}"
                    </p>
                  )}

                  {item.reviewNote && (
                    <p className="text-[11px] text-stone-600">
                      <strong className="text-stone-800">Note:</strong> {item.reviewNote}
                    </p>
                  )}
                </div>

                {isApproved && item.certificateId ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/certificate/${item.certificateId}`)}
                    className="w-full py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-100"
                  >
                    <Award className="w-4 h-4" />
                    <span>View Certificate ({item.certificateId})</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <div className="space-y-2.5 pt-2 border-t border-stone-100">
                    <textarea
                      rows={2}
                      value={notesById[item.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Feedback note (required if rejecting, optional when approving)..."
                      className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 focus:bg-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReview(item.id, 'reject')}
                        className="py-2.5 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject &amp; Request Re-upload</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReview(item.id, 'approve')}
                        className="py-2.5 px-3 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Award className="w-3.5 h-3.5 text-amber-300" />
                        <span>Approve &amp; Issue Certificate</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
