import React, { useState } from 'react';
import { CodeValidationResult, CodeLanguage } from '../../types';
import {
  Code2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Cpu,
  Layers,
  Sparkles,
  RefreshCw,
  Terminal,
  FileCode,
  ShieldCheck,
} from 'lucide-react';

interface CodeLabProps {
  code: string;
  language: CodeLanguage;
  validation: CodeValidationResult;
  onUpdateCode: (code: string) => void;
  onUpdateLanguage: (lang: CodeLanguage) => void;
  onValidateCode: () => void;
  onResetCode?: () => void;
}

export const CodeLab: React.FC<CodeLabProps> = ({
  code,
  language,
  validation,
  onUpdateCode,
  onUpdateLanguage,
  onValidateCode,
  onResetCode,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'editor' | 'analysis'>('editor');

  const lineCount = code.split('\n').length;

  return (
    <div className="space-y-6">
      {/* TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-stone-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-stone-100 rounded-xl border border-stone-200">
            <button
              onClick={() => onUpdateLanguage('cpp')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                language === 'cpp' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Arduino C++
            </button>
            <button
              onClick={() => onUpdateLanguage('python')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                language === 'python' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              MicroPython
            </button>
            <button
              onClick={() => onUpdateLanguage('pseudocode')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                language === 'pseudocode' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Pseudocode
            </button>
          </div>

          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
              validation.isValid
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {validation.isValid ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>FIRMWARE: {validation.isValid ? 'VALID' : 'SYNTAX ISSUES'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onResetCode && (
            <button
              onClick={onResetCode}
              title="Reset to project starter template"
              className="px-3 py-2 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-stone-200 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Code
            </button>
          )}

          <button
            onClick={onValidateCode}
            className="flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Verify Firmware
          </button>
        </div>
      </div>

      {/* SUB-TABS: EDITOR vs ANALYSIS */}
      <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
        <button
          onClick={() => setActiveSubTab('editor')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'editor'
              ? 'bg-stone-900 text-white'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <Code2 className="w-4 h-4" />
          Firmware Editor ({lineCount} Lines)
        </button>
        <button
          onClick={() => setActiveSubTab('analysis')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'analysis'
              ? 'bg-stone-900 text-white'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          I/O Pin & Timing Analysis ({validation.declaredPins.length} Pins)
        </button>
      </div>

      {/* EDITOR TAB */}
      {activeSubTab === 'editor' && (
        <div className="bg-stone-950 rounded-2xl border border-stone-800 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 bg-stone-900 border-b border-stone-800 text-stone-400 text-xs">
            <div className="flex items-center gap-2 font-mono">
              <FileCode className="w-4 h-4 text-emerald-400" />
              <span>firmware_main.{language === 'cpp' ? 'ino' : language === 'python' ? 'py' : 'txt'}</span>
            </div>
            <span className="text-[11px] text-stone-500 font-mono">UTF-8 • LF • 9600 BAUD</span>
          </div>

          <div className="p-4 flex font-mono text-xs">
            {/* Line Numbers */}
            <div className="select-none text-stone-600 pr-4 text-right border-r border-stone-850 space-y-1">
              {Array.from({ length: lineCount }).map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            {/* Monospace Code Textarea */}
            <textarea
              value={code}
              onChange={(e) => onUpdateCode(e.target.value)}
              spellCheck={false}
              className="w-full pl-4 bg-transparent text-emerald-300 focus:outline-hidden resize-none leading-relaxed font-mono text-xs min-h-[480px]"
            />
          </div>
        </div>
      )}

      {/* STATIC ANALYSIS TAB */}
      {activeSubTab === 'analysis' && (
        <div className="space-y-6">
          {/* Syntax Errors if any */}
          {validation.syntaxErrors.length > 0 && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-2">
              <div className="font-bold flex items-center gap-2 text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                Firmware Syntax Issues Detected
              </div>
              <ul className="list-disc list-inside space-y-1 text-rose-700">
                {validation.syntaxErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* I/O Pin Schedule Extracted from Code */}
          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-stone-600" />
                Extracted Hardware I/O Pins in Code
              </h4>
              <span className="text-[11px] text-stone-500">
                Identified via #define and pinMode() analysis
              </span>
            </div>

            {validation.declaredPins.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {validation.declaredPins.map((pin, i) => (
                  <div
                    key={i}
                    className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <strong className="text-stone-900">{pin.pinName}</strong>
                      <span className="bg-stone-200 text-stone-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                        Pin #{pin.pinNumber}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      Configured Mode:{' '}
                      <span className="font-bold text-stone-800">
                        {pin.mode || 'UNSPECIFIED'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500 italic">
                No pins currently declared in firmware. Add #define PIN_... or pinMode() statements.
              </p>
            )}
          </div>

          {/* Real-time Timing & Non-blocking Execution */}
          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-stone-600" />
              Real-Time Timing & Responsiveness Audit
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                <span className="text-[11px] text-stone-500 block font-semibold">
                  Blocking Delay Analysis:
                </span>
                <div className="font-bold text-stone-800">
                  {validation.timingAnalysis.hasBlockingDelay
                    ? `Contains delay() (Longest: ${validation.timingAnalysis.longestDelayMs}ms)`
                    : 'Zero blocking delay() calls detected'}
                </div>
              </div>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                <span className="text-[11px] text-stone-500 block font-semibold">
                  Non-blocking Timer:
                </span>
                <div className="font-bold text-stone-800">
                  {validation.timingAnalysis.usesMillis
                    ? 'Active millis() non-blocking timer used'
                    : 'millis() not detected'}
                </div>
              </div>
            </div>

            {validation.recommendations.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                <span className="font-bold block">Engineering Advice:</span>
                {validation.recommendations.map((rec, i) => (
                  <p key={i}>{rec}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
