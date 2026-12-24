import React, { useState, useEffect } from 'react';
import {
  Project,
  DigitalLabSession,
  LabCircuitNode,
  LabCircuitWire,
  CodeLanguage,
  StudentObservation,
  LabEvidenceSnapshot,
} from '../../types';
import { digitalLabService } from '../../services/digitalLabService';
import { CircuitCanvas } from './CircuitCanvas';
import { CodeLab } from './CodeLab';
import { CircuitCodeCorrelator } from './CircuitCodeCorrelator';
import { ExperimentSimulator } from './ExperimentSimulator';
import { ObservationNotebook } from './ObservationNotebook';
import { LabEvidenceModal } from './LabEvidenceModal';
import {
  Cpu,
  Code2,
  ArrowRightLeft,
  Activity,
  BookOpen,
  ShieldCheck,
  Save,
  RotateCcw,
  ChevronLeft,
  CheckCircle2,
  Award,
  Sparkles,
  Check,
} from 'lucide-react';

interface DigitalLabWorkspaceProps {
  project: Project;
  initialSession: DigitalLabSession;
  onBackToLearn?: () => void;
  onAttachEvidenceToSubmission?: (evidence: LabEvidenceSnapshot) => void;
  userProfile?: { name?: string; email?: string };
}

type LabTab = 'circuit' | 'code' | 'correlator' | 'simulator' | 'notebook';

