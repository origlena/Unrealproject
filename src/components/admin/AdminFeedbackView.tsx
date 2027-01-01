import React, { useState, useEffect } from 'react';
import { FeedbackItem, SiteStats } from '../../types';
import { feedbackService } from '../../services/feedbackService';
import {
  MessageSquare,
  Trash2,
  Calendar,
  Mail,
  User,
  Tag,
  RefreshCw,
  Star,
  CheckCircle2,
  Sparkles,
  Plus,
  Send,
  Eye,
  EyeOff,
  CornerDownRight,
  Filter,
} from 'lucide-react';
import { Modal } from '../common/Modal';

export const AdminFeedbackView: React.FC = () => {
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [stats, setStats] = useState<SiteStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'reviews' | 'inquiries' | 'featured'>('all');

  // Reply modal
  const [replyingItem, setReplyingItem] = useState<FeedbackItem | null>(null);
  const [replyText, setReplyText] = useState('');
  const [savingReply, setSavingReply] = useState(false);

  // Manual feedback entry modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRating, setNewRating] = useState(5);
  const [newProject, setNewProject] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newType, setNewType] = useState('review');
  const [submittingNew, setSubmittingNew] = useState(false);

  const loadFeedbacks = async () => {
    setLoading(true);
    try {
      const [data, realStats] = await Promise.all([
        feedbackService.getFeedbacksAsync(),
        feedbackService.getRealStats(),
      ]);
      setFeedbacks(data);
      setStats(realStats);
    } catch (err) {
      console.error('Error loading feedback:', err);
      setFeedbacks(feedbackService.getFeedbacks());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeedbacks();
  }, []);

  const handleClear = async (id: string) => {
    if (!window.confirm('Delete this feedback entry?')) return;
    await feedbackService.clearFeedback(id);
    await loadFeedbacks();
  };

  const handleClearAll = async () => {
    if (confirm('Clear all user feedback and inquiry history?')) {
      feedbackService.clearAllFeedbacks();
      await loadFeedbacks();
    }
  };

  const toggleApproved = async (item: FeedbackItem) => {
    try {
      await feedbackService.updateFeedback(item.id, {
        isApproved: !(item.isApproved === true),
      });
      await loadFeedbacks();
    } catch (err) {
      console.error('Error toggling approved status:', err);
    }
  };

  const toggleFeatured = async (item: FeedbackItem) => {
    try {
      await feedbackService.updateFeedback(item.id, {
        isFeatured: !item.isFeatured,
      });
      await loadFeedbacks();
    } catch (err) {
      console.error('Error toggling featured status:', err);
    }
  };

  const openReplyModal = (item: FeedbackItem) => {
    setReplyingItem(item);
    setReplyText(item.adminReply || '');
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingItem) return;
    try {
      setSavingReply(true);
      await feedbackService.updateFeedback(replyingItem.id, {
        adminReply: replyText.trim() || undefined,
      });
      setReplyingItem(null);
      await loadFeedbacks();
    } catch (err) {
      console.error('Error saving admin reply:', err);
      alert('Failed to save reply.');
    } finally {
      setSavingReply(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newMessage.trim()) return;

    try {
      setSubmittingNew(true);
      await feedbackService.submitFeedback({
        name: newName.trim(),
        userEmail: newEmail.trim() || undefined,
        rating: Number(newRating),
        projectName: newProject.trim() || undefined,
        subject: newSubject.trim() || undefined,
        message: newMessage.trim(),
        inquiryType: newType,
      });

      setIsNewModalOpen(false);
      setNewName('');
      setNewEmail('');
      setNewProject('');
      setNewSubject('');
      setNewMessage('');
      await loadFeedbacks();
    } catch (err) {
      console.error('Error adding review:', err);
      alert('Failed to add testimonial.');
    } finally {
      setSubmittingNew(false);
    }
  };

  const filteredFeedbacks = feedbacks.filter((f) => {
    if (activeTab === 'reviews') return f.inquiryType === 'review' || (f.rating && f.rating > 0);
    if (activeTab === 'inquiries') return f.inquiryType === 'inquiry' || f.inquiryType === 'feedback';
    if (activeTab === 'featured') return f.isFeatured;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Student Reviews & Inquiries
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Customer Feedback & Reviews
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage student project testimonials, store reviews, and contact support inquiries.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <button
            type="button"
            onClick={loadFeedbacks}
            className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setIsNewModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Add Review</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
            <span className="text-xs font-bold text-stone-500">Average Review Rating</span>
            <p className="text-2xl font-extrabold text-stone-900 flex items-center gap-1.5">
              <span>{stats.totalReviews > 0 && stats.averageRating > 0 ? stats.averageRating.toFixed(1) : '—'}</span>
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
            </p>
          </div>

          <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
            <span className="text-xs font-bold text-stone-500">Total Reviews</span>
            <p className="text-2xl font-extrabold text-stone-900">{stats.totalReviews || 0}</p>
          </div>

          <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
            <span className="text-xs font-bold text-stone-500">Projects Built</span>
            <p className="text-2xl font-extrabold text-stone-900">{stats.projectsBuilt || 0}</p>
          </div>

          <div className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs space-y-1">
            <span className="text-xs font-bold text-stone-500">Happy Builders</span>
            <p className="text-2xl font-extrabold text-orange-600">{stats.happyCustomers || 0}</p>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex border-b border-stone-200 gap-2">
        {(['all', 'reviews', 'inquiries', 'featured'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors capitalize cursor-pointer ${
              activeTab === tab
                ? 'border-b-2 border-stone-900 text-stone-900 font-extrabold bg-white'
                : 'text-stone-500 hover:text-stone-900'
            }`}
          >
            {tab === 'all'
              ? `All (${feedbacks.length})`
              : tab === 'reviews'
              ? `Reviews (${feedbacks.filter((f) => f.inquiryType === 'review' || (f.rating && f.rating > 0)).length})`
              : tab === 'inquiries'
              ? `Inquiries (${feedbacks.filter((f) => f.inquiryType === 'inquiry' || f.inquiryType === 'feedback').length})`
              : `Featured (${feedbacks.filter((f) => f.isFeatured).length})`}
          </button>
        ))}
      </div>

      {/* Feedback List */}
      <div className="space-y-4">
        {filteredFeedbacks.length > 0 ? (
          filteredFeedbacks.map((item) => (
            <div
              key={item.id}
              className="p-5 bg-white border border-stone-200/90 rounded-2xl shadow-2xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center font-bold text-xs uppercase border border-stone-200">
                      {item.name?.[0] || 'U'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-stone-900">{item.name || 'Anonymous'}</h3>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${
                            item.isApproved === true
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {item.isApproved === true ? 'Approved' : 'Pending'}
                        </span>
                        {item.isFeatured && (
                          <span className="px-2 py-0.5 bg-orange-50 text-orange-700 text-[10px] font-bold rounded-md border border-orange-200">
                            Featured
                          </span>
                        )}
                        <span className="px-2 py-0.5 bg-stone-100 text-stone-600 text-[10px] font-mono rounded-md uppercase">
                          {item.inquiryType || 'Review'}
                        </span>
                      </div>
                      {item.userEmail && (
                        <span className="text-[11px] text-stone-400 font-mono">
                          {item.userEmail}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    {item.rating && (
                      <div className="flex items-center text-amber-500">
                        {Array.from({ length: item.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-amber-500" />
                        ))}
                      </div>
                    )}
                    <span className="text-[11px] text-stone-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {item.projectName && (
                  <p className="text-xs font-bold text-stone-700">
                    Project Kit: <span className="text-stone-900">{item.projectName}</span>
                  </p>
                )}

                <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-100">
                  {item.message}
                </p>

                {/* Admin Reply */}
                {item.adminReply && (
                  <div className="pl-4 border-l-2 border-stone-900 space-y-1">
                    <span className="text-[10px] font-bold text-stone-900 uppercase">
                      Admin Reply:
                    </span>
                    <p className="text-xs text-stone-700 italic">{item.adminReply}</p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => toggleApproved(item)}
                    className={`px-3 py-1 text-[11px] font-bold rounded-lg border transition-colors cursor-pointer ${
                      item.isApproved === true
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {item.isApproved === true ? 'Approved (Hide)' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFeatured(item)}
                    className={`px-3 py-1 text-[11px] font-bold rounded-lg border transition-colors cursor-pointer ${
                      item.isFeatured
                        ? 'border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100'
                        : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {item.isFeatured ? '★ Featured on Site' : '☆ Feature on Site'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openReplyModal(item)}
                    className="px-3 py-1 text-[11px] font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" />
                    <span>{item.adminReply ? 'Edit Reply' : 'Reply'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClear(item.id)}
                    className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Delete Feedback"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="p-12 text-center bg-white border border-stone-200 rounded-2xl">
            <MessageSquare className="w-10 h-10 text-stone-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-stone-800">No feedback entries found</p>
            <p className="text-xs text-stone-500 mt-1">
              Customer reviews and contact forms will appear here.
            </p>
          </div>
        )}
      </div>

      {/* Reply Modal */}
      {replyingItem && (
        <Modal
          isOpen={Boolean(replyingItem)}
          onClose={() => setReplyingItem(null)}
          title={`Reply to ${replyingItem.name || 'Builder'}`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveReply} className="space-y-4">
            <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-700">
              <p className="font-bold text-stone-900 mb-1">Customer Message:</p>
              <p className="italic">{replyingItem.message}</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Admin Response (Public or stored on record)
              </label>
              <textarea
                rows={4}
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write an encouraging response or support guidance..."
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setReplyingItem(null)}
                className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReply}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {savingReply ? 'Saving...' : 'Save Reply'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Manual Review Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Add Verified Student Testimonial"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateNew} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Student / Maker Name *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Aryan Sharma (Grade 10)"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Rating</label>
              <select
                value={newRating}
                onChange={(e) => setNewRating(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold"
              >
                <option value={5}>5 Stars ★★★★★</option>
                <option value={4}>4 Stars ★★★★☆</option>
                <option value={3}>3 Stars ★★★☆☆</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Kit Title</label>
              <input
                type="text"
                value={newProject}
                onChange={(e) => setNewProject(e.target.value)}
                placeholder="e.g. Bionic Robo-Hand"
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Review Feedback *</label>
            <textarea
              rows={3}
              required
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="What did they like about building this project?"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingNew}
              className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {submittingNew ? 'Saving...' : 'Add Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
