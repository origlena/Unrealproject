import React, { useState } from 'react';
import { LabEvidenceSnapshot } from '../../types';
import {
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Download,
  Award,
  X,
  FileCode,
  Layers,
  Cpu,
  BookOpen,
  Send,
} from 'lucide-react';

interface LabEvidenceModalProps {
  evidence: LabEvidenceSnapshot;
  onClose: () => void;
  onAttachToSubmission?: (evidence: LabEvidenceSnapshot) => void;
}

export const LabEvidenceModal: React.FC<LabEvidenceModalProps> = ({
  evidence,
  onClose,
  onAttachToSubmission,
}) => {
  const [copied, setCopied] = useState(false);
  const [attached, setAttached] = useState(false);

  const handleCopy = () => {
    const summaryText = `CRAFTOLEARN DIGITAL STEM LAB EVIDENCE REPORT
Evidence ID: ${evidence.id}
Project: ${evidence.projectTitle}
Student: ${evidence.userName} (${evidence.userEmail})
Timestamp: ${evidence.createdAt}
--------------------------------------------------
CIRCUIT SCHEMATIC INTEGRITY:
- Validation Status: ${evidence.circuitSummary.validationStatus}
- Integrity Score: ${evidence.circuitSummary.validationScore}%
- Components: ${evidence.circuitSummary.componentsList.join(', ')}
- Jumper Wires: ${evidence.circuitSummary.wireCount}

FIRMWARE ANALYSIS:
- Language: ${evidence.codeSummary.language.toUpperCase()}
- Syntax Status: ${evidence.codeSummary.syntaxStatus}
- Declared Pins: ${evidence.codeSummary.declaredPins.join(', ')}
- Non-blocking Timing: ${evidence.codeSummary.usesNonBlockingTiming ? 'YES (millis)' : 'NO (delay)'}

PIN CO-VALIDATION:
- Status: ${evidence.correlationSummary.status}
- Matched Hardware-Software Pins: ${evidence.correlationSummary.matchedCount}
- Discrepancies: ${evidence.correlationSummary.mismatchCount}

EMPIRICAL OBSERVATIONS:
- Logged Trials: ${evidence.experimentSummary.trialsCount}
- Reflection: ${evidence.studentReflection}
--------------------------------------------------
Verified via CraftoLearn Digital STEM Laboratory Engine.`;

    navigator.clipboard.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleAttach = () => {
    if (onAttachToSubmission) {
      onAttachToSubmission(evidence);
      setAttached(true);
      setTimeout(() => setAttached(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-emerald-950 text-emerald-400 border border-emerald-800">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-wider uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                  VERIFIED EVIDENCE PACK
                </span>
                <span className="text-[11px] text-stone-500 font-mono">
                  {evidence.id}
                </span>
              </div>
              <h3 className="text-lg font-bold text-stone-900 mt-1">
                STEM Lab Evidence: {evidence.projectTitle}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* METADATA CHIPS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-200 text-xs">
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
              Student
            </span>
            <strong className="text-stone-900">{evidence.userName}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
              Circuit Integrity
            </span>
            <strong className="text-emerald-700 font-mono">
              {evidence.circuitSummary.validationScore}% ({evidence.circuitSummary.validationStatus})
            </strong>
          </div>
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
              Firmware Logic
            </span>
            <strong className="text-stone-900">
              {evidence.codeSummary.syntaxStatus === 'PASS' ? 'Compiled OK' : 'Syntax Warnings'}
            </strong>
          </div>
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
              Empirical Trials
            </span>
            <strong className="text-stone-900">
              {evidence.experimentSummary.trialsCount} Logged
            </strong>
          </div>
        </div>

        {/* EVIDENCE SECTIONS */}
        <div className="space-y-4 text-xs text-stone-700">
          {/* Circuit Details */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-stone-600" />
              1. Electrical Schematic & Wiring Integrity
            </h4>
            <p>
              Verified <strong>{evidence.circuitSummary.nodeCount} hardware components</strong> (
              {evidence.circuitSummary.componentsList.join(', ')}) connected via{' '}
              <strong>{evidence.circuitSummary.wireCount} jumper wires</strong> with shared common ground and verified power rails.
            </p>
          </div>

          {/* Firmware Details */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <FileCode className="w-4 h-4 text-stone-600" />
              2. Microcontroller Firmware Analysis
            </h4>
            <p>
              Written in <strong>{evidence.codeSummary.language.toUpperCase()}</strong>. Declared hardware pins:{' '}
              <code>{evidence.codeSummary.declaredPins.join(', ')}</code>. Non-blocking timing:{' '}
              {evidence.codeSummary.usesNonBlockingTiming ? 'Enabled' : 'Standard delay'}.
            </p>
          </div>

          {/* Pin Correlation */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-stone-600" />
              3. Circuit ↔ Firmware Co-Validation
            </h4>
            <p>
              <strong>{evidence.correlationSummary.matchedCount} I/O pins</strong> verified in 1:1 agreement between schematic wiring and firmware register definitions. Discrepancies: {evidence.correlationSummary.mismatchCount}.
            </p>
          </div>

          {/* Empirical Observations */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-stone-600" />
              4. Empirical Experimentation Trials ({evidence.experimentSummary.trialsCount})
            </h4>
            {evidence.experimentSummary.observations.length > 0 ? (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {evidence.experimentSummary.observations.map((obs, i) => (
                  <div key={i} className="p-2 bg-white rounded-lg border border-stone-200 text-[11px]">
                    <strong>Trial #{obs.trialNumber}:</strong> {obs.observedOutput}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-stone-500 italic">No empirical trials recorded during this session.</p>
            )}
          </div>

          {/* Reflection */}
          {evidence.studentReflection && (
            <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 text-xs text-stone-800">
              <strong className="block text-emerald-900 font-bold mb-1">
                Student Engineering Reflection:
              </strong>
              {evidence.studentReflection}
            </div>
          )}
        </div>

        {/* ACTIONS */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-stone-200">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied to Clipboard' : 'Copy Text Report'}
          </button>

          <div className="flex items-center gap-2">
            {onAttachToSubmission && (
              <button
                onClick={handleAttach}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
              >
                {attached ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                {attached ? 'Attached to Submission!' : 'Attach to Project Submission'}
              </button>
            )}

            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
