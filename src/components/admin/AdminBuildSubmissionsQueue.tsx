import React, { useEffect, useMemo, useState } from 'react';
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
  X,
  ZoomIn,
} from 'lucide-react';

interface AdminBuildSubmissionsQueueProps {
  navigate: (path: string) => void;
}

const QUICK_REJECTION_CHIPS = [
  'Photo is blurry',
  'Circuit wiring not visible',
  'Please show powered-ON kit',
];

const STATUS_FILTERS: Array<{ key: string; label: string }> = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'expired', label: 'Expired' },
  { key: 'all', label: 'All' },
];

export const AdminBuildSubmissionsQueue: React.FC<AdminBuildSubmissionsQueueProps> = ({
  navigate,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [allItems, setAllItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; title: string; student: string } | null>(null);

  const loadQueue = async () => {
    try {
      setLoading(true);
      setError(null);
      const rows = await learningService.fetchAdminSubmissions('all');
      setAllItems(rows);
    } catch (err: any) {
      setError(err?.message || 'Unable to load build photo submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: allItems.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      expired: 0,
    };
    for (const row of allItems) {
      const s = String(row.status || '').toLowerCase();
      if (s === 'changes_requested') {
        map.rejected += 1;
      } else if (typeof map[s] === 'number') {
        map[s] += 1;
      }
    }
    return map;
  }, [allItems]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return allItems;
    return allItems.filter((row) => {
      const s = String(row.status || '').toLowerCase();
      if (statusFilter === 'rejected') {
        return s === 'rejected' || s === 'changes_requested';
      }
      return s === statusFilter;
    });
  }, [allItems, statusFilter]);

  const handleReview = async (submissionId: string, action: 'approve' | 'reject') => {
    const note = (notesById[submissionId] || '').trim();
    if (action === 'reject' && !note) {
      setBanner({
        type: 'err',
        text: 'Select a quick reason chip or type a short note before rejecting.',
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
            : 'Rejected with feedback. Student has been notified to re-upload on Step 5.',
      });
      await loadQueue();
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.message || 'Review action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const applyQuickChip = (submissionId: string, chip: string) => {
    setNotesById((prev) => {
      const current = (prev[submissionId] || '').trim();
      if (!current) return { ...prev, [submissionId]: chip };
      if (current.includes(chip)) return prev;
      return { ...prev, [submissionId]: `${current}. ${chip}` };
    });
  };

  return (
    <div className="space-y-4">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#111613]">
            Build Submissions Verification
          </h3>
          <p className="text-xs text-[#647068]">
            Private student photos expire after 5 days. Preview links remain valid for 30 minutes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue()}
          className="h-9 px-3 border border-[#EAECEB] rounded-xl bg-white hover:bg-[#F5F6F5] text-xs font-bold text-[#111613] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Pills with Counts */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => {
          const active = statusFilter === f.key;
          const count = counts[f.key] ?? 0;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`h-8 px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B5D2A] border-[#0B5D2A] text-white'
                  : 'bg-white border-[#EAECEB] text-[#647068] hover:text-[#111613] hover:bg-[#F5F6F5]'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F5F6F5] text-[#111613]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            banner.type === 'ok'
              ? 'bg-[#EEF6EC] border-[#C6E6D0] text-[#0B5D2A]'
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
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-2.5">
          <p className="text-xs font-bold text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="h-9 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!error && !loading && filteredItems.length === 0 && (
        <div className="p-10 rounded-2xl border border-[#EAECEB] bg-white text-center space-y-1">
          <p className="text-sm font-extrabold text-[#111613]">No submissions here</p>
          <p className="text-xs text-[#647068]">
            Student build photos uploaded in Step 5 (Submit) will appear here for review.
          </p>
        </div>
      )}

      {!error && filteredItems.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const photoSrc = item.photoUrl || item.photoSignedUrl || null;
            const isExpired = item.status === 'expired' || Boolean(item.photoExpired);
            const isApproved = item.status === 'approved';
            const hoursLeft = typeof item.hoursRemaining === 'number' ? item.hoursRemaining : null;
            const daysText =
              hoursLeft === null
                ? 'No active photo'
                : hoursLeft <= 0
                  ? 'Expired'
                  : hoursLeft >= 24
                    ? `${Math.ceil(hoursLeft / 24)}d left`
                    : `${hoursLeft}h left`;

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-white border border-[#EAECEB] space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-[#111613] truncate">
                        {item.projectTitle || item.projectSlug || 'Project Kit'}
                      </h4>
                      <p className="text-xs text-[#647068] truncate">
                        {item.studentName || 'Student'} ·{' '}
                        <span className="font-mono text-[11px]">{item.studentEmail || 'No email'}</span>
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 border ${
                        isApproved
                          ? 'bg-[#EEF6EC] border-[#C6E6D0] text-[#0B5D2A]'
                          : item.status === 'rejected' || item.status === 'changes_requested'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : item.status === 'expired'
                              ? 'bg-[#F5F6F5] border-[#EAECEB] text-[#647068]'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  {/* Clickable Thumbnail -> Full-Screen Zoom Modal */}
                  {photoSrc && !isExpired ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomPhoto({
                          url: photoSrc,
                          title: item.projectTitle || 'Build Photo',
                          student: item.studentName || item.studentEmail || 'Student',
                        })
                      }
                      className="group relative block w-full rounded-xl overflow-hidden border border-[#EAECEB] bg-[#F5F6F5] aspect-video cursor-zoom-in"
                    >
                      <img
                        src={photoSrc}
                        alt={`Build by ${item.studentName || 'student'}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-[#111613]/75 text-white text-[10px] font-bold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                        <ZoomIn className="w-3 h-3" />
                        Tap to zoom
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#EAECEB] bg-[#F5F6F5] aspect-video flex flex-col items-center justify-center text-[#647068] p-4 text-center">
                      <ImageIcon className="w-6 h-6 mb-1.5 opacity-60" />
                      <span className="text-xs font-bold text-[#111613]">
                        {item.photoPurgedAt || isExpired
                          ? 'Photo expired & auto-deleted'
                          : 'No photo preview available'}
                      </span>
                      <span className="text-[11px] text-[#647068] mt-0.5">
                        Ask the student to re-upload a fresh photo on Step 5 if still unverified.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-bold border ${
                        hoursLeft !== null && hoursLeft > 0 && hoursLeft <= 24
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-[#F5F6F5] text-[#111613] border-[#EAECEB]'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {daysText}
                    </span>
                    <span className="text-[#647068] font-mono">
                      {item.submittedAt
                        ? new Date(item.submittedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''}
                    </span>
                  </div>

                  {item.buildNote && (
                    <p className="text-xs text-[#111613] bg-[#F5F6F5] border border-[#EAECEB] p-2.5 rounded-xl">
                      &ldquo;{item.buildNote}&rdquo;
                    </p>
                  )}

                  {item.reviewNote && (
                    <p className="text-[11px] text-[#647068]">
                      <strong className="text-[#111613]">Previous note:</strong> {item.reviewNote}
                    </p>
                  )}
                </div>

                {isApproved && item.certificateId ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/certificate/${item.certificateId}`)}
                    className="w-full h-10 rounded-xl bg-[#EEF6EC] border border-[#C6E6D0] text-[#0B5D2A] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#e1f0dc]"
                  >
                    <Award className="w-4 h-4" />
                    <span>View Certificate ({item.certificateId})</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <div className="space-y-2.5 pt-2.5 border-t border-[#EAECEB]">
                    {/* Quick Rejection Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REJECTION_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => applyQuickChip(item.id, chip)}
                          className="px-2.5 py-1 rounded-full bg-[#F5F6F5] hover:bg-[#EAECEB] border border-[#EAECEB] text-[10px] font-bold text-[#647068] hover:text-[#111613] cursor-pointer"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={notesById[item.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Review note (required when rejecting, optional when approving)..."
                      className="w-full px-3 py-2 text-xs border border-[#EAECEB] rounded-xl bg-[#F5F6F5] focus:bg-white text-[#111613]"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReview(item.id, 'reject')}
                        className="h-10 px-3 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReview(item.id, 'approve')}
                        className="h-10 px-3 rounded-xl bg-[#0B5D2A] hover:bg-[#084218] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Award className="w-3.5 h-3.5" />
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

      {/* Full-Screen Photo Zoom Modal */}
      {zoomPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 flex flex-col p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="flex items-center justify-between text-white pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-sm font-bold">{zoomPhoto.title}</p>
              <p className="text-xs text-white/70">Submitted by {zoomPhoto.student}</p>
            </div>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close photo preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 flex items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomPhoto.url}
              alt={zoomPhoto.title}
              className="max-w-full max-h-[85vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
