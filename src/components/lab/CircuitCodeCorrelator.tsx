import React from 'react';
import { CircuitCodeCorrelation } from '../../types';
import {
  CheckCircle2,
  AlertOctagon,
  HelpCircle,
  Zap,
  Code2,
  ArrowRightLeft,
  Check,
  AlertTriangle,
  Info,
  ShieldCheck,
} from 'lucide-react';

interface CircuitCodeCorrelatorProps {
  correlation: CircuitCodeCorrelation;
  onRefreshCorrelation: () => void;
  onNavigateToTab?: (tab: 'circuit' | 'code') => void;
}

export const CircuitCodeCorrelator: React.FC<CircuitCodeCorrelatorProps> = ({
  correlation,
  onRefreshCorrelation,
  onNavigateToTab,
}) => {
  return (
    <div className="space-y-6">
      {/* HEADER SUMMARY */}
      <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                  correlation.overallStatus === 'PASS'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : correlation.overallStatus === 'FAIL'
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {correlation.overallStatus === 'PASS' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {correlation.overallStatus === 'FAIL' && <AlertOctagon className="w-4 h-4 text-rose-600" />}
                {correlation.overallStatus === 'UNKNOWN' && <HelpCircle className="w-4 h-4 text-amber-600" />}
                <span>CORRELATION: {correlation.overallStatus}</span>
              </span>

              <span className="text-xs text-stone-600">
                <strong>{correlation.matchesCount}</strong> Matched •{' '}
                <strong className="text-stone-900">{correlation.mismatchesCount}</strong> Discrepancies
              </span>
            </div>

            <h3 className="text-base font-bold text-stone-900">
              Hardware Circuit ↔ Firmware Code Co-Validator
            </h3>
          </div>

          <button
            onClick={onRefreshCorrelation}
            className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Re-evaluate Mappings
          </button>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">{correlation.summary}</p>
      </div>

      {/* PIN COMPARISON TABLE */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-stone-500" />
            Pin Correlation Matrix
          </span>
          <span className="text-[11px] text-stone-500">
            Physical wire connections vs firmware code pin identifiers
          </span>
        </div>

        <div className="divide-y divide-stone-200">
          {correlation.correlations.length > 0 ? (
            correlation.correlations.map((item, idx) => (
              <div key={idx} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                {/* Pin Identifier & Status */}
                <div className="flex items-center gap-3 md:w-1/4">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0 ${
                      item.status === 'MATCH'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : item.status === 'MISMATCH'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : item.status === 'CIRCUIT_ONLY'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-blue-100 text-blue-800 border border-blue-300'
                    }`}
                  >
                    {item.status === 'MATCH' ? '✓' : item.status === 'MISMATCH' ? '✕' : '!'}
                  </div>
                  <div>
                    <strong className="text-stone-900 block font-mono">{item.pinIdentifier}</strong>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                        item.status === 'MATCH'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.status === 'MISMATCH'
                          ? 'bg-rose-50 text-rose-700'
                          : item.status === 'CIRCUIT_ONLY'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {item.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                {/* Circuit Wiring Side */}
                <div className="space-y-1 md:w-1/4 p-2 bg-stone-50 rounded-xl border border-stone-200">
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500" />
                    Physical Circuit Wire
                  </span>
                  {item.circuitConnection ? (
                    <div>
                      <div className="font-semibold text-stone-800">
                        {item.circuitConnection.pinName} ({item.circuitConnection.nodeName})
                      </div>
                      <div className="text-[10px] text-stone-500 truncate">
                        {item.circuitConnection.signalType}
                      </div>
                    </div>
                  ) : (
                    <span className="text-stone-400 italic">No jumper wire connected</span>
                  )}
                </div>

                {/* Firmware Code Side */}
                <div className="space-y-1 md:w-1/4 p-2 bg-stone-50 rounded-xl border border-stone-200">
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block flex items-center gap-1">
                    <Code2 className="w-3 h-3 text-blue-500" />
                    Firmware Code
                  </span>
                  {item.codeDeclaration ? (
                    <div>
                      <div className="font-semibold text-stone-800 font-mono">
                        {item.codeDeclaration.pinName} = {item.codeDeclaration.pinNumber}
                      </div>
                      <div className="text-[10px] text-stone-500">
                        Mode: {item.codeDeclaration.mode || 'Declared'}
                      </div>
                    </div>
                  ) : (
                    <span className="text-stone-400 italic">No code declaration</span>
                  )}
                </div>

                {/* Message & Advice */}
                <div className="md:w-1/4 text-stone-600 text-[11px] leading-snug">
                  {item.message}
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-xs text-stone-500">
              No active pin connections or code declarations to compare yet.
            </div>
          )}
        </div>
      </div>

      {/* QUICK CORRECTION TIPS */}
      <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 text-xs text-stone-700 space-y-2">
        <h4 className="font-bold text-stone-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-stone-600" />
          Why Co-Validation Matters in Embedded STEM Labs
        </h4>
        <p className="leading-relaxed">
          In physical electronics, microcontrollers execute instructions on specific hardware pin registers. If your C++ firmware instructs the timer to read Pin 12, but the physical jumper wire is plugged into Pin 7, the program will sample an open-circuit pin and fail to respond to sensor input. Co-validation ensures your digital twin and physical kit remain in sync.
        </p>
      </div>
    </div>
  );
};
