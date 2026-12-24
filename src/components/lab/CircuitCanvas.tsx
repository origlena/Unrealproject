import React, { useState } from 'react';
import {
  LabCircuitNode,
  LabCircuitWire,
  CircuitValidationResult,
  LabComponentSpec,
  LabPin,
} from '../../types';
import { STANDARD_STEM_COMPONENTS } from '../../services/digitalLabService';
import { ComponentInspectorModal } from './ComponentInspectorModal';
import {
  Plus,
  Trash2,
  AlertOctagon,
  CheckCircle2,
  HelpCircle,
  Info,
  Layers,
  Cpu,
  Zap,
  Activity,
  Maximize2,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface CircuitCanvasProps {
  nodes: LabCircuitNode[];
  wires: LabCircuitWire[];
  validation: CircuitValidationResult;
  onUpdateNodes: (newNodes: LabCircuitNode[]) => void;
  onUpdateWires: (newWires: LabCircuitWire[]) => void;
  onRunValidation: () => void;
  onResetCircuit?: () => void;
}

const WIRE_COLORS = [
  { label: '5V VCC Power', hex: '#ef4444', textClass: 'text-red-600' },
  { label: 'Common GND', hex: '#1c1917', textClass: 'text-stone-900' },
  { label: 'Digital Signal', hex: '#10b981', textClass: 'text-emerald-600' },
  { label: 'Analog / PWM', hex: '#f59e0b', textClass: 'text-amber-600' },
  { label: 'I2C / SPI Bus', hex: '#3b82f6', textClass: 'text-blue-600' },
];

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({
  nodes,
  wires,
  validation,
  onUpdateNodes,
  onUpdateWires,
  onRunValidation,
  onResetCircuit,
}) => {
  // Wiring connection state: selected source pin
  const [activeSourcePin, setActiveSourcePin] = useState<{
    nodeId: string;
    pinId: string;
    pinName: string;
    nodeName: string;
  } | null>(null);

  const [selectedWireColor, setSelectedWireColor] = useState<string>('#ef4444');
  const [isAddComponentOpen, setIsAddComponentOpen] = useState(false);
  const [inspectingSpec, setInspectingSpec] = useState<LabComponentSpec | null>(null);
  const [showDiagnosticsDetails, setShowDiagnosticsDetails] = useState(false);

  // Pin Click Handler: First click chooses source, second click chooses destination
  const handlePinClick = (node: LabCircuitNode, pin: LabPin) => {
    if (!activeSourcePin) {
      // First click: select as start of jumper wire
      setActiveSourcePin({
        nodeId: node.id,
        pinId: pin.id,
        pinName: pin.name,
        nodeName: node.name,
      });
      // Suggest intelligent default wire color based on pin type
      if (pin.type === 'power_vcc') setSelectedWireColor('#ef4444');
      else if (pin.type === 'ground') setSelectedWireColor('#1c1917');
      else if (pin.isPWM) setSelectedWireColor('#f59e0b');
      else if (pin.type.includes('i2c')) setSelectedWireColor('#3b82f6');
      else setSelectedWireColor('#10b981');
    } else {
      // Second click: create connection if different pin
      if (activeSourcePin.nodeId === node.id && activeSourcePin.pinId === pin.id) {
        // Cancel if clicked same pin
        setActiveSourcePin(null);
        return;
      }

      const newWire: LabCircuitWire = {
        id: `wire-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        fromNodeId: activeSourcePin.nodeId,
        fromPinId: activeSourcePin.pinId,
        toNodeId: node.id,
        toPinId: pin.id,
        wireColor: selectedWireColor,
        signalType: `${activeSourcePin.pinName} ↔ ${pin.name}`,
        voltage: pin.voltageRating || '5.0V',
      };

      const updatedWires = [...wires, newWire];
      onUpdateWires(updatedWires);
      setActiveSourcePin(null);
    }
  };

  // Remove a wire
  const handleRemoveWire = (wireId: string) => {
    const filtered = wires.filter((w) => w.id !== wireId);
    onUpdateWires(filtered);
  };

  // Add a component from catalog
  const handleAddComponent = (spec: LabComponentSpec) => {
    const countExisting = nodes.filter((n) => n.componentId === spec.id).length;
    const newNodeId = `node-${spec.id}-${countExisting + 1}`;

    const newNode: LabCircuitNode = {
      id: newNodeId,
      componentId: spec.id,
      name: `${spec.name} #${countExisting + 1}`,
      category: spec.category,
      x: 480,
      y: 80 + nodes.length * 90,
      pins: [...spec.pins],
      operatingVoltage: spec.operatingVoltage,
    };

    onUpdateNodes([...nodes, newNode]);
    setIsAddComponentOpen(false);
  };

  // Remove a component
  const handleRemoveComponent = (nodeId: string) => {
    // Cannot delete primary microcontroller
    const node = nodes.find((n) => n.id === nodeId);
    if (node?.category === 'mcu') return;

    const filteredNodes = nodes.filter((n) => n.id !== nodeId);
    const filteredWires = wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId);
    onUpdateNodes(filteredNodes);
    onUpdateWires(filteredWires);
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP STATUS & CONTROLS TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-stone-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
              validation.overallStatus === 'PASS'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : validation.overallStatus === 'FAIL'
                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {validation.overallStatus === 'PASS' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            {validation.overallStatus === 'FAIL' && <AlertOctagon className="w-4 h-4 text-rose-600" />}
            {validation.overallStatus === 'UNKNOWN' && <HelpCircle className="w-4 h-4 text-amber-600" />}
            <span>CIRCUIT STATUS: {validation.overallStatus}</span>
          </div>

          <div className="text-xs text-stone-600 font-medium">
            Integrity Score: <strong className="text-stone-900">{validation.score}%</strong>
          </div>

          <button
            onClick={() => setShowDiagnosticsDetails(!showDiagnosticsDetails)}
            className="flex items-center gap-1 text-xs text-stone-600 hover:text-stone-900 font-semibold cursor-pointer underline underline-offset-2"
          >
            {showDiagnosticsDetails ? 'Hide Diagnostics' : 'View Diagnostics'}
            {showDiagnosticsDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Wire Color Selector */}
          <div className="flex items-center gap-1 bg-stone-50 p-1 rounded-xl border border-stone-200">
            <span className="text-[11px] font-semibold text-stone-500 px-2">Wire:</span>
            {WIRE_COLORS.map((c) => (
              <button
                key={c.hex}
                title={c.label}
                onClick={() => setSelectedWireColor(c.hex)}
                className={`w-6 h-6 rounded-lg transition-transform cursor-pointer border ${
                  selectedWireColor === c.hex
                    ? 'ring-2 ring-stone-900 scale-110'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <button
            onClick={() => setIsAddComponentOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Component
          </button>

          {onResetCircuit && (
            <button
              onClick={onResetCircuit}
              title="Reset to recommended wiring"
              className="p-2 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer border border-stone-200"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. DIAGNOSTICS ACCORDION */}
      {showDiagnosticsDetails && (
        <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-2">
              <Activity className="w-4 h-4 text-stone-600" />
              Automated Physical Circuit Diagnostics
            </h4>
            <span className="text-[11px] text-stone-500">Evaluated deterministically via electrical rules</span>
          </div>

          {/* Issues List */}
          {validation.issues.length > 0 ? (
            <div className="space-y-2">
              {validation.issues.map((issue, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-3 ${
                    issue.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : issue.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-blue-50 border-blue-200 text-blue-900'
                  }`}
                >
                  <AlertOctagon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="font-bold">{issue.title}</div>
                    <div>{issue.message}</div>
                    {issue.fixSuggestion && (
                      <div className="text-[11px] opacity-90 font-medium">
                        💡 <strong>Remedy:</strong> {issue.fixSuggestion}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>All electrical integrity and safety checks passed with zero short circuits or floating grounds.</span>
            </div>
          )}

          {/* Rules Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            {validation.rules.map((rule) => (
              <div
                key={rule.ruleId}
                className="p-2.5 bg-white rounded-xl border border-stone-200 text-xs flex items-center justify-between"
              >
                <div>
                  <span className="font-semibold text-stone-800 block">{rule.name}</span>
                  <span className="text-[10px] text-stone-500">{rule.description}</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    rule.status === 'PASS'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : rule.status === 'FAIL'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {rule.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. PIN WIRING BANNER NOTIFICATION */}
      {activeSourcePin && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-600" />
            <span>
              Selected Pin: <strong>{activeSourcePin.nodeName}</strong> [{activeSourcePin.pinName}]. Click target pin on another module to complete jumper wire connection.
            </span>
          </div>
          <button
            onClick={() => setActiveSourcePin(null)}
            className="px-2.5 py-1 bg-blue-200 hover:bg-blue-300 text-blue-900 rounded-lg font-bold text-[11px] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* 4. WORKBENCH CANVAS */}
      <div className="p-6 bg-stone-900 rounded-3xl border border-stone-800 shadow-xl overflow-x-auto min-h-[560px] relative">
        <div className="flex items-center justify-between mb-4 text-stone-400 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="font-bold text-stone-200 uppercase tracking-wider">
              Interactive Digital STEM Workbench
            </span>
            <span>({nodes.length} Components, {wires.length} Wires)</span>
          </div>
          <span className="text-[11px] text-stone-500 hidden sm:inline">
            Click any pin to start drawing a jumper wire.
          </span>
        </div>

        {/* Nodes Layout Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          {/* Microcontroller Node (Left Column) */}
          {nodes
            .filter((n) => n.category === 'mcu')
            .map((mcu) => (
              <div
                key={mcu.id}
                className="bg-stone-950/90 border border-emerald-500/40 rounded-2xl p-5 shadow-2xl space-y-4"
              >
                <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-800">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-stone-100">{mcu.name}</h4>
                      <span className="text-[10px] text-emerald-400 font-mono">
                        MASTER CONTROLLER BOARD
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setInspectingSpec(STANDARD_STEM_COMPONENTS.find((c) => c.id === mcu.componentId) || null)}
                    className="text-[11px] text-stone-400 hover:text-white font-semibold underline cursor-pointer"
                  >
                    Specs
                  </button>
                </div>

                {/* MCU Pinout Columns */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {/* Power & Analog Headers */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
                      Power & Analog
                    </span>
                    {mcu.pins
                      .filter((p) => p.type === 'power_vcc' || p.type === 'ground' || p.type === 'analog_in')
                      .map((pin) => {
                        const isSelected = activeSourcePin?.nodeId === mcu.id && activeSourcePin.pinId === pin.id;
                        const wireCount = wires.filter(
                          (w) =>
                            (w.fromNodeId === mcu.id && w.fromPinId === pin.id) ||
                            (w.toNodeId === mcu.id && w.toPinId === pin.id)
                        ).length;

                        return (
                          <button
                            key={pin.id}
                            onClick={() => handlePinClick(mcu, pin)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-mono text-[11px] transition-all cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-400 ring-2 ring-blue-300'
                                : wireCount > 0
                                ? 'bg-stone-900 text-emerald-300 border-emerald-800 hover:bg-stone-800'
                                : 'bg-stone-900/60 text-stone-300 border-stone-800 hover:bg-stone-800'
                            }`}
                          >
                            <span className="font-bold">{pin.name}</span>
                            <span
                              className={`text-[9px] px-1 rounded ${
                                pin.type === 'power_vcc'
                                  ? 'text-red-400'
                                  : pin.type === 'ground'
                                  ? 'text-stone-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {pin.voltageRating}
                            </span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Digital & PWM Headers */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
                      Digital I/O & PWM
                    </span>
                    {mcu.pins
                      .filter((p) => p.type === 'digital_io' || p.type === 'pwm_out' || p.type.includes('i2c'))
                      .map((pin) => {
                        const isSelected = activeSourcePin?.nodeId === mcu.id && activeSourcePin.pinId === pin.id;
                        const wireCount = wires.filter(
                          (w) =>
                            (w.fromNodeId === mcu.id && w.fromPinId === pin.id) ||
                            (w.toNodeId === mcu.id && w.toPinId === pin.id)
                        ).length;

                        return (
                          <button
                            key={pin.id}
                            onClick={() => handlePinClick(mcu, pin)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-mono text-[11px] transition-all cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-400 ring-2 ring-blue-300'
                                : wireCount > 0
                                ? 'bg-stone-900 text-emerald-300 border-emerald-800 hover:bg-stone-800'
                                : 'bg-stone-900/60 text-stone-300 border-stone-800 hover:bg-stone-800'
                            }`}
                          >
                            <span className="font-bold">{pin.name}</span>
                            {pin.isPWM && (
                              <span className="text-[9px] text-amber-400">PWM</span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            ))}

          {/* Peripherals Column (Right Column) */}
          <div className="space-y-4">
            {nodes
              .filter((n) => n.category !== 'mcu')
              .map((node) => (
                <div
                  key={node.id}
                  className="bg-stone-950/80 border border-stone-800 hover:border-stone-700 rounded-2xl p-4 shadow-xl space-y-3 transition-colors"
                >
                  <div className="flex items-center justify-between border-b border-stone-850 pb-2">
                    <div>
                      <h4 className="text-xs font-bold text-stone-200">{node.name}</h4>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider">
                        {node.category} • {node.operatingVoltage || '5V DC'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setInspectingSpec(STANDARD_STEM_COMPONENTS.find((c) => c.id === node.componentId) || null)
                        }
                        className="text-[10px] text-stone-400 hover:text-white font-semibold underline cursor-pointer"
                      >
                        Datasheet
                      </button>
                      <button
                        onClick={() => handleRemoveComponent(node.id)}
                        className="text-stone-500 hover:text-red-400 p-1 rounded-md transition-colors cursor-pointer"
                        title="Remove Component"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Component Pins */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {node.pins.map((pin) => {
                      const isSelected = activeSourcePin?.nodeId === node.id && activeSourcePin.pinId === pin.id;
                      const wireCount = wires.filter(
                        (w) =>
                          (w.fromNodeId === node.id && w.fromPinId === pin.id) ||
                          (w.toNodeId === node.id && w.toPinId === pin.id)
                      ).length;

                      return (
                        <button
                          key={pin.id}
                          onClick={() => handlePinClick(node, pin)}
                          className={`flex flex-col items-center justify-center p-2 rounded-xl text-center font-mono text-[11px] transition-all cursor-pointer border ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-400 ring-2 ring-blue-300'
                              : wireCount > 0
                              ? 'bg-stone-900 text-emerald-300 border-emerald-800 hover:bg-stone-800'
                              : 'bg-stone-900/60 text-stone-300 border-stone-800 hover:bg-stone-800'
                          }`}
                        >
                          <span className="font-bold">{pin.name}</span>
                          <span
                            className={`text-[9px] mt-0.5 ${
                              pin.type === 'power_vcc'
                                ? 'text-red-400'
                                : pin.type === 'ground'
                                ? 'text-stone-400'
                                : 'text-blue-400'
                            }`}
                          >
                            {pin.type === 'power_vcc' ? 'VCC' : pin.type === 'ground' ? 'GND' : 'SIG'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* JUMPER WIRE MATRIX TABLE */}
        <div className="mt-8 pt-6 border-t border-stone-800">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-bold text-stone-300 uppercase tracking-wider flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Active Jumper Wire Routing Schedule ({wires.length} Connections)
            </span>
            <span className="text-[11px] text-stone-500">Click trash icon to disconnect wire</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
            {wires.map((wire) => {
              const fromNode = nodes.find((n) => n.id === wire.fromNodeId);
              const toNode = nodes.find((n) => n.id === wire.toNodeId);
              const fromPin = fromNode?.pins.find((p) => p.id === wire.fromPinId);
              const toPin = toNode?.pins.find((p) => p.id === wire.toPinId);

              return (
                <div
                  key={wire.id}
                  className="flex items-center justify-between p-2.5 bg-stone-950/70 border border-stone-800 rounded-xl text-xs text-stone-300"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-stone-600"
                      style={{ backgroundColor: wire.wireColor }}
                    />
                    <div className="truncate">
                      <div className="font-bold text-stone-100 truncate">
                        {fromPin?.name} ↔ {toPin?.name}
                      </div>
                      <div className="text-[10px] text-stone-500 truncate">
                        {fromNode?.name} to {toNode?.name}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleRemoveWire(wire.id)}
                    className="p-1 text-stone-500 hover:text-red-400 transition-colors cursor-pointer"
                    title="Disconnect Wire"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. ADD COMPONENT MODAL */}
      {isAddComponentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-stone-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-stone-700" />
                Add STEM Hardware Component
              </h3>
              <button
                onClick={() => setIsAddComponentOpen(false)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STANDARD_STEM_COMPONENTS.filter((c) => c.category !== 'mcu').map((spec) => (
                <div
                  key={spec.id}
                  className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2 flex flex-col justify-between hover:border-stone-400 transition-colors"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      {spec.category}
                    </span>
                    <h4 className="text-xs font-bold text-stone-900 leading-snug">{spec.name}</h4>
                    <p className="text-[11px] text-stone-600 line-clamp-2 mt-1">{spec.description}</p>
                  </div>

                  <button
                    onClick={() => handleAddComponent(spec)}
                    className="w-full py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    Insert to Bench
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. COMPONENT INSPECTOR MODAL */}
      <ComponentInspectorModal
        spec={inspectingSpec}
        onClose={() => setInspectingSpec(null)}
      />
    </div>
  );
};
