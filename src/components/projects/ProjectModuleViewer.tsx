import React, { useState } from 'react';
import { Project, ProjectModule } from '../../types';
import {
  CheckCircle2,
  Copy,
  Check,
  HelpCircle,
  Cpu,
  Layers,
  FileCode,
  Wrench,
  Activity,
  AlertTriangle,
  GraduationCap,
  FileText,
  ChevronRight,
  BookOpen,
} from 'lucide-react';
import { Badge } from '../common/Badge';

interface ProjectModuleViewerProps {
  project: Project;
}

export const ProjectModuleViewer: React.FC<ProjectModuleViewerProps> = ({ project }) => {
  const modules = project.modules || [];
  const [activeModuleIndex, setActiveModuleIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [revealedVivaAnswers, setRevealedVivaAnswers] = useState<Record<number, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});

  if (modules.length === 0) {
    return (
      <div className="bg-ori-bg border border-ori-border p-8 text-center">
        <BookOpen className="w-8 h-8 text-ori-muted mx-auto mb-2" />
        <h4 className="text-base font-bold text-ori-primary">Learning Guide in Preparation</h4>
        <p className="text-xs text-ori-muted mt-1">
          Detailed step-by-step modules, wiring diagrams, and code for this project are being authored.
        </p>
      </div>
    );
  }

  const activeModule: ProjectModule = modules[activeModuleIndex] || modules[0];

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const toggleViva = (index: number) => {
    setRevealedVivaAnswers((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const toggleStep = (stepKey: string) => {
    setCompletedSteps((prev) => ({
      ...prev,
      [stepKey]: !prev[stepKey],
    }));
  };

  const getModuleIcon = (type: string) => {
    switch (type) {
      case 'intro':
        return BookOpen;
      case 'components':
        return Cpu;
      case 'assembly':
        return Layers;
      case 'wiring':
        return Activity;
      case 'programming':
        return FileCode;
      case 'testing':
        return Wrench;
      case 'troubleshooting':
        return AlertTriangle;
      case 'viva':
        return GraduationCap;
      case 'docs':
        return FileText;
      default:
        return BookOpen;
    }
  };

  return (
    <div className="bg-white border border-ori-border shadow-xs overflow-hidden">
      {/* Mobile Module Selector */}
      <div className="lg:hidden p-4 border-b border-ori-border bg-ori-bg/70">
        <label className="block text-xs font-bold uppercase tracking-wider text-ori-muted mb-2">
          Jump to Module Step:
        </label>
        <select
          value={activeModuleIndex}
          onChange={(e) => setActiveModuleIndex(Number(e.target.value))}
          aria-label="Jump to Module Step"
          className="w-full px-3.5 py-2.5 border border-ori-border bg-white border border-ori-primary text-sm font-bold text-ori-primary focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
        >
          {modules.map((m, idx) => (
            <option key={m.id || idx} value={idx}>
              {idx + 1}. {m.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-130">
        {/* Sidebar Nav (Desktop) */}
        <div className="hidden lg:block lg:col-span-4 border-r border-ori-border bg-ori-bg/50 p-4">
          <div className="flex items-center justify-between px-2 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-ori-muted">
              Lab Modules ({modules.length})
            </span>
          </div>

          <div className="space-y-1.5">
            {modules.map((mod, idx) => {
              const Icon = getModuleIcon(mod.type);
              const isActive = activeModuleIndex === idx;
              return (
                <button
                  key={mod.id || idx}
                  type="button"
                  onClick={() => setActiveModuleIndex(idx)}
                  className={`w-full flex items-center justify-between p-3 border border-ori-border text-left text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-ori-accent text-white shadow-xs'
                      : 'text-ori-muted hover:bg-ori-bg/80 hover:text-ori-primary'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <div
                      className={`w-7 h-7 rounded-none flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-ori-accent-dark text-white' : 'bg-stone-200/70 text-ori-muted'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="truncate">
                      <p className="truncate font-bold">{mod.title}</p>
                      <p
                        className={`text-[10px] truncate ${
                          isActive ? 'text-emerald-100' : 'text-ori-muted'
                        }`}
                      >
                        Step {idx + 1}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-emerald-200' : 'text-ori-muted'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Module Content Area */}
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-ori-border mb-6">
              <div className="flex items-center gap-2">
                <Badge variant="emerald" size="sm">
                  Module {activeModuleIndex + 1} of {modules.length}
                </Badge>
                <span className="text-xs font-bold text-ori-muted uppercase tracking-wider">
                  {activeModule.type}
                </span>
              </div>
              {activeModuleIndex < modules.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveModuleIndex(activeModuleIndex + 1)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-ori-accent hover:text-ori-accent cursor-pointer"
                >
                  Next Module
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <h3 className="text-2xl font-display font-bold text-ori-primary mb-3 tracking-tight">
              {activeModule.title}
            </h3>

            {activeModule.summary && (
              <p className="text-sm text-ori-muted leading-relaxed mb-6 bg-ori-bg p-4 border border-ori-border/60">
                {activeModule.summary}
              </p>
            )}

            {/* Main Content */}
            {activeModule.content && (
              <div className="text-sm text-ori-muted leading-relaxed mb-8 whitespace-pre-line prose prose-stone max-w-none">
                {activeModule.content}
              </div>
            )}

            {/* Step-by-step checklist if available */}
            {activeModule.steps && activeModule.steps.length > 0 && (
              <div className="space-y-4 mb-8">
                <h4 className="text-sm font-bold uppercase tracking-wider text-ori-primary">
                  Step-by-Step Instructions
                </h4>
                <div className="space-y-3">
                  {activeModule.steps.map((step, sIdx) => {
                    const stepKey = `${activeModuleIndex}-${sIdx}`;
                    const isDone = completedSteps[stepKey];
                    return (
                      <div
                        key={sIdx}
                        onClick={() => toggleStep(stepKey)}
                        className={`p-4 border border-ori-border border transition-all cursor-pointer flex items-start gap-3.5 ${
                          isDone
                            ? 'bg-ori-accent/10/50 border-emerald-200'
                            : 'bg-white border-ori-border hover:border-ori-primary'
                        }`}
                      >
                        <button
                          type="button"
                          className="mt-0.5 shrink-0"
                          aria-label={`Mark step ${sIdx + 1} as completed`}
                        >
                          <CheckCircle2
                            className={`w-5 h-5 ${
                              isDone ? 'text-ori-accent fill-emerald-100' : 'text-ori-border'
                            }`}
                          />
                        </button>
                        <div className="flex-1">
                          <p
                            className={`text-sm font-bold ${
                              isDone ? 'text-emerald-950 line-through' : 'text-ori-primary'
                            }`}
                          >
                            {step.title}
                          </p>
                          <p className="text-xs text-ori-muted mt-1 leading-relaxed">
                            {step.instruction}
                          </p>
                          {step.tips && (
                            <div className="mt-2 text-xs text-amber-800 bg-ori-bg p-2 rounded-none border border-amber-200 inline-block">
                              <strong>Maker Tip:</strong> {step.tips}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Code snippet block if available */}
            {activeModule.codeSnippet && (
              <div className="mb-8 border border-ori-border overflow-hidden border border-stone-800 bg-stone-950 text-stone-200">
                <div className="flex items-center justify-between px-4 py-2.5 bg-ori-primary border-b border-stone-800">
                  <span className="text-xs font-mono text-ori-accent">
                    {activeModule.codeLanguage || 'C++ / Arduino Code'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(activeModule.codeSnippet!)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-xs font-bold bg-stone-800 hover:bg-stone-700 text-ori-border transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-ori-accent" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{activeModule.codeSnippet}</code>
                </pre>
              </div>
            )}

            {/* Viva / Exam Preparation Questions */}
            {activeModule.vivaQuestions && activeModule.vivaQuestions.length > 0 && (
              <div className="space-y-4 mb-8">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-600" />
                  <h4 className="text-sm font-bold uppercase tracking-wider text-ori-primary">
                    Viva & Conceptual Q&A
                  </h4>
                </div>
                <div className="space-y-3">
                  {activeModule.vivaQuestions.map((viva, vIdx) => {
                    const isRevealed = revealedVivaAnswers[vIdx];
                    return (
                      <div
                        key={vIdx}
                        className="p-4 border border-ori-border bg-ori-bg/50"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <p className="text-sm font-bold text-ori-primary">
                            Q{vIdx + 1}: {viva.question}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleViva(vIdx)}
                            className="text-xs font-bold text-ori-accent hover:text-ori-accent shrink-0 cursor-pointer"
                          >
                            {isRevealed ? 'Hide Answer' : 'Reveal Answer'}
                          </button>
                        </div>
                        {isRevealed && (
                          <div className="mt-3 pt-3 border-t border-ori-border text-xs text-ori-muted leading-relaxed bg-white p-3 rounded-none">
                            <span className="font-bold text-ori-accent block mb-1">
                              Answer:
                            </span>
                            {viva.answer}
                            {viva.concept && (
                              <span className="mt-2 block text-[11px] text-ori-muted">
                                <strong>Core Concept:</strong> {viva.concept}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Module Navigation Footer */}
          <div className="pt-6 border-t border-ori-border flex items-center justify-between">
            <button
              type="button"
              disabled={activeModuleIndex === 0}
              onClick={() => setActiveModuleIndex(activeModuleIndex - 1)}
              className="px-4 py-2 rounded-none text-xs font-bold text-ori-muted bg-ori-bg hover:bg-stone-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Previous Module
            </button>
            <span className="text-xs text-ori-muted">
              {activeModuleIndex + 1} of {modules.length}
            </span>
            <button
              type="button"
              disabled={activeModuleIndex === modules.length - 1}
              onClick={() => setActiveModuleIndex(activeModuleIndex + 1)}
              className="px-4 py-2 rounded-none text-xs font-bold text-white bg-ori-accent hover:bg-ori-accent-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next Module
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
