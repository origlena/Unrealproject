import React from 'react';
import { LabComponentSpec } from '../../types';
import {
  X,
  Cpu,
  Zap,
  AlertTriangle,
  Lightbulb,
  Layers,
  Activity,
  ShieldAlert,
} from 'lucide-react';

interface ComponentInspectorModalProps {
  spec: LabComponentSpec | null;
  onClose: () => void;
}

export const ComponentInspectorModal: React.FC<ComponentInspectorModalProps> = ({ spec, onClose }) => {
  if (!spec) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-stone-100 text-stone-800 border border-stone-200">
              <Cpu className="w-6 h-6 text-stone-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-wider uppercase text-stone-500 bg-stone-100 px-2 py-0.5 rounded-md">
                  {spec.category}
                </span>
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {spec.recommendedVoltage}
                </span>
              </div>
              <h3 className="text-lg font-bold text-stone-900 mt-1">{spec.name}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Description */}
        <p className="text-xs text-stone-600 leading-relaxed">{spec.description}</p>

        {/* Electrical Specifications */}
        <div className="grid grid-cols-2 gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs">
          <div>
            <span className="text-[11px] text-stone-500 font-semibold block">Operating Voltage:</span>
            <span className="font-bold text-stone-800">{spec.operatingVoltage}</span>
          </div>
          <div>
            <span className="text-[11px] text-stone-500 font-semibold block">Max Current Draw:</span>
            <span className="font-bold text-stone-800">{spec.maxCurrentDraw}</span>
          </div>
        </div>

        {/* Pinout Schedule */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-stone-500" />
            Hardware Pinout Schedule ({spec.pins.length} Pins)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {spec.pins.map((pin) => (
              <div
                key={pin.id}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-50 border border-stone-200 text-xs"
              >
                <div>
                  <span className="font-bold text-stone-800 block">{pin.name}</span>
                  <span className="text-[10px] text-stone-500">{pin.description || pin.type}</span>
                </div>
                <div className="text-right">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                      pin.type === 'power_vcc'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : pin.type === 'ground'
                        ? 'bg-stone-800 text-white'
                        : pin.isPWM
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    {pin.voltageRating || pin.type}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Failure Modes */}
        {spec.failureModes.length > 0 && (
          <div className="space-y-2 p-3 bg-amber-50 rounded-xl border border-amber-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Known Failure Modes & Hazards
            </h4>
            <ul className="space-y-1 text-xs text-amber-800 list-disc list-inside">
              {spec.failureModes.map((fm, i) => (
                <li key={i} className="leading-snug">
                  {fm}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Pro Tips */}
        {spec.tips.length > 0 && (
          <div className="space-y-2 p-3 bg-blue-50 rounded-xl border border-blue-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-blue-600" />
              Laboratory Engineering Tips
            </h4>
            <ul className="space-y-1 text-xs text-blue-800 list-disc list-inside">
              {spec.tips.map((tip, i) => (
                <li key={i} className="leading-snug">
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Close Datasheet
          </button>
        </div>
      </div>
    </div>
  );
};
