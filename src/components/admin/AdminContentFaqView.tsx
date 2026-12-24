import React, { useState, useEffect } from 'react';
import { FaqItem, SiteAnnouncement, SiteSettings, HeroBanner } from '../../types';
import { contentService } from '../../services/contentService';
import { storageService } from '../../services/storageService';
import { Modal } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import {
  HelpCircle,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  AlertCircle,
  Image,
  Upload,
  Bell,
  CheckCircle2,
  ExternalLink,
  Sliders,
  Layers,
  Sparkles,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';

export const AdminContentFaqView: React.FC = () => {
  const [heroBanners, setHeroBanners] = useState<HeroBanner[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [announcements, setAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);

  const [loading, setLoading] = useState(true);

  // Hero Banner Modal state
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<HeroBanner | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerMobileImageUrl, setBannerMobileImageUrl] = useState('');
  const [bannerLinkUrl, setBannerLinkUrl] = useState('/projects');
  const [bannerOrder, setBannerOrder] = useState(1);
  const [bannerActive, setBannerActive] = useState(true);
  const [uploadingBannerImage, setUploadingBannerImage] = useState(false);
  const [uploadingMobileImage, setUploadingMobileImage] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [seedingBanners, setSeedingBanners] = useState(false);

  // FAQ Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [category, setCategory] = useState('General');
  const [order, setOrder] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Announcement state
  const [isAnnModalOpen, setIsAnnModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<SiteAnnouncement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annType, setAnnType] = useState<string>('promotion');
  const [annBadgeText, setAnnBadgeText] = useState('');
  const [annLinkUrl, setAnnLinkUrl] = useState('');
  const [annCouponCode, setAnnCouponCode] = useState('');
  const [annOrder, setAnnOrder] = useState<number>(1);
  const [annActive, setAnnActive] = useState(true);
  const [savingAnn, setSavingAnn] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [bannersData, faqsData, annData, settingsData] = await Promise.all([
        contentService.getAllHeroBanners(),
        contentService.getFaqs(),
        contentService.getAllAnnouncements(),
        contentService.getSiteSettings(),
      ]);
      setHeroBanners(bannersData);
      setFaqs(faqsData);
      setAnnouncements(annData);
      setSiteSettings(settingsData);
    } catch (err) {
      console.error('Error loading content data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- HERO BANNER HANDLERS ---
  const openNewBanner = () => {
    setEditingBanner(null);
    setBannerTitle('');
    setBannerImageUrl('');
    setBannerMobileImageUrl('');
    setBannerLinkUrl('');
    setBannerOrder(heroBanners.length + 1);
    setBannerActive(true);
    setBannerError(null);
    setIsBannerModalOpen(true);
  };

  const openEditBanner = (b: HeroBanner) => {
    setEditingBanner(b);
    setBannerTitle(b.title || '');
    setBannerImageUrl(b.imageUrl || '');
    setBannerMobileImageUrl(b.mobileImageUrl || '');
    setBannerLinkUrl(b.linkUrl || '');
    setBannerOrder(b.order || 1);
    setBannerActive(b.isActive !== undefined ? b.isActive : true);
    setBannerError(null);
    setIsBannerModalOpen(true);
  };

  const handleBannerFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    isMobile: boolean
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (isMobile) setUploadingMobileImage(true);
      else setUploadingBannerImage(true);

      const url = await storageService.uploadImage(file, 'banners');
      if (isMobile) {
        setBannerMobileImageUrl(url);
      } else {
        setBannerImageUrl(url);
      }
    } catch (err: any) {
      console.error('Failed to upload banner image:', err);
      alert(err.message || 'Failed to upload image. Please try again.');
    } finally {
      if (isMobile) setUploadingMobileImage(false);
      else setUploadingBannerImage(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);

    const cleanImg = bannerImageUrl.trim();
    if (!cleanImg) {
      setBannerError('Banner Image URL or upload is required.');
      return;
    }

    const payload = {
      title: bannerTitle.trim() || 'Advertisement Banner',
      imageUrl: cleanImg,
      mobileImageUrl: bannerMobileImageUrl.trim() || '',
      linkUrl: bannerLinkUrl.trim() || '',
      order: Number(bannerOrder) || 1,
      isActive: bannerActive,
    };

    try {
      setSavingBanner(true);
      if (editingBanner) {
        // Optimistically update list
        setHeroBanners((prev) =>
          prev
            .map((b) =>
              b.id === editingBanner.id
                ? { ...b, ...payload, updatedAt: new Date().toISOString() }
                : b
            )
            .sort((a, b) => (a.order || 0) - (b.order || 0))
        );
        await contentService.updateHeroBanner(editingBanner.id, payload);
      } else {
        const newId = await contentService.createHeroBanner(payload);
        const newBanner: HeroBanner = {
          id: newId,
          ...payload,
          createdAt: new Date().toISOString(),
        };
        setHeroBanners((prev) =>
          [...prev, newBanner].sort((a, b) => (a.order || 0) - (b.order || 0))
        );
      }
      setIsBannerModalOpen(false);
      const freshBanners = await contentService.getAllHeroBanners();
      setHeroBanners(freshBanners);
    } catch (err: any) {
      console.error('Error saving hero banner:', err);
      setBannerError(err.message || 'Failed to save hero banner.');
      await loadData();
    } finally {
      setSavingBanner(false);
    }
  };

  const toggleBannerActive = async (banner: HeroBanner) => {
    try {
      const nextActive = !banner.isActive;
      setHeroBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, isActive: nextActive } : b))
      );
      await contentService.updateHeroBanner(banner.id, { isActive: nextActive });
      const fresh = await contentService.getAllHeroBanners();
      setHeroBanners(fresh);
    } catch (err) {
      console.error('Error toggling banner status:', err);
      await loadData();
    }
  };

  const handleDeleteBanner = async (id: string) => {
    if (
      !window.confirm(
        'Are you sure you want to delete this hero banner? This action will permanently remove it from the homepage carousel.'
      )
    )
      return;
    try {
      setHeroBanners((prev) => prev.filter((b) => b.id !== id));
      await contentService.deleteHeroBanner(id);
      const updated = await contentService.getAllHeroBanners();
      setHeroBanners(updated);
    } catch (err) {
      console.error('Error deleting banner:', err);
      alert('Failed to delete banner. Please check your connection and try again.');
      await loadData();
    }
  };

  const handleSeedDefaultBanners = async () => {
    if (
      !window.confirm(
        'Initialize or reset hero banners with default high-resolution showcase graphics?'
      )
    )
      return;
    try {
      setSeedingBanners(true);
      await contentService.seedDefaultHeroBanners();
      await loadData();
    } catch (err) {
      console.error('Error resetting default banners:', err);
      alert('Failed to reset default banners.');
    } finally {
      setSeedingBanners(false);
    }
  };

  // --- ANNOUNCEMENT HANDLERS ---
  const openNewAnn = () => {
    setEditingAnn(null);
    setAnnTitle('');
    setAnnMessage('');
    setAnnType('promotion');
    setAnnBadgeText('');
    setAnnLinkUrl('');
    setAnnCouponCode('');
    setAnnOrder(announcements.length + 1);
    setAnnActive(true);
    setIsAnnModalOpen(true);
  };

  const openEditAnn = (ann: SiteAnnouncement) => {
    setEditingAnn(ann);
    setAnnTitle(ann.title || '');
    setAnnMessage(ann.message || '');
    setAnnType(ann.type || 'promotion');
    setAnnBadgeText(ann.badgeText || '');
    setAnnLinkUrl(ann.linkUrl || '');
    setAnnCouponCode(ann.couponCode || '');
    setAnnOrder(ann.order || 1);
    setAnnActive(ann.active);
    setIsAnnModalOpen(true);
  };

  const handleSaveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annMessage.trim()) return;
    try {
      setSavingAnn(true);
      const payload: Omit<SiteAnnouncement, 'id' | 'createdAt'> = {
        title: annTitle.trim(),
        message: annMessage.trim(),
        type: (annType as any) || 'promotion',
        badgeText: annBadgeText.trim(),
        linkUrl: annLinkUrl.trim(),
        couponCode: annCouponCode.trim(),
        order: Number(annOrder) || 1,
        active: annActive,
      };

      if (editingAnn) {
        await contentService.updateAnnouncement(editingAnn.id, payload);
      } else {
        await contentService.createAnnouncement(payload);
      }
      setIsAnnModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Error saving announcement:', err);
    } finally {
      setSavingAnn(false);
    }
  };

  const toggleAnnActive = async (ann: SiteAnnouncement) => {
    try {
      await contentService.updateAnnouncement(ann.id, { active: !ann.active });
      await loadData();
    } catch (err) {
      console.error('Error toggling announcement:', err);
    }
  };

  const handleDeleteAnn = async (id: string) => {
    if (!window.confirm('Delete this announcement?')) return;
    try {
      await contentService.deleteAnnouncement(id);
      await loadData();
    } catch (err) {
      console.error('Error deleting announcement:', err);
    }
  };

  // --- FAQ HANDLERS ---
  const openNewFaq = () => {
    setEditingFaq(null);
    setQuestion('');
    setAnswer('');
    setCategory('General');
    setOrder(faqs.length + 1);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditFaq = (faq: FaqItem) => {
    setEditingFaq(faq);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setCategory(faq.category || 'General');
    setOrder(faq.order || 0);
    setError(null);
    setIsModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) {
      setError('Question and Answer are required.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      if (editingFaq) {
        await contentService.updateFaq(editingFaq.id, {
          question: question.trim(),
          answer: answer.trim(),
          category: category.trim() || 'General',
          order: Number(order) || 0,
        });
      } else {
        await contentService.createFaq({
          question: question.trim(),
          answer: answer.trim(),
          category: category.trim() || 'General',
          order: Number(order) || 0,
        });
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      console.error('Error saving FAQ:', err);
      setError(err.message || 'Failed to save FAQ.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    if (!confirm('Are you sure you want to delete this FAQ?')) return;
    try {
      await contentService.deleteFaq(id);
      await loadData();
    } catch (err) {
      console.error('Error deleting FAQ:', err);
      alert('Failed to delete FAQ.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Store Content
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Hero Banners, Announcements & FAQs
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage top marketing sliders, real-time alert tickers, and customer support FAQs.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer self-start sm:self-auto"
          title="Refresh All Content"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* SECTION 1: HERO BANNERS */}
      <div className="p-6 bg-white rounded-2xl border border-stone-200/90 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-200/80 shadow-2xs">
              <Image className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Homepage Hero Banners ({heroBanners.length})
              </h2>
              <p className="text-xs text-stone-500">
                Full-width visual banners displayed in the homepage showcase carousel.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSeedDefaultBanners}
              disabled={seedingBanners}
              className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer shadow-2xs"
            >
              {seedingBanners ? 'Resetting...' : 'Load Defaults'}
            </button>

            <button
              type="button"
              onClick={openNewBanner}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-orange-400" />
              <span>Add Hero Banner</span>
            </button>
          </div>
        </div>

        {/* Banners Grid List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-48 rounded-2xl bg-stone-100 border border-stone-200" />
            ))}
          </div>
        ) : heroBanners.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {heroBanners.map((banner) => (
              <div
                key={banner.id}
                className="group rounded-2xl border border-stone-200 bg-white overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition-all"
              >
                {/* Banner Thumbnail & Badge */}
                <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md shadow-xs ${
                        banner.isActive
                          ? 'bg-emerald-500/90 text-white'
                          : 'bg-stone-800/80 text-stone-300'
                      }`}
                    >
                      {banner.isActive ? 'Active' : 'Disabled'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-black/60 text-white backdrop-blur-md">
                      #{banner.order}
                    </span>
                  </div>
                </div>

                {/* Banner Info */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-stone-900 line-clamp-1">
                      {banner.title || 'Untitled Banner'}
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      {banner.linkUrl ? `Links to: ${banner.linkUrl}` : 'Display showcase slide'}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleBannerActive(banner)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer border ${
                        banner.isActive
                          ? 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      {banner.isActive ? 'Disable' : 'Enable'}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditBanner(banner)}
                        className="p-1.5 rounded-lg text-stone-600 hover:text-orange-600 hover:bg-orange-50 cursor-pointer transition-colors"
                        title="Edit Banner"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBanner(banner.id)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                        title="Delete Banner"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Image}
            title="No Hero Banners added"
            description="Add your first high-resolution showcase banner for the homepage carousel."
            actionText="Add Hero Banner"
            onAction={openNewBanner}
          />
        )}
      </div>

      {/* SECTION 2: ANNOUNCEMENT BAR MANAGER */}
      <div className="p-6 bg-white rounded-2xl border border-stone-200/90 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/80 shadow-2xs">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">Top Header Announcement Bar</h2>
              <p className="text-xs text-stone-500">
                Active ticker notifications displayed at the very top of the website.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewAnn}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Add Announcement</span>
          </button>
        </div>

        {announcements.length > 0 ? (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="p-4 rounded-2xl border border-stone-200 bg-stone-50/70 hover:bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs transition-colors"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono uppercase ${
                        ann.active
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {ann.active ? 'ACTIVE' : 'INACTIVE'}
                    </span>

                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-orange-900 border border-orange-200 font-mono uppercase">
                      {ann.badgeText || ann.type || 'PROMO'}
                    </span>

                    {ann.order !== undefined && (
                      <span className="text-[10px] text-stone-400 font-mono">
                        Order: #{ann.order}
                      </span>
                    )}

                    {ann.title && <strong className="text-stone-900 font-bold">{ann.title}</strong>}
                  </div>

                  <p className="text-stone-700 font-medium">{ann.message}</p>

                  <div className="flex items-center gap-3 text-[11px] text-stone-500 font-mono pt-0.5">
                    {ann.couponCode && (
                      <span className="text-orange-700 bg-orange-50 px-1.5 py-0.2 rounded border border-orange-200 font-bold">
                        Promo: {ann.couponCode}
                      </span>
                    )}
                    {ann.linkUrl && (
                      <span className="text-stone-500 truncate">
                        Link: {ann.linkUrl}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => toggleAnnActive(ann)}
                    className="px-3 py-1.5 text-[11px] font-bold rounded-xl border border-stone-200 bg-white hover:bg-stone-100 cursor-pointer shadow-2xs"
                  >
                    {ann.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAnn(ann)}
                    className="p-2 rounded-xl text-stone-600 hover:text-orange-600 hover:bg-orange-50 cursor-pointer"
                    title="Edit Announcement"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAnn(ann.id)}
                    className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete Announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-400 italic">
            No announcements created yet. The top announcement bar is currently using dynamic fallbacks.
          </p>
        )}
      </div>

      {/* SECTION 3: STORE FAQS */}
      <div className="p-6 bg-white rounded-2xl border border-stone-200/90 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-200/80 shadow-2xs">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Store & Kit FAQs ({faqs.length})
              </h2>
              <p className="text-xs text-stone-500">
                Customer questions displayed on the Support and Store FAQ pages.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewFaq}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Add FAQ</span>
          </button>
        </div>

        {/* FAQs List */}
        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl border border-stone-200 bg-stone-100" />
            ))}
          </div>
        ) : faqs.length > 0 ? (
          <div className="space-y-3">
            {faqs.map((faq) => (
              <div
                key={faq.id}
                className="p-5 rounded-xl border border-stone-200 bg-stone-50/50 flex items-start justify-between gap-4 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-white text-stone-700 border border-stone-200 uppercase">
                      {faq.category || 'General'}
                    </span>
                    <h3 className="font-bold text-stone-900 text-sm">{faq.question}</h3>
                  </div>
                  <p className="text-stone-600 leading-relaxed">{faq.answer}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditFaq(faq)}
                    className="p-2 rounded-xl text-stone-600 hover:text-orange-600 hover:bg-orange-50 cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFaq(faq.id)}
                    className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={HelpCircle}
            title="No custom FAQs published yet"
            description="Add custom FAQs covering kit hardware compatibility, shipping, or microcontroller coding setup."
            actionText="Add First FAQ"
            onAction={openNewFaq}
          />
        )}
      </div>

      {/* HERO BANNER MODAL */}
      <Modal
        isOpen={isBannerModalOpen}
        onClose={() => setIsBannerModalOpen(false)}
        title={editingBanner ? 'Edit Hero Banner' : 'Add New Hero Banner'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveBanner} className="space-y-4">
          {bannerError && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{bannerError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Banner Title / Tag (For internal identification)
            </label>
            <input
              type="text"
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              placeholder="e.g. STEM Robotics Showcase Slide"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          {/* Desktop Banner Image */}
          <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-bold text-stone-900">
                  Main Desktop Banner Graphic *
                </label>
                <p className="text-[11px] text-stone-500">
                  Recommended size: 1920x800 or 1400x600 px.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-colors">
                {uploadingBannerImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                )}
                <span>Upload File</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleBannerFileUpload(e, false)}
                  disabled={uploadingBannerImage}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              required
              value={bannerImageUrl}
              onChange={(e) => setBannerImageUrl(e.target.value)}
              placeholder="https://... image URL or click upload above"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-200 bg-white text-stone-900 font-mono"
            />

            {bannerImageUrl && (
              <div className="aspect-video w-full rounded-xl border border-stone-200 overflow-hidden bg-stone-900 shadow-2xs">
                <img
                  src={bannerImageUrl}
                  alt="Banner Preview"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
          </div>

          {/* Optional Mobile Image */}
          <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-bold text-stone-900">
                  Mobile Banner Graphic (Optional)
                </label>
                <p className="text-[11px] text-stone-500">
                  Tailored portrait or square layout for phone screens.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold rounded-xl cursor-pointer transition-colors">
                {uploadingMobileImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-stone-600" />
                )}
                <span>Upload Mobile</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleBannerFileUpload(e, true)}
                  disabled={uploadingMobileImage}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              value={bannerMobileImageUrl}
              onChange={(e) => setBannerMobileImageUrl(e.target.value)}
              placeholder="https://... optional mobile image URL"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-200 bg-white text-stone-900 font-mono"
            />
          </div>

          {/* Target Link URL */}
          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Destination Link (Optional)
            </label>
            <input
              type="text"
              value={bannerLinkUrl}
              onChange={(e) => setBannerLinkUrl(e.target.value)}
              placeholder="e.g. /projects or /store/category/robotics"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">Display Order</label>
              <input
                type="number"
                min={1}
                value={bannerOrder}
                onChange={(e) => setBannerOrder(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
              />
            </div>

            <div className="flex items-center pt-6 gap-2">
              <input
                type="checkbox"
                id="bannerActive"
                checked={bannerActive}
                onChange={(e) => setBannerActive(e.target.checked)}
                className="w-4 h-4 rounded text-stone-900 cursor-pointer"
              />
              <label
                htmlFor="bannerActive"
                className="text-xs font-bold text-stone-900 cursor-pointer"
              >
                Active on Homepage
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsBannerModalOpen(false)}
              className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBanner || uploadingBannerImage || uploadingMobileImage}
              className="px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
            >
              {savingBanner ? 'Saving...' : editingBanner ? 'Save Changes' : 'Create Banner'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Announcement Modal */}
      <Modal
        isOpen={isAnnModalOpen}
        onClose={() => setIsAnnModalOpen(false)}
        title={editingAnn ? 'Edit Announcement' : 'Add Announcement'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveAnn} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Announcement Type
              </label>
              <select
                value={annType}
                onChange={(e) => setAnnType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 bg-white"
              >
                <option value="promotion">Promotion / Deal</option>
                <option value="coupon">Discount Coupon</option>
                <option value="sale">Flash Sale 🔥</option>
                <option value="alert">Notice / Alert ⚠️</option>
                <option value="event">STEM Lab Event 🚀</option>
                <option value="info">General Info</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Badge Label (e.g. FLASH SALE)
              </label>
              <input
                type="text"
                value={annBadgeText}
                onChange={(e) => setAnnBadgeText(e.target.value)}
                placeholder="e.g. SPECIAL OFFER"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
              >
              </input>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Headline Title (Optional)
            </label>
            <input
              type="text"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="e.g. MONSOON ROBOTICS BUNDLE"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Notification Message *
            </label>
            <textarea
              rows={3}
              required
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="e.g. Free express shipping on all STEM project kits across India with code FASTSHIP!"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Promo Coupon Code (Optional)
              </label>
              <input
                type="text"
                value={annCouponCode}
                onChange={(e) => setAnnCouponCode(e.target.value)}
                placeholder="e.g. WELCOME10"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Destination Link URL (Optional)
              </label>
              <input
                type="text"
                value={annLinkUrl}
                onChange={(e) => setAnnLinkUrl(e.target.value)}
                placeholder="e.g. /shop or /projects/solar-tracker"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Display Order Sequence
              </label>
              <input
                type="number"
                min="1"
                value={annOrder}
                onChange={(e) => setAnnOrder(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 font-mono"
              />
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                id="annActive"
                checked={annActive}
                onChange={(e) => setAnnActive(e.target.checked)}
                className="w-4 h-4 rounded text-stone-900 cursor-pointer"
              />
              <label
                htmlFor="annActive"
                className="text-xs font-bold text-stone-900 cursor-pointer"
              >
                Active in continuous moving bar
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsAnnModalOpen(false)}
              className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAnn}
              className="px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {savingAnn ? 'Saving...' : 'Save Announcement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* FAQ Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingFaq ? 'Edit FAQ' : 'Add New FAQ'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveFaq} className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Hardware, Shipping, Curriculum"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Question *</label>
            <input
              type="text"
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Does the kit include battery power?"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900 font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Answer *</label>
            <textarea
              rows={4}
              required
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Provide a clear, student-friendly answer..."
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Display Order</label>
            <input
              type="number"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-200 text-stone-900"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {saving ? 'Saving...' : editingFaq ? 'Save Changes' : 'Create FAQ'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