export const DigitalLabWorkspace: React.FC<DigitalLabWorkspaceProps> = ({
  project,
  initialSession,
  onBackToLearn,
  onAttachEvidenceToSubmission,
  userProfile,
}) => {
  const [session, setSession] = useState<DigitalLabSession>(initialSession);
  const [activeTab, setActiveTab] = useState<LabTab>(
    (initialSession.lastActiveTab as LabTab) || 'circuit'
  );

  // Modals
  const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Derived or validated states
  const circuitVal = session.circuitValidation || digitalLabService.validateCircuit(session.circuitNodes, session.circuitWires);
  const codeVal = session.codeValidation || digitalLabService.validateCode(session.code, session.codeLanguage);
  const correlation = session.correlation || digitalLabService.correlateCircuitAndCode(session.circuitNodes, session.circuitWires, codeVal);

  // Update nodes handler
  const handleUpdateNodes = (newNodes: LabCircuitNode[]) => {
    const updatedVal = digitalLabService.validateCircuit(newNodes, session.circuitWires);
    const updatedCorr = digitalLabService.correlateCircuitAndCode(newNodes, session.circuitWires, codeVal);

    setSession((prev) => ({
      ...prev,
      circuitNodes: newNodes,
      circuitValidation: updatedVal,
      correlation: updatedCorr,
      milestones: {
        ...prev.milestones,
        circuitBuilt: newNodes.length > 1,
        circuitVerified: updatedVal.overallStatus === 'PASS',
        circuitCodeCorrelated: updatedCorr.overallStatus === 'PASS',
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  // Update wires handler
  const handleUpdateWires = (newWires: LabCircuitWire[]) => {
    const updatedVal = digitalLabService.validateCircuit(session.circuitNodes, newWires);
    const updatedCorr = digitalLabService.correlateCircuitAndCode(session.circuitNodes, newWires, codeVal);

    setSession((prev) => ({
      ...prev,
      circuitWires: newWires,
      circuitValidation: updatedVal,
      correlation: updatedCorr,
      milestones: {
        ...prev.milestones,
        circuitBuilt: newWires.length > 0,
        circuitVerified: updatedVal.overallStatus === 'PASS',
        circuitCodeCorrelated: updatedCorr.overallStatus === 'PASS',
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  // Re-run circuit validation
  const handleRunCircuitValidation = () => {
    const updatedVal = digitalLabService.validateCircuit(session.circuitNodes, session.circuitWires);
    const updatedCorr = digitalLabService.correlateCircuitAndCode(session.circuitNodes, session.circuitWires, codeVal);
    setSession((prev) => ({
      ...prev,
      circuitValidation: updatedVal,
      correlation: updatedCorr,
      milestones: {
        ...prev.milestones,
        circuitVerified: updatedVal.overallStatus === 'PASS',
        circuitCodeCorrelated: updatedCorr.overallStatus === 'PASS',
      },
    }));
  };

  // Reset circuit to initial template
  const handleResetCircuit = () => {
    const fresh = digitalLabService.createInitialSession(project, session.userId);
    setSession((prev) => ({
      ...prev,
      circuitNodes: fresh.circuitNodes,
      circuitWires: fresh.circuitWires,
      circuitValidation: fresh.circuitValidation,
      correlation: fresh.correlation,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Update code handler
  const handleUpdateCode = (newCode: string) => {
    setSession((prev) => ({
      ...prev,
      code: newCode,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Update language handler
  const handleUpdateLanguage = (lang: CodeLanguage) => {
    setSession((prev) => ({
      ...prev,
      codeLanguage: lang,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Validate code
  const handleValidateCode = () => {
    const updatedCodeVal = digitalLabService.validateCode(session.code, session.codeLanguage);
    const updatedCorr = digitalLabService.correlateCircuitAndCode(session.circuitNodes, session.circuitWires, updatedCodeVal);

    setSession((prev) => ({
      ...prev,
      codeValidation: updatedCodeVal,
      correlation: updatedCorr,
      milestones: {
        ...prev.milestones,
        codeValidated: updatedCodeVal.isValid,
        circuitCodeCorrelated: updatedCorr.overallStatus === 'PASS',
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  // Reset code to starter template
  const handleResetCode = () => {
    const fresh = digitalLabService.createInitialSession(project, session.userId);
    setSession((prev) => ({
      ...prev,
      code: fresh.code,
      codeValidation: fresh.codeValidation,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Observations handler
  const handleAddObservation = (newObs: StudentObservation) => {
    setSession((prev) => ({
      ...prev,
      observations: [newObs, ...prev.observations],
      milestones: {
        ...prev.milestones,
        experimentsExecuted: true,
        observationsLogged: true,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveObservation = (obsId: string) => {
    setSession((prev) => ({
      ...prev,
      observations: prev.observations.filter((o) => o.id !== obsId),
      updatedAt: new Date().toISOString(),
    }));
  };

  // Save session
  const handleSaveSession = async () => {
    try {
      setSaving(true);
      await digitalLabService.saveLabSession(session);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Error saving lab session:', err);
    } finally {
      setSaving(false);
    }
  };

  // Compile Evidence
  const compiledEvidence = digitalLabService.compileEvidenceSnapshot(session, userProfile);

  // Milestones completed count
  const milestoneKeys = Object.keys(session.milestones) as Array<keyof typeof session.milestones>;
  const completedMilestonesCount = milestoneKeys.filter((k) => session.milestones[k]).length;
  const milestonePercent = Math.round((completedMilestonesCount / milestoneKeys.length) * 100);

  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-200">
      {/* 1. TOP GLOBAL NAVIGATION & ACTIONS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-white rounded-3xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-4">
          {onBackToLearn && (
            <button
              onClick={onBackToLearn}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Guide</span>
            </button>
          )}

          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                ADVANCED DIGITAL STEM LAB
              </span>
              <span className="text-[11px] text-stone-500 hidden sm:inline">
                Kit Hardware Digital Twin
              </span>
            </div>
            <h1 className="text-xl font-black text-stone-900 mt-0.5 tracking-tight">
              {project.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Save Session */}
          <button
            onClick={handleSaveSession}
            disabled={saving}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-stone-200 disabled:opacity-50"
          >
            {saveSuccess ? <Check className="w-4 h-4 text-emerald-600" /> : <Save className="w-4 h-4" />}
            <span>{saveSuccess ? 'Saved' : saving ? 'Saving...' : 'Save Session'}</span>
          </button>

          {/* Export Evidence Pack */}
          <button
            onClick={() => setIsEvidenceModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm"
          >
            <Award className="w-4 h-4 text-emerald-200" />
            <span>Lab Evidence</span>
          </button>
        </div>
      </div>

      {/* 2. MILESTONES PROGRESS BAR */}
      <div className="p-4 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-stone-900">Lab Completion Milestones:</span>
            <span className="text-stone-500">
              {completedMilestonesCount} of {milestoneKeys.length} steps achieved
            </span>
          </div>
          <span className="font-mono font-bold text-stone-900">{milestonePercent}%</span>
        </div>

        <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-500"
            style={{ width: `${milestonePercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-stone-500">
          <span className={`flex items-center gap-1 ${session.milestones.circuitBuilt ? 'text-emerald-700 font-bold' : ''}`}>
            {session.milestones.circuitBuilt ? '✓' : '○'} Circuit Assembled
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 ${session.milestones.circuitVerified ? 'text-emerald-700 font-bold' : ''}`}>
            {session.milestones.circuitVerified ? '✓' : '○'} Electrical Safety Checked
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 ${session.milestones.codeValidated ? 'text-emerald-700 font-bold' : ''}`}>
            {session.milestones.codeValidated ? '✓' : '○'} Firmware Verified
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 ${session.milestones.circuitCodeCorrelated ? 'text-emerald-700 font-bold' : ''}`}>
            {session.milestones.circuitCodeCorrelated ? '✓' : '○'} Pins Correlated
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 ${session.milestones.observationsLogged ? 'text-emerald-700 font-bold' : ''}`}>
            {session.milestones.observationsLogged ? '✓' : '○'} Experiments Logged
          </span>
        </div>
      </div>

      {/* 3. PRIMARY LAB TAB NAVIGATOR */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-stone-200 pb-2">
        <button
          onClick={() => setActiveTab('circuit')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === 'circuit'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>1. Circuit Builder & Wires</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-800 text-stone-200">
            {circuitVal.overallStatus}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('code')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === 'code'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>2. Code Lab & Firmware</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-800 text-stone-200">
            {codeVal.isValid ? 'OK' : 'ERR'}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('correlator')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === 'correlator'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>3. Circuit ↔ Code Co-Validator</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-800 text-stone-200">
            {correlation.matchesCount} Mapped
          </span>
        </button>

        <button
          onClick={() => setActiveTab('simulator')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === 'simulator'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>4. Experiment Simulator</span>
        </button>

        <button
          onClick={() => setActiveTab('notebook')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === 'notebook'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>5. Lab Notebook</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-800 text-stone-200">
            {session.observations.length}
          </span>
        </button>
      </div>

      {/* 4. ACTIVE TAB WORKBENCH VIEW */}
      <div>
        {activeTab === 'circuit' && (
          <CircuitCanvas
            nodes={session.circuitNodes}
            wires={session.circuitWires}
            validation={circuitVal}
            onUpdateNodes={handleUpdateNodes}
            onUpdateWires={handleUpdateWires}
            onRunValidation={handleRunCircuitValidation}
            onResetCircuit={handleResetCircuit}
          />
        )}

        {activeTab === 'code' && (
          <CodeLab
            code={session.code}
            language={session.codeLanguage}
            validation={codeVal}
            onUpdateCode={handleUpdateCode}
            onUpdateLanguage={handleUpdateLanguage}
            onValidateCode={handleValidateCode}
            onResetCode={handleResetCode}
          />
        )}

        {activeTab === 'correlator' && (
          <CircuitCodeCorrelator
            correlation={correlation}
            onRefreshCorrelation={() => {
              handleRunCircuitValidation();
              handleValidateCode();
            }}
            onNavigateToTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 'simulator' && (
          <ExperimentSimulator
            circuitValidation={circuitVal}
            codeValidation={codeVal}
            onAddObservation={handleAddObservation}
            onNavigateToNotebook={() => setActiveTab('notebook')}
          />
        )}

        {activeTab === 'notebook' && (
          <ObservationNotebook
            observations={session.observations}
            onAddObservation={handleAddObservation}
            onRemoveObservation={handleRemoveObservation}
            onClearAllObservations={() =>
              setSession((prev) => ({ ...prev, observations: [] }))
            }
          />
        )}
      </div>

      {/* 5. MODALS */}
      {isEvidenceModalOpen && (
        <LabEvidenceModal
          evidence={compiledEvidence}
          onClose={() => setIsEvidenceModalOpen(false)}
          onAttachToSubmission={onAttachEvidenceToSubmission}
        />
      )}
    </div>
  );
};
