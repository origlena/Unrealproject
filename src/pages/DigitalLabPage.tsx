import React, { useState, useEffect } from 'react';
import { Project, DigitalLabSession, LabEvidenceSnapshot } from '../types';
import { projectService } from '../services/projectService';
import { learningService } from '../services/learningService';
import { digitalLabService } from '../services/digitalLabService';
import { useAuth } from '../context/AuthContext';
import { FEATURES } from '../config/features';
import { DigitalLabWorkspace } from '../components/lab/DigitalLabWorkspace';
import {
  Lock,
  ShoppingBag,
  ArrowRight,
  ChevronLeft,
  Cpu,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';

interface DigitalLabPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export const DigitalLabPage: React.FC<DigitalLabPageProps> = ({ slug, navigate }) => {
  const { currentUser, userProfile, isAdmin, isEducator } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [session, setSession] = useState<DigitalLabSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const initLab = async () => {
      try {
        setLoading(true);
        setError(null);

        // 1. Fetch project by slug
        const proj = await projectService.getProjectBySlug(slug);
        if (!proj) {
          setError('The requested STEM project could not be found.');
          return;
        }
        setProject(proj);

        // 2. Check access permissions
        if (currentUser) {
          const access = await learningService.verifyProjectAccess(currentUser.uid, proj);
          setHasAccess(access);

          if (access) {
            // Load or create lab session
            let userSession = await digitalLabService.getLabSession(currentUser.uid, proj.id);
            if (!userSession) {
              userSession = digitalLabService.createInitialSession(proj, currentUser.uid);
            }
            setSession(userSession);
          }
        } else {
          setHasAccess(false);
        }
      } catch (err: any) {
        console.error('Error initializing digital lab:', err);
        setError('Failed to load Digital STEM Lab session.');
      } finally {
        setLoading(false);
      }
    };

    if (slug) {
      initLab();
    }
  }, [slug, currentUser]);

  const handleAttachEvidence = (evidence: LabEvidenceSnapshot) => {
    // Store in session storage so ProjectSubmissionForm can auto-fill it
    if (project) {
      sessionStorage.setItem(`pending_lab_evidence_${project.id}`, JSON.stringify(evidence));
      // Navigate to project learn page where submission tab can pick it up
      navigate(`/learn/${project.slug}?tab=submission&evidenceAttached=true`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex items-center justify-center animate-pulse">
          <Cpu className="w-6 h-6 text-emerald-400" />
        </div>
        <div className="text-center space-y-1">
          <h3 className="text-sm font-bold text-stone-900">Configuring Digital STEM Lab...</h3>
          <p className="text-xs text-stone-500">Loading virtual hardware nodes, firmware sandbox, and electrical telemetry.</p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="p-4 bg-red-50 text-red-700 rounded-2xl border border-red-200 inline-block">
          <AlertCircle className="w-8 h-8 mx-auto" />
        </div>
        <h2 className="text-xl font-bold text-stone-900">Digital Lab Unavailable</h2>
        <p className="text-xs text-stone-600">{error || 'Project not found'}</p>
        <button
          onClick={() => navigate('/learn')}
          className="px-5 py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors"
        >
          Return to Learning Hub
        </button>
      </div>
    );
  }

  // GATED ACCESS VIEW
  if (!hasAccess) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-8 animate-in fade-in duration-200">
        <button
          onClick={() => navigate(`/projects/${project.slug}`)}
          className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Project Overview</span>
        </button>

        <div className="bg-white rounded-3xl border border-stone-200 p-8 sm:p-12 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-2 max-w-lg mx-auto">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200">
              PHYSICAL HARDWARE KIT REQUIRED
            </span>
            <h2 className="text-2xl font-black text-stone-900 tracking-tight">
              Unlock the Digital STEM Lab for {project.title}
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed">
              The Digital STEM Lab provides logical circuit modeling, code editing, and experiment documentation to complement your physical kit. Access is granted automatically once your kit order payment is verified.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => navigate(`/projects/${project.slug}`)}
              className="flex items-center gap-2 px-6 py-3 bg-stone-900 hover:bg-stone-800 text-white rounded-2xl text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Get Hardware Kit{project.kitPrice ? ` (₹${project.kitPrice})` : ''}</span>
            </button>

            {FEATURES.ENABLE_EDUCATOR_PORTAL && (
              <button
                onClick={() => navigate('/classrooms')}
                className="flex items-center gap-2 px-5 py-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-2xl text-xs font-bold transition-colors cursor-pointer border border-stone-200"
              >
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                <span>Join School Classroom</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE LAB WORKSPACE VIEW
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {session && (
        <DigitalLabWorkspace
          project={project}
          initialSession={session}
          onBackToLearn={() => navigate(`/learn/${project.slug}`)}
          onAttachEvidenceToSubmission={handleAttachEvidence}
          userProfile={{
            name: userProfile?.name || currentUser?.displayName || 'Student Maker',
            email: currentUser?.email || '',
          }}
        />
      )}
    </div>
  );
};
