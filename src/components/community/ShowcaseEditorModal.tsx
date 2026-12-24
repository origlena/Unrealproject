import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Award,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  Image as ImageIcon,
  Video,
  ShieldCheck,
  Plus,
  Trash2,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import {
  ProjectShowcase,
  EligibleShowcaseProject,
  UserProfile,
  MakerProfile,
  ShowcaseVisibility,
} from '../../types';
import { showcaseService } from '../../services/showcaseService';

interface ShowcaseEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (showcaseId: string) => void;
  eligibleProjects: EligibleShowcaseProject[];
  existingShowcase?: ProjectShowcase | null;
  userProfile: UserProfile;
  makerProfile?: MakerProfile | null;
  navigate: (path: string) => void;
}

const SUGGESTED_SKILLS = [
  'Circuit Assembly',
  'Arduino C++',
  'Microcontroller Firmware',
  'Sensor Calibration',
  'Motor Control & H-Bridge',
  'I2C / SPI Communication',
  'Hardware Debugging',
  'Soldering & Wiring',
  'Computer Vision',
  'IoT Telemetry',
  'Robotics Kinematics',
  'PWM Signal Timing',
];

export const ShowcaseEditorModal: React.FC<ShowcaseEditorModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  eligibleProjects,
  existingShowcase,
  userProfile,
  makerProfile,
  navigate,
}) => {
  if (!isOpen) return null;

  // Selected project
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    existingShowcase?.projectId || (eligibleProjects.length > 0 ? eligibleProjects[0].project.id : '')
  );

  // Form fields
  const [title, setTitle] = useState(existingShowcase?.title || '');
  const [description, setDescription] = useState(existingShowcase?.description || '');
  const [whatIBuilt, setWhatIBuilt] = useState(existingShowcase?.whatIBuilt || '');
  const [skills, setSkills] = useState<string[]>(existingShowcase?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  const [componentsUsed, setComponentsUsed] = useState<string[]>(
    existingShowcase?.componentsUsed || []
  );
  const [componentInput, setComponentInput] = useState('');
  const [challenges, setChallenges] = useState(existingShowcase?.challenges || '');
  const [lessonsLearned, setLessonsLearned] = useState(existingShowcase?.lessonsLearned || '');
  const [media, setMedia] = useState<string[]>(existingShowcase?.media || []);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrl, setVideoUrl] = useState(existingShowcase?.videoUrl || '');
  const [visibility, setVisibility] = useState<ShowcaseVisibility>(
    existingShowcase?.visibility || 'published'
  );

  // Status states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pre-fill fields when selecting an eligible project if empty
  const activeEligible = eligibleProjects.find((ep) => ep.project.id === selectedProjectId);

  useEffect(() => {
    if (!existingShowcase && activeEligible) {
      if (!title) {
        setTitle(`My ${activeEligible.project.title} Build`);
      }
      if (!description && activeEligible.project.description) {
        setDescription(activeEligible.project.description);
      }
      // If student had a submission for this project, auto-pull photos/reflection
      if (activeEligible.submission) {
        if (media.length === 0 && activeEligible.submission.photoUrls?.length > 0) {
          setMedia([...activeEligible.submission.photoUrls]);
        }
        if (!videoUrl && activeEligible.submission.videoUrl) {
          setVideoUrl(activeEligible.submission.videoUrl);
        }
        if (!whatIBuilt && activeEligible.submission.description) {
          setWhatIBuilt(activeEligible.submission.description);
        }
        if (!lessonsLearned && activeEligible.submission.reflection) {
          setLessonsLearned(activeEligible.submission.reflection);
        }
      }
    }
  }, [selectedProjectId, activeEligible, existingShowcase]);

  const handleAddSkill = (skillToAdd?: string) => {
    const s = (skillToAdd || skillInput).trim();
    if (!s) return;
    if (!skills.includes(s)) {
      setSkills((prev) => [...prev, s]);
    }
    setSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleAddComponent = () => {
    const c = componentInput.trim();
    if (!c) return;
    if (!componentsUsed.includes(c)) {
      setComponentsUsed((prev) => [...prev, c]);
    }
    setComponentInput('');
  };

  const handleRemoveComponent = (comp: string) => {
    setComponentsUsed((prev) => prev.filter((c) => c !== comp));
  };

  const handleAddImage = () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('data:image')) {
      setErrorMessage('Please provide a valid image URL (https://...) or upload an image file.');
      return;
    }
    setMedia((prev) => [...prev, url]);
    setImageUrlInput('');
    setErrorMessage(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Only image files (JPG, PNG, WebP) are supported.');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setErrorMessage('Image file must be under 4MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMedia((prev) => [...prev, reader.result as string]);
        setErrorMessage(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveMedia = (index: number) => {
    setMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedProjectId) {
      setErrorMessage('Please select a completed project to showcase.');
      return;
    }

    if (!title.trim() || title.trim().length < 5) {
      setErrorMessage('Please provide a descriptive title (at least 5 characters).');
      return;
    }

    if (!whatIBuilt.trim() || whatIBuilt.trim().length < 20) {
      setErrorMessage('Please explain what you built in detail (at least 20 characters).');
      return;
    }

    if (media.length === 0 && !videoUrl.trim()) {
      setErrorMessage('Please provide at least one photo or video demonstration of your build.');
      return;
    }

    try {
      setIsSubmitting(true);

      const targetProject = activeEligible?.project;
      if (!targetProject) {
        throw new Error('Project details not found.');
      }

      const makerName = makerProfile?.displayName || userProfile.name || 'Maker';
      const makerUser = makerProfile?.username;
      const avatarCol = makerProfile?.avatarColor || userProfile.avatarColor || 'teal';
      const certId = activeEligible?.certificate?.certificateId || existingShowcase?.certificateId;

      if (existingShowcase) {
        await showcaseService.updateShowcase(
          existingShowcase.id,
          userProfile.uid,
          {
            title: title.trim(),
            description: description.trim(),
            whatIBuilt: whatIBuilt.trim(),
            skills,
            componentsUsed,
            challenges: challenges.trim(),
            lessonsLearned: lessonsLearned.trim(),
            media,
            videoUrl: videoUrl.trim(),
            visibility,
            makerDisplayName: makerName,
            makerUsername: makerUser,
            makerAvatarColor: avatarCol,
          }
        );
        onSuccess(existingShowcase.id);
      } else {
        const newId = await showcaseService.createShowcase(userProfile.uid, {
          projectId: targetProject.id,
          projectTitle: targetProject.title,
          projectSlug: targetProject.slug,
          projectCategory: targetProject.category || 'Robotics',
          projectDifficulty: targetProject.difficulty || 'Intermediate',
          makerDisplayName: makerName,
          makerUsername: makerUser,
          makerAvatarColor: avatarCol,
          title: title.trim(),
          description: description.trim(),
          whatIBuilt: whatIBuilt.trim(),
          skills,
          componentsUsed,
          challenges: challenges.trim(),
          lessonsLearned: lessonsLearned.trim(),
          media,
          videoUrl: videoUrl.trim(),
          visibility,
          certificateId: certId,
        });
        onSuccess(newId);
      }

      onClose();
    } catch (err: any) {
      console.error('Error saving showcase:', err);
      setErrorMessage(err.message || 'Failed to save showcase. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-stone-200 shadow-xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-stone-200 flex items-center justify-between bg-stone-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                {existingShowcase ? 'Edit Project Showcase' : 'Publish Community Showcase'}
              </h2>
              <p className="text-xs text-stone-500">
                Share your STEM hardware build, code, and engineering learnings
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-left">
          {/* Error Message */}
          {errorMessage && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. Project Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
              1. Select Completed STEM Project *
            </label>
            {eligibleProjects.length === 0 && !existingShowcase ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
                <p className="font-semibold">No verified completed projects found.</p>
                <p className="text-amber-800">
                  To maintain the educational credibility of the showcase, you can only publish
                  projects for kits you have verified or completed in the CraftoLearn Lab.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/learn');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white font-bold rounded-lg text-xs hover:bg-amber-700 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Open Learn Lab
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {eligibleProjects.map((ep) => {
                  const isSelected = ep.project.id === selectedProjectId;
                  const isAlreadyShowcased = ep.hasExistingShowcase && ep.existingShowcaseId !== existingShowcase?.id;

                  return (
                    <div
                      key={ep.project.id}
                      onClick={() => !isAlreadyShowcased && setSelectedProjectId(ep.project.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isAlreadyShowcased
                          ? 'opacity-60 bg-stone-50 border-stone-200 cursor-not-allowed'
                          : isSelected
                          ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-500/20 cursor-pointer'
                          : 'border-stone-200 bg-white hover:border-stone-300 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-stone-900 line-clamp-1">
                          {ep.project.title}
                        </span>
                        {ep.certificate && (
                          <span
                            title="Verified STEM Certificate Available"
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded shrink-0 border border-teal-200"
                          >
                            <Award className="w-3 h-3" />
                            Cert
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1 line-clamp-1">
                        {ep.project.category} · {ep.project.difficulty}
                      </p>
                      {isAlreadyShowcased && (
                        <p className="text-[10px] text-stone-400 font-semibold mt-1">
                          (Already showcased)
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Showcase Title & Summary */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                Showcase Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Smart IoT Weather Station with OLED Display"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:ring-2 focus:ring-orange-600/10 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                Short Summary (1-2 sentences)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A brief overview of your build and its primary feature"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:ring-2 focus:ring-orange-600/10 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                What I Built & How It Works *
              </label>
              <textarea
                rows={4}
                value={whatIBuilt}
                onChange={(e) => setWhatIBuilt(e.target.value)}
                placeholder="Describe how your hardware works, how the sensors talk to the microchip, and any custom modifications you introduced..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:ring-2 focus:ring-orange-600/10 focus:outline-hidden leading-relaxed"
              />
            </div>
          </div>

          {/* 3. Skills Learned & Hardware Parts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Skills */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                Skills Applied
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  placeholder="e.g. Arduino C++"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => handleAddSkill()}
                  className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Add
                </button>
              </div>

              {/* Skills Tags */}
              <div className="flex flex-wrap gap-1.5 min-h-7">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 text-[11px] font-medium bg-orange-50 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-md"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              {/* Quick Suggestions */}
              <div className="pt-1">
                <p className="text-[10px] text-stone-400 font-semibold mb-1">Suggestions:</p>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_SKILLS.slice(0, 6).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleAddSkill(s)}
                      className="text-[10px] text-stone-600 bg-stone-100 hover:bg-stone-200 px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hardware Components */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                Key Components Used
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={componentInput}
                  onChange={(e) => setComponentInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddComponent();
                    }
                  }}
                  placeholder="e.g. ESP32, Servo Motor"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddComponent}
                  className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Add
                </button>
              </div>

              {/* Component Tags */}
              <div className="flex flex-wrap gap-1.5 min-h-7">
                {componentsUsed.map((comp) => (
                  <span
                    key={comp}
                    className="inline-flex items-center gap-1 text-[11px] font-medium bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md"
                  >
                    {comp}
                    <button
                      type="button"
                      onClick={() => handleRemoveComponent(comp)}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Challenges & Lessons Learned */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                Challenges & Roadblocks Overcome
              </label>
              <textarea
                rows={3}
                value={challenges}
                onChange={(e) => setChallenges(e.target.value)}
                placeholder="What unexpected behavior occurred? How did you debug the circuit or code?"
                className="w-full px-3.5 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                Key Takeaways & Future Ideas
              </label>
              <textarea
                rows={3}
                value={lessonsLearned}
                onChange={(e) => setLessonsLearned(e.target.value)}
                placeholder="What would you add next? E.g. solar charging, mobile app dashboard..."
                className="w-full px-3.5 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
              />
            </div>
          </div>

          {/* 5. Media & Demonstration */}
          <div className="space-y-3 pt-2 border-t border-stone-100">
            <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
              Media & Demonstration *
            </label>

            {/* URL or Upload Input */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Paste image URL (https://...)"
                className="flex-1 px-3.5 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddImage}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Add URL
              </button>
              <label className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shrink-0 transition-colors">
                <UploadCloud className="w-3.5 h-3.5" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Video Demo Link */}
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-stone-400 shrink-0" />
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Optional Video Demo Link (YouTube, Vimeo, or MP4 URL)"
                className="flex-1 px-3.5 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:border-orange-600 focus:outline-hidden"
              />
            </div>

            {/* Media Gallery Previews */}
            {media.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {media.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-video rounded-xl overflow-hidden border border-stone-200 group bg-stone-100"
                  >
                    <img
                      src={url}
                      alt={`Build photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(idx)}
                      className="absolute top-1.5 right-1.5 p-1 bg-black/70 hover:bg-rose-600 text-white rounded-md transition-colors cursor-pointer"
                      title="Remove image"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/60 text-white text-[9px] font-bold rounded">
                        Cover Photo
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6. Visibility and Privacy Guidelines */}
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-stone-800">Publishing Visibility</span>
                <p className="text-[11px] text-stone-500">
                  Choose whether to publish to the community or keep as a personal draft
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('draft')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                    visibility === 'draft'
                      ? 'bg-stone-800 text-white'
                      : 'bg-white text-stone-600 border border-stone-200'
                  }`}
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('published')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                    visibility === 'published'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'bg-white text-stone-600 border border-stone-200'
                  }`}
                >
                  Publish to Community
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2 pt-2 border-t border-stone-200/80 text-[11px] text-stone-600">
              <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Privacy & Safety Notice:</strong> Never include sensitive personal contact
                details, physical home addresses, or financial information in public showcase
                descriptions. All community showcases undergo educator moderation before being
                featured.
              </span>
            </div>
          </div>

          {/* Footer Submit */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-stone-600 hover:text-stone-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (eligibleProjects.length === 0 && !existingShowcase)}
              className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving Showcase...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {existingShowcase
                      ? 'Update Showcase'
                      : visibility === 'published'
                      ? 'Submit for Community Showcase'
                      : 'Save Draft'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
