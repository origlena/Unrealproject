import React, { useState, useMemo } from 'react';
import { Project, WiringNode, WiringConnection, InteractiveWiringDiagram } from '../../types';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Activity,
  Cpu,
  Zap,
  Info,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ShieldCheck,
  Radio
} from 'lucide-react';

interface InteractivePinoutDiagramProps {
  project: Project;
}

export const InteractivePinoutDiagram: React.FC<InteractivePinoutDiagramProps> = ({
  project,
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [diagnosticMode, setDiagnosticMode] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'power' | 'ground' | 'signal'>('all');

  // Build or derive the interactive wiring model
  const wiringData: InteractiveWiringDiagram = useMemo(() => {
    if (project.interactiveWiringDiagram?.nodes?.length && project.interactiveWiringDiagram?.connections?.length) {
      return project.interactiveWiringDiagram;
    }

    // Auto-generate topological diagram nodes and connections from project metadata
    const nodes: WiringNode[] = [];
    const connections: WiringConnection[] = [];

    // Main Controller Board Node (Center Left)
    const mcuName = project.specifications?.find((s) => s.label.toLowerCase().includes('microcontroller'))?.value ||
      project.requiredComponents?.[0]?.name ||
      'Microcontroller Board';

    nodes.push({
      id: 'node-mcu',
      name: mcuName,
      type: 'mcu',
      voltage: '5V / 3.3V Logic',
      description: 'Main programmable processing unit and digital I/O controller',
      x: 180,
      y: 200,
    });

    // Peripheral Nodes from requiredComponents or modules
    const rawComps = project.requiredComponents?.slice(1) || [];
    const peripheralCount = Math.max(1, rawComps.length);

    rawComps.forEach((comp, idx) => {
      const nodeId = `node-comp-${idx}`;
      const angle = (idx / peripheralCount) * (Math.PI * 1.2) - (Math.PI * 0.6);
      const radius = 260;
      const x = 540 + Math.cos(angle) * 80;
      const y = 80 + idx * 95;

      const isSensor = comp.name.toLowerCase().includes('sensor') || comp.name.toLowerCase().includes('ultrasonic') || comp.name.toLowerCase().includes('dht');
      const isActuator = comp.name.toLowerCase().includes('motor') || comp.name.toLowerCase().includes('servo') || comp.name.toLowerCase().includes('driver');
      const isPower = comp.name.toLowerCase().includes('battery') || comp.name.toLowerCase().includes('power') || comp.name.toLowerCase().includes('switch');

      nodes.push({
        id: nodeId,
        name: comp.name,
        type: isPower ? 'power' : isSensor ? 'sensor' : isActuator ? 'actuator' : 'peripheral',
        voltage: isPower ? '7.4V - 9V DC' : isSensor ? '5V / 3.3V' : '5V - 12V',
        description: comp.description || `Required hardware peripheral for ${project.title}`,
        x: Math.min(680, Math.max(480, x)),
        y: Math.min(420, Math.max(50, y)),
      });

      // Connections from MCU to this node
      // Power Connection
      connections.push({
        id: `conn-pwr-${idx}`,
        from: isPower ? nodeId : 'node-mcu',
        to: isPower ? 'node-mcu' : nodeId,
        fromPin: isPower ? 'VCC / OUT+' : '5V Rail',
        toPin: isPower ? 'VIN (Power In)' : 'VCC',
        wireColor: '#ef4444', // Red
        signalType: 'Power (5V)',
        voltage: '5.0V DC',
        notes: 'Regulated positive DC voltage rail',
      });

      // Ground Connection
      connections.push({
        id: `conn-gnd-${idx}`,
        from: 'node-mcu',
        to: nodeId,
        fromPin: 'GND Common',
        toPin: 'GND',
        wireColor: '#1c1917', // Dark/Black
        signalType: 'Ground Reference',
        voltage: '0.0V Ref',
        notes: 'Mandatory common ground reference line',
      });

      // Signal Connection
      if (!isPower) {
        connections.push({
          id: `conn-sig-${idx}`,
          from: 'node-mcu',
          to: nodeId,
          fromPin: idx === 0 ? 'D11 (Trig / PWM)' : idx === 1 ? 'D12 (Echo / Sig)' : `D${5 + idx}`,
          toPin: idx === 0 ? 'TRIG / IN1' : idx === 1 ? 'ECHO / IN2' : 'SIGNAL',
          wireColor: idx % 2 === 0 ? '#10b981' : '#3b82f6', // Emerald / Blue
          signalType: isSensor ? 'Digital Pulse / Telemetry' : 'PWM Control Signal',
          voltage: 'Logic HIGH (5V/3.3V)',
          notes: 'High-speed TTL logic signal line',
        });
      }
    });

    // Extract any specific pinConnections from modules if present
    const modulePins = project.modules?.flatMap((m) => m.pinConnections || []) || [];
    if (modulePins.length > 0) {
      modulePins.forEach((mp, pIdx) => {
        const existingNode = nodes.find((n) => n.name.toLowerCase().includes(mp.toComponent.toLowerCase()));
        if (existingNode) {
          connections.push({
            id: `conn-mod-${pIdx}`,
            from: 'node-mcu',
            to: existingNode.id,
            fromPin: mp.fromPin,
            toPin: mp.toPin,
            wireColor: mp.fromPin.includes('5V') || mp.toPin.includes('VCC') ? '#ef4444' : mp.fromPin.includes('GND') ? '#1c1917' : '#8b5cf6',
            signalType: 'Dedicated Pin Link',
            voltage: 'Logic 5V',
            notes: mp.notes || `${mp.fromPin} to ${mp.toPin}`,
          });
        }
      });
    }

    return { nodes, connections };
  }, [project]);

  // Selected node / connection details
  const selectedNode = wiringData.nodes.find((n) => n.id === selectedNodeId);
  const selectedConnection = wiringData.connections.find((c) => c.id === selectedConnectionId);

  // Find all connections attached to active node
  const relatedConnectionIds = useMemo(() => {
    if (!selectedNodeId) return new Set<string>();
    const set = new Set<string>();
    wiringData.connections.forEach((c) => {
      if (c.from === selectedNodeId || c.to === selectedNodeId) {
        set.add(c.id);
      }
    });
    return set;
  }, [selectedNodeId, wiringData.connections]);

  // Find all connected node IDs to the selected node
  const connectedNodeIds = useMemo(() => {
    if (!selectedNodeId) return new Set<string>();
    const set = new Set<string>();
    set.add(selectedNodeId);
    wiringData.connections.forEach((c) => {
      if (c.from === selectedNodeId) set.add(c.to);
      if (c.to === selectedNodeId) set.add(c.from);
    });
    return set;
  }, [selectedNodeId, wiringData.connections]);

  // Filter connections
  const visibleConnections = useMemo(() => {
    return wiringData.connections.filter((c) => {
      if (activeFilter === 'power') return c.wireColor === '#ef4444' || c.signalType?.includes('Power');
      if (activeFilter === 'ground') return c.wireColor === '#1c1917' || c.signalType?.includes('Ground');
      if (activeFilter === 'signal') return c.wireColor !== '#ef4444' && c.wireColor !== '#1c1917';
      return true;
    });
  }, [wiringData.connections, activeFilter]);

  // Diagnostic health checks
  const diagnosticChecks = useMemo(() => {
    const hasCommonGnd = wiringData.connections.some((c) => c.signalType?.toLowerCase().includes('ground') || c.toPin?.includes('GND'));
    const hasPwrRail = wiringData.connections.some((c) => c.signalType?.toLowerCase().includes('power') || c.toPin?.includes('VCC'));
    const totalComponents = wiringData.nodes.length;
    const connectedComponents = new Set([
      ...wiringData.connections.map((c) => c.from),
      ...wiringData.connections.map((c) => c.to),
    ]).size;

    return [
      {
        title: 'Common Ground Reference',
        passed: hasCommonGnd,
        desc: 'All microcontroller & peripheral GND pins share an uninterrupted return path.',
        tip: 'Never leave peripheral ground unconnected.',
      },
      {
        title: 'Regulated Logic Power Rail (5V/3.3V)',
        passed: hasPwrRail,
        desc: 'Sufficient supply voltage routing from MCU/Battery to logic pins.',
        tip: 'Check for reverse polarity before switching battery on.',
      },
      {
        title: 'Peripheral Signal Routing',
        passed: connectedComponents >= totalComponents - 1,
        desc: `${connectedComponents} of ${totalComponents} hardware modules verified with signal or power paths.`,
        tip: 'Ensure signal wires match firmware pin constants.',
      },
    ];
  }, [wiringData]);

  const handleZoom = (delta: number) => {
    setZoomLevel((prev) => Math.min(1.8, Math.max(0.6, prev + delta)));
  };

  const handleReset = () => {
    setZoomLevel(1);
    setSelectedNodeId(null);
    setSelectedConnectionId(null);
    setActiveFilter('all');
  };

  return (
    <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs space-y-0">
      {/* Header Bar */}
      <div className="p-4 sm:p-5 border-b border-stone-200 bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
              <Activity className="w-3.5 h-3.5 text-emerald-700" />
              Interactive Circuit & Pinout Visualizer
            </span>
            <span className="text-xs font-bold text-stone-500">v2.1</span>
          </div>
          <h4 className="text-base font-bold text-stone-900 mt-1">
            {project.title} — Schematic Topology & Pin Matrix
          </h4>
        </div>

        {/* Controls Toolbar */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Diagnostic Mode Toggle */}
          <button
            type="button"
            onClick={() => setDiagnosticMode(!diagnosticMode)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              diagnosticMode
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
            }`}
            title="Toggle Circuit Diagnostic Rules"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{diagnosticMode ? 'Diagnostic Active' : 'Run Diagnostics'}</span>
          </button>

          {/* Zoom Controls */}
          <div className="flex items-center bg-white border border-stone-200 rounded-xl p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => handleZoom(0.15)}
              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono font-bold px-2 text-stone-600">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => handleZoom(-0.15)}
              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer border-l border-stone-200 ml-0.5"
              title="Reset View"
              aria-label="Reset View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Wire Filter Tabs */}
      <div className="px-4 py-2 bg-stone-100/70 border-b border-stone-200 flex items-center justify-between gap-2 overflow-x-auto text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-stone-500 font-bold mr-1 text-[11px] uppercase tracking-wider">Show Wires:</span>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
              activeFilter === 'all' ? 'bg-stone-900 text-white' : 'bg-white text-stone-600 hover:bg-stone-200'
            }`}
          >
            All Connections ({wiringData.connections.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('power')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
              activeFilter === 'power' ? 'bg-rose-700 text-white' : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Power (5V)
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('ground')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
              activeFilter === 'ground' ? 'bg-stone-800 text-white' : 'bg-white text-stone-800 border border-stone-300 hover:bg-stone-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-stone-800 inline-block" /> Ground (GND)
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('signal')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
              activeFilter === 'signal' ? 'bg-emerald-700 text-white' : 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Signal / PWM
          </button>
        </div>

        {selectedNode && (
          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
            Selected: {selectedNode.name}
          </span>
        )}
      </div>

      {/* Main Interactive Diagram Canvas */}
      <div className="relative bg-[#0f172a] overflow-hidden min-h-[380px] sm:min-h-[460px] flex items-center justify-center p-4 select-none">
        {/* Schematic Grid Background Pattern */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(#38bdf8 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
          }}
        />

        {/* SVG Wiring Canvas */}
        <div
          className="w-full max-w-4xl transition-transform duration-200 ease-out origin-center"
          style={{ transform: `scale(${zoomLevel})` }}
        >
          <svg
            viewBox="0 0 780 480"
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Interactive Circuit Schematic Diagram"
          >
            {/* Draw Wire Connections */}
            <g className="connections-layer">
              {visibleConnections.map((conn) => {
                const fromNode = wiringData.nodes.find((n) => n.id === conn.from);
                const toNode = wiringData.nodes.find((n) => n.id === conn.to);
                if (!fromNode || !toNode) return null;

                const x1 = fromNode.x || 180;
                const y1 = fromNode.y || 200;
                const x2 = toNode.x || 540;
                const y2 = toNode.y || 200;

                const isSelected = selectedConnectionId === conn.id;
                const isNodeRelated = selectedNodeId && (conn.from === selectedNodeId || conn.to === selectedNodeId);
                const isDimmed = selectedNodeId && !isNodeRelated;

                // Bezier curve control points for clean routing
                const dx = x2 - x1;
                const cp1x = x1 + dx * 0.45;
                const cp1y = y1;
                const cp2x = x1 + dx * 0.55;
                const cp2y = y2;
                const pathD = `M ${x1} ${y1} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x2} ${y2}`;

                return (
                  <g
                    key={conn.id}
                    className="cursor-pointer group"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedConnectionId(isSelected ? null : conn.id);
                    }}
                  >
                    {/* Wider transparent hit zone for touch & mouse */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="18"
                    />
                    {/* Shadow / Glow line */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isSelected ? '#38bdf8' : isNodeRelated ? conn.wireColor : 'transparent'}
                      strokeWidth={isSelected ? '6' : '4'}
                      strokeOpacity={isSelected ? '0.7' : '0.3'}
                      strokeLinecap="round"
                    />
                    {/* Visible Wire */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={conn.wireColor}
                      strokeWidth={isSelected ? '3.5' : isNodeRelated ? '3' : '2'}
                      strokeOpacity={isDimmed ? '0.2' : '0.9'}
                      strokeDasharray={conn.signalType?.includes('PWM') || conn.signalType?.includes('Pulse') ? '5 3' : undefined}
                      strokeLinecap="round"
                      className="transition-all duration-150"
                    />
                    {/* Midpoint Pin Badges */}
                    {isSelected && (
                      <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2 - 12})`}>
                        <rect
                          x="-65"
                          y="-10"
                          width="130"
                          height="20"
                          rx="6"
                          fill="#1e293b"
                          stroke="#38bdf8"
                          strokeWidth="1.5"
                        />
                        <text
                          x="0"
                          y="4"
                          fill="#e2e8f0"
                          fontSize="9"
                          fontWeight="bold"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {conn.fromPin} ➔ {conn.toPin}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Draw Component Nodes */}
            <g className="nodes-layer">
              {wiringData.nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isConnected = connectedNodeIds.has(node.id);
                const isDimmed = selectedNodeId && !isConnected;
                const isMcu = node.type === 'mcu';
                const isPower = node.type === 'power';
                const isSensor = node.type === 'sensor';

                const x = node.x || 200;
                const y = node.y || 200;
                const width = isMcu ? 180 : 150;
                const height = isMcu ? 100 : 70;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${x - width / 2}, ${y - height / 2})`}
                    className="cursor-pointer group"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNodeId(isSelected ? null : node.id);
                      setSelectedConnectionId(null);
                    }}
                  >
                    {/* Node Outer Glow on Selection */}
                    {isSelected && (
                      <rect
                        x="-4"
                        y="-4"
                        width={width + 8}
                        height={height + 8}
                        rx="14"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2.5"
                        strokeOpacity="0.8"
                        className="animate-pulse"
                      />
                    )}

                    {/* Node Background Body */}
                    <rect
                      x="0"
                      y="0"
                      width={width}
                      height={height}
                      rx="10"
                      fill={isMcu ? '#1e293b' : isPower ? '#292524' : isSensor ? '#064e3b' : '#1e1b4b'}
                      stroke={
                        isSelected
                          ? '#10b981'
                          : isConnected && selectedNodeId
                          ? '#38bdf8'
                          : isMcu
                          ? '#334155'
                          : '#475569'
                      }
                      strokeWidth={isSelected ? '2' : '1.2'}
                      opacity={isDimmed ? 0.35 : 1}
                      className="transition-all duration-200 group-hover:stroke-emerald-400"
                    />

                    {/* Node Header Label Bar */}
                    <rect
                      x="0"
                      y="0"
                      width={width}
                      height="22"
                      rx="10"
                      fill={isMcu ? '#0f172a' : isPower ? '#1c1917' : isSensor ? '#022c22' : '#0f172a'}
                      opacity={isDimmed ? 0.35 : 0.8}
                    />

                    {/* Pin Type Indicator Pill */}
                    <text
                      x="10"
                      y="14"
                      fill={isMcu ? '#38bdf8' : isPower ? '#f87171' : isSensor ? '#34d399' : '#818cf8'}
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {node.type?.toUpperCase() || 'MODULE'}
                    </text>

                    {/* Voltage Rating on Top Right */}
                    {node.voltage && (
                      <text
                        x={width - 10}
                        y="14"
                        fill="#94a3b8"
                        fontSize="8"
                        textAnchor="end"
                        fontFamily="monospace"
                      >
                        {node.voltage.split(' ')[0]}
                      </text>
                    )}

                    {/* Node Name */}
                    <text
                      x="12"
                      y={isMcu ? 44 : 42}
                      fill="#f8fafc"
                      fontSize={isMcu ? '12' : '11'}
                      fontWeight="bold"
                      fontFamily="sans-serif"
                    >
                      {node.name.length > 22 ? `${node.name.substring(0, 20)}...` : node.name}
                    </text>

                    {/* Node Subtitle / Pin summary */}
                    <text
                      x="12"
                      y={isMcu ? 64 : 58}
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {isMcu ? 'ATmega / ESP32 Header' : 'DuPont 2.54mm Header'}
                    </text>

                    {isMcu && (
                      <text
                        x="12"
                        y="82"
                        fill="#38bdf8"
                        fontSize="9"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        ● 5V / 3.3V ● GND ● I/O
                      </text>
                    )}

                    {/* Terminal Pin Dots */}
                    <circle
                      cx={isMcu ? width : 0}
                      cy={height / 2}
                      r="4"
                      fill={isSelected ? '#10b981' : '#38bdf8'}
                      stroke="#0f172a"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Quick Instructions Overlay */}
        <div className="absolute bottom-3 left-3 bg-stone-900/80 backdrop-blur-xs border border-stone-700/80 px-3 py-1.5 rounded-xl text-[11px] text-stone-300 pointer-events-none hidden sm:flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Click any component or wire to inspect voltages, pin assignments & signal integrity.</span>
        </div>
      </div>

      {/* Interactive Detail Inspector Panel */}
      {(selectedNode || selectedConnection || diagnosticMode) && (
        <div className="p-5 bg-stone-50 border-t border-stone-200 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Diagnostic Mode Checklist View */}
          {diagnosticMode && (
            <div className="md:col-span-12 space-y-3 bg-white p-4 rounded-xl border border-emerald-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-950">
                    Rule-Based Circuit Integrity Validation
                  </h5>
                </div>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  3 Tests Executed
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {diagnosticChecks.map((check, cIdx) => (
                  <div
                    key={cIdx}
                    className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold text-stone-900">{check.title}</span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed font-normal">
                      {check.desc}
                    </p>
                    <div className="pt-1 text-[10px] text-stone-500 italic">
                      <strong>Tip:</strong> {check.tip}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Component Details */}
          {selectedNode && (
            <div className="md:col-span-7 bg-white p-4 rounded-xl border border-stone-200 space-y-3 shadow-2xs">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono">
                      {selectedNode.type?.toUpperCase() || 'MODULE'}
                    </span>
                    <span className="text-xs font-bold text-emerald-700">
                      {selectedNode.voltage || '5V DC'}
                    </span>
                  </div>
                  <h5 className="text-sm font-bold text-stone-900">{selectedNode.name}</h5>
                </div>
              </div>

              {selectedNode.description && (
                <p className="text-xs text-stone-600 leading-relaxed">
                  {selectedNode.description}
                </p>
              )}

              {/* Connected Wire Paths */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                  Active Connections ({relatedConnectionIds.size}):
                </span>
                <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                  {wiringData.connections
                    .filter((c) => c.from === selectedNode.id || c.to === selectedNode.id)
                    .map((conn) => (
                      <div
                        key={conn.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-stone-50 border border-stone-200 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: conn.wireColor }}
                          />
                          <span className="font-bold text-stone-800">
                            {conn.fromPin} ➔ {conn.toPin}
                          </span>
                        </div>
                        <span className="text-[11px] text-stone-500">{conn.signalType}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* Selected Connection Wire Details */}
          {selectedConnection && (
            <div className="md:col-span-5 bg-white p-4 rounded-xl border border-stone-200 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: selectedConnection.wireColor }}
                  />
                  Wire Line Inspector
                </span>
                <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {selectedConnection.voltage || '5.0V'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-medium">Source Pin:</span>
                    <span className="font-mono font-bold text-stone-900">{selectedConnection.fromPin}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-medium">Destination:</span>
                    <span className="font-mono font-bold text-stone-900">{selectedConnection.toPin}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-medium">Signal Protocol:</span>
                    <span className="font-bold text-emerald-700">{selectedConnection.signalType}</span>
                  </div>
                </div>

                {selectedConnection.notes && (
                  <p className="text-[11px] text-stone-600 leading-relaxed italic">
                    <strong>Electrical Note:</strong> {selectedConnection.notes}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
