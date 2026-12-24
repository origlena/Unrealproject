import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Edit3,
  Trash2,
  ExternalLink,
  Eye,
  Award,
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  Globe,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import {
  ProjectShowcase,
  EligibleShowcaseProject,
  UserProfile,
  MakerProfile,
} from '../../types';
import { showcaseService } from '../../services/showcaseService';
import { makerProfileService } from '../../services/makerProfileService';
import { ShowcaseEditorModal } from '../community/ShowcaseEditorModal';

interface ShowcasesTabProps {
  userProfile: UserProfile;
  navigate: (path: string) => void;
  setActiveTab?: (tab: any) => void;
}

export const ShowcasesTab: React.FC<ShowcasesTabProps> = ({
  userProfile,
  navigate,
  setActiveTab,
}) => {
  const [showcases, setShowcases] = useState<ProjectShowcase[]>([]);
  const [eligibleProjects, setEligibleProjects] = useState<EligibleShowcaseProject[]>([]);
  const [makerProfile, setMakerProfile] = useState<MakerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Editor Modal
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingShowcase, setEditingShowcase] = useState<ProjectShowcase | null>(null);

  // Delete State
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [userShowcases, eligible, profile] = await Promise.all([
        showcaseService.getUserShowcases(userProfile.uid),
        showcaseService.getEligibleProjectsForShowcase(userProfile.uid),
        makerProfileService.getOrCreateMakerProfile(userProfile),
      ]);
      setShowcases(userShowcases);
      setEligibleProjects(eligible);
      setMakerProfile(profile);
    } catch (err) {
      console.error('Error loading showcases tab data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userProfile.uid]);

  const handleDelete = async (showcaseId: string) => {
    if (!window.confirm('Are you sure you want to delete this showcase?')) return;
    try {
      setDeletingId(showcaseId);
      await showcaseService.deleteShowcase(showcaseId, userProfile.uid);
      setShowcases((prev) => prev.filter((s) => s.id !== showcaseId));
    } catch (err) {
      console.error('Error deleting showcase:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenCreate = () => {
    setEditingShowcase(null);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (s: ProjectShowcase) => {
    setEditingShowcase(s);
    setIsEditorOpen(true);
  };

  const handleSuccess = () => {
    loadData();
  };

  const getStatusBadge = (status: string, visibility: string) => {
    if (visibility === 'draft') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
          <Clock className="w-3 h-3" />
          Draft
        </span>
      );
    }

    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Approved & Live
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" />
            Pending Review
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="w-3 h-3" />
            Revisions Requested
          </span>
        );
      case 'hidden':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
            <Lock className="w-3 h-3" />
            Hidden
          </span>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="w-8 h-8 border-3 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-stone-500">Loading your maker showcases...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* 1. Maker Profile Bar */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-stone-900">
                Maker Profile: @{makerProfile?.username || 'maker'}
              </h3>
              {makerProfile?.isPublic ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.2 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                  <Globe className="w-2.5 h-2.5" />
                  Public Portfolio
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.2 rounded-full bg-stone-100 text-stone-600">
                  <Lock className="w-2.5 h-2.5" />
                  Private Portfolio
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              {makerProfile?.isPublic
                ? 'Your maker profile and approved builds are visible to the STEM community.'
                : 'Your profile is private. You can toggle public visibility in Settings.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {makerProfile?.username && (
            <button
              type="button"
              onClick={() => navigate(`/maker/${makerProfile.username}`)}
              className="px-3.5 py-2 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              View Public Page
            </button>
          )}
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('edit-profile')}
              className="px-3.5 py-2 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors cursor-pointer"
            >
              Profile Settings
            </button>
          )}
        </div>
      </div>

      {/* 2. Showcases Header & Create Action */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-stone-900">My Community Showcases</h2>
          <p className="text-xs text-stone-500">
            Publish your completed builds to showcase your engineering abilities and earn community recognition
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Create Showcase
        </button>
      </div>

      {/* 3. Showcases Grid or Empty State */}
      {showcases.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-bold text-stone-900">No project showcases published yet</h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Showcases let you document your hardware wiring, code logic, and what you learned
              while building your CraftoLearn STEM kits.
            </p>
          </div>

          {eligibleProjects.length > 0 ? (
            <div className="pt-2">
              <p className="text-xs font-bold text-stone-700 mb-3">
                You have {eligibleProjects.length} completed {eligibleProjects.length === 1 ? 'project' : 'projects'} ready to showcase:
              </p>
              <div className="max-w-md mx-auto space-y-2">
                {eligibleProjects.map((ep) => (
                  <div
                    key={ep.project.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-stone-50 text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-900">{ep.project.title}</p>
                      <p className="text-[10px] text-stone-500">{ep.project.category}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenCreate}
                      className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
                    >
                      Publish Build
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigate('/learn')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Go to Learn Lab to Finish a Build
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {showcases.map((showcase) => {
            const coverImg =
              showcase.media && showcase.media.length > 0
                ? showcase.media[0]
                : 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80';

            return (
              <div
                key={showcase.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="relative aspect-video bg-stone-100">
                    <img
                      src={coverImg}
                      alt={showcase.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-2.5 left-2.5">
                      {getStatusBadge(showcase.moderationStatus, showcase.visibility)}
                    </div>
                    {showcase.certificateId && (
                      <div className="absolute top-2.5 right-2.5 p-1 bg-white/95 rounded-md text-teal-700 shadow-xs border border-teal-200" title="STEM Certificate Verified">
                        <Award className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <span className="text-[10px] font-bold text-orange-700 uppercase tracking-wider">
                      {showcase.projectTitle}
                    </span>
                    <h4 className="text-sm font-bold text-stone-900 line-clamp-1">
                      {showcase.title}
                    </h4>
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {showcase.description || showcase.whatIBuilt}
                    </p>

                    {/* Rejection Notice if any */}
                    {showcase.moderationStatus === 'rejected' && showcase.rejectionReason && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 space-y-1 mt-2">
                        <p className="font-bold flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-rose-600 shrink-0" />
                          Educator Revision Feedback:
                        </p>
                        <p className="leading-relaxed">{showcase.rejectionReason}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {showcase.visibility === 'published' && showcase.moderationStatus === 'approved' && (
                      <button
                        type="button"
                        onClick={() => navigate(`/community/project/${showcase.id}`)}
                        className="p-1.5 text-stone-600 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                        title="View Public Showcase"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(showcase)}
                      className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                      title="Edit Showcase"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === showcase.id}
                    onClick={() => handleDelete(showcase.id)}
                    className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Delete Showcase"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Showcase Editor Modal */}
      {isEditorOpen && (
        <ShowcaseEditorModal
          isOpen={isEditorOpen}
          onClose={() => setIsEditorOpen(false)}
          onSuccess={handleSuccess}
          eligibleProjects={eligibleProjects}
          existingShowcase={editingShowcase}
          userProfile={userProfile}
          makerProfile={makerProfile}
          navigate={navigate}
        />
      )}
    </div>
  );
};
