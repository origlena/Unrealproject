import React, { useState } from 'react';
import { StudentObservation } from '../../types';
import {
  BookOpen,
  Plus,
  Trash2,
  FileText,
  Clock,
  Sliders,
  CheckCircle2,
  Download,
} from 'lucide-react';

interface ObservationNotebookProps {
  observations: StudentObservation[];
  onAddObservation: (obs: StudentObservation) => void;
  onRemoveObservation: (id: string) => void;
  onClearAllObservations?: () => void;
}

export const ObservationNotebook: React.FC<ObservationNotebookProps> = ({
  observations,
  onAddObservation,
  onRemoveObservation,
  onClearAllObservations,
}) => {
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [trialNumber, setTrialNumber] = useState(observations.length + 1);
  const [inputParamString, setInputParamString] = useState('Distance: 35cm, Throttle: 80%, Battery: 7.4V');
  const [expectedOutput, setExpectedOutput] = useState('Vehicle navigates straight; obstacle distance measured at 35cm.');
  const [observedOutput, setObservedOutput] = useState('Obstacle detected at 34cm via HC-SR04, TT motors running at 204 PWM.');
  const [notes, setNotes] = useState('Echo pulse width ~2000µs. Sensor readings are stable within ±1cm error margin.');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newObs: StudentObservation = {
      id: `obs-${Date.now()}`,
      trialNumber: Number(trialNumber) || observations.length + 1,
      inputParameters: {
        'Recorded Configuration': inputParamString,
      },
      expectedOutput: expectedOutput.trim(),
      observedOutput: observedOutput.trim(),
      notes: notes.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    onAddObservation(newObs);
    setIsAddingNew(false);
    setTrialNumber(observations.length + 2);
  };

  return (
    <div className="space-y-6">
      {/* HEADER & ACTIONS */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-stone-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-stone-900 text-white">
            <BookOpen className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Engineering Journal
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-bold">
                {observations.length} Empirical Trials Logged
              </span>
            </div>
            <h3 className="text-sm font-bold text-stone-900">
              Student Laboratory Observation Notebook
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {observations.length > 0 && onClearAllObservations && (
            <button
              onClick={onClearAllObservations}
              className="px-3 py-2 text-stone-600 hover:text-red-600 hover:bg-red-50 rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-stone-200"
            >
              Clear Log
            </button>
          )}

          <button
            onClick={() => setIsAddingNew(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Log Manual Trial
          </button>
        </div>
      </div>

      {/* NEW ENTRY MODAL / DRAWER */}
      {isAddingNew && (
        <form onSubmit={handleSubmit} className="p-5 bg-stone-50 rounded-2xl border border-stone-200 shadow-xs space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-2">
              <FileText className="w-4 h-4 text-stone-600" />
              Log New Empirical Trial #{trialNumber}
            </h4>
            <button
              type="button"
              onClick={() => setIsAddingNew(false)}
              className="text-stone-400 hover:text-stone-700 text-xs"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Input Conditions / Stimulus
              </label>
              <input
                type="text"
                value={inputParamString}
                onChange={(e) => setInputParamString(e.target.value)}
                placeholder="e.g. Distance: 15cm, Battery: 7.4V"
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Hypothesis / Expected Behavior
              </label>
              <input
                type="text"
                value={expectedOutput}
                onChange={(e) => setExpectedOutput(e.target.value)}
                placeholder="e.g. Buzzer sounds, motors stop"
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Actual Observed Telemetry & Behavior
            </label>
            <textarea
              value={observedOutput}
              onChange={(e) => setObservedOutput(e.target.value)}
              rows={2}
              placeholder="e.g. Obstacle detected at 14.8cm, motor PWM dropped to 0, continuous piezo beep observed."
              className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Engineering Reflection / Error Analysis
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="e.g. Measurement accuracy was affected by angled acoustic target."
              className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddingNew(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Save Trial Entry
            </button>
          </div>
        </form>
      )}

      {/* OBSERVATIONS TABLE / LIST */}
      <div className="space-y-3">
        {observations.length > 0 ? (
          observations.map((obs) => (
            <div
              key={obs.id}
              className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-3 hover:border-stone-300 transition-colors"
            >
              <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-stone-900 text-white font-bold text-xs flex items-center justify-center">
                    {obs.trialNumber}
                  </span>
                  <span className="text-xs font-bold text-stone-900">
                    Trial #{obs.trialNumber} Log
                  </span>
                  <span className="text-[11px] text-stone-400 font-mono">
                    {obs.timestamp}
                  </span>
                </div>

                <button
                  onClick={() => onRemoveObservation(obs.id)}
                  className="text-stone-400 hover:text-red-600 p-1 transition-colors cursor-pointer"
                  title="Remove Trial"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Parameters Pills */}
              <div className="flex flex-wrap gap-2 text-xs">
                {Object.entries(obs.inputParameters).map(([k, v]) => (
                  <span
                    key={k}
                    className="px-2.5 py-1 bg-stone-50 border border-stone-200 rounded-lg text-stone-700"
                  >
                    <strong className="text-stone-900">{k}:</strong> {String(v)}
                  </span>
                ))}
              </div>

              {/* Expected vs Observed */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                    Expected Hypothesis
                  </span>
                  <p className="text-stone-800 leading-relaxed">{obs.expectedOutput}</p>
                </div>

                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                    Observed Measurement
                  </span>
                  <p className="text-stone-800 leading-relaxed">{obs.observedOutput}</p>
                </div>
              </div>

              {/* Reflection Notes */}
              {obs.notes && (
                <div className="text-xs text-stone-600 italic bg-stone-50/80 p-2.5 rounded-lg border border-stone-100">
                  <strong>Notes:</strong> {obs.notes}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="p-12 text-center bg-stone-50 rounded-2xl border border-stone-200 space-y-2">
            <BookOpen className="w-8 h-8 text-stone-400 mx-auto" />
            <h4 className="text-xs font-bold text-stone-700">No Experiment Trials Recorded Yet</h4>
            <p className="text-xs text-stone-500 max-w-sm mx-auto">
              Use the Experiment Simulator sliders and click "Record Trial to Notebook", or click "Log Manual Trial" above to record observations.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
