import React, { useState, useEffect } from 'react';
import {
  CircuitValidationResult,
  CodeValidationResult,
  StudentObservation,
} from '../../types';
import { digitalLabService } from '../../services/digitalLabService';
import {
  Sliders,
  Play,
  Pause,
  RotateCcw,
  Terminal,
  Activity,
  AlertTriangle,
  Zap,
  Volume2,
  VolumeX,
  PlusCircle,
  Eye,
  CheckCircle2,
} from 'lucide-react';

interface ExperimentSimulatorProps {
  circuitValidation: CircuitValidationResult;
  codeValidation: CodeValidationResult;
  onAddObservation: (obs: StudentObservation) => void;
  onNavigateToNotebook?: () => void;
}

export const ExperimentSimulator: React.FC<ExperimentSimulatorProps> = ({
  circuitValidation,
  codeValidation,
  onAddObservation,
  onNavigateToNotebook,
}) => {
  // Physical Parameters State
  const [obstacleDistanceCm, setObstacleDistanceCm] = useState(45);
  const [ambientLightLux, setAmbientLightLux] = useState(350);
  const [batteryVoltage, setBatteryVoltage] = useState(7.4);
  const [motorThrottlePercent, setMotorThrottlePercent] = useState(75);
  const [buttonPressed, setButtonPressed] = useState(false);

  // Simulation execution loop
  const [isRunning, setIsRunning] = useState(true);
  const [telemetryHistory, setTelemetryHistory] = useState<string[]>([]);
  const [latestBehavior, setLatestBehavior] = useState('');
  const [latestSensors, setLatestSensors] = useState({
    echoDurationMicros: 2623,
    calculatedDistanceCm: 45,
    analogAdcValue: 358,
    motorPwmDutyCycle: 191,
    buzzerActive: false,
    warningTriggered: false,
  });

  // Run simulation calculation
  const runSimTick = () => {
    const sim = digitalLabService.simulateTelemetry(
      {
        obstacleDistanceCm,
        ambientLightLux,
        batteryVoltage,
        motorThrottlePercent,
        buttonPressed,
      },
      circuitValidation,
      codeValidation
    );

    setLatestSensors(sim.sensorValues);
    setLatestBehavior(sim.simulatedBehavior);
    setTelemetryHistory((prev) => [...sim.serialLines.slice(0, 2), ...prev.slice(0, 30)]);
  };

  useEffect(() => {
    runSimTick();
  }, [obstacleDistanceCm, ambientLightLux, batteryVoltage, motorThrottlePercent, buttonPressed]);

  // Periodic heartbeat if simulation is running
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      runSimTick();
    }, 2500);
    return () => clearInterval(interval);
  }, [isRunning, obstacleDistanceCm, ambientLightLux, batteryVoltage, motorThrottlePercent, buttonPressed]);

  // Quick log observation helper
  const handleQuickLog = () => {
    const newObs: StudentObservation = {
      id: `obs-${Date.now()}`,
      trialNumber: Date.now() % 1000,
      inputParameters: {
        'Distance (cm)': obstacleDistanceCm,
        'Ambient Lux': ambientLightLux,
        'Battery (V)': `${batteryVoltage}V`,
        'Throttle (%)': `${motorThrottlePercent}%`,
        'Button': buttonPressed ? 'PRESSED' : 'RELEASED',
      },
      expectedOutput:
        obstacleDistanceCm < 20
          ? 'Obstacle < 20cm: Collision avoidance stops motors and turns on buzzer.'
          : 'Obstacle >= 20cm: Motors drive forward with PWM throttle.',
      observedOutput: latestBehavior,
      notes: `Measured echo duration: ${latestSensors.echoDurationMicros}µs, PWM: ${latestSensors.motorPwmDutyCycle}/255, ADC: ${latestSensors.analogAdcValue}.`,
      timestamp: new Date().toLocaleTimeString(),
    };

    onAddObservation(newObs);
    if (onNavigateToNotebook) {
      onNavigateToNotebook();
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP STATUS & ENGINE CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-stone-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-stone-900 text-white">
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Digital Twin Physical Modeling
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                1:1 Deterministic STEM Simulator
              </span>
            </div>
            <h3 className="text-sm font-bold text-stone-900">
              Interactive Experimentation & Telemetry Workbench
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              isRunning
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause Telemetry' : 'Resume Telemetry'}
          </button>

          <button
            onClick={handleQuickLog}
            className="flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
          >
            <PlusCircle className="w-4 h-4 text-emerald-400" />
            Record Trial to Notebook
          </button>
        </div>
      </div>

      {/* 2. MAIN GRID: SLIDERS (LEFT) & DIGITAL TWIN ACTUATORS (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* PHYSICAL INPUT SLIDERS */}
        <div className="lg:col-span-5 p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-stone-600" />
              Experiment Parameter Controls
            </h4>
            <span className="text-[11px] text-stone-500">Real-time stimulus</span>
          </div>

          {/* Slider 1: Distance to Obstacle */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-stone-700">Ultrasonic Target Distance:</span>
              <span className="font-mono text-stone-900 font-bold">{obstacleDistanceCm} cm</span>
            </div>
            <input
              type="range"
              min={2}
              max={200}
              step={1}
              value={obstacleDistanceCm}
              onChange={(e) => setObstacleDistanceCm(Number(e.target.value))}
              className="w-full h-2 bg-stone-200 rounded-lg appearance-none cursor-pointer accent-stone-900"
            />
            <div className="flex justify-between text-[10px] text-stone-400 font-mono">
              <span>2 cm (Near)</span>
              <span className="text-rose-500 font-bold">&lt; 20 cm Trigger Zone</span>
              <span>200 cm (Far)</span>
            </div>
          </div>

          {/* Slider 2: Motor Throttle */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-stone-700">Drive Motor Throttle:</span>
              <span className="font-mono text-stone-900 font-bold">{motorThrottlePercent}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={motorThrottlePercent}
              onChange={(e) => setMotorThrottlePercent(Number(e.target.value))}
              className="w-full h-2 bg-stone-200 rounded-lg appearance-none cursor-pointer accent-stone-900"
            />
            <div className="flex justify-between text-[10px] text-stone-400 font-mono">
              <span>0% (Halted)</span>
              <span>PWM: {latestSensors.motorPwmDutyCycle}/255</span>
              <span>100% (Full Speed)</span>
            </div>
          </div>

          {/* Slider 3: Ambient Light Sensor */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-stone-700">Ambient Illumination (A0):</span>
              <span className="font-mono text-stone-900 font-bold">{ambientLightLux} Lux</span>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              step={25}
              value={ambientLightLux}
              onChange={(e) => setAmbientLightLux(Number(e.target.value))}
              className="w-full h-2 bg-stone-200 rounded-lg appearance-none cursor-pointer accent-stone-900"
            />
            <div className="flex justify-between text-[10px] text-stone-400 font-mono">
              <span>0 Lux (Dark)</span>
              <span>ADC: {latestSensors.analogAdcValue} / 1023</span>
              <span>1000 Lux (Bright)</span>
            </div>
          </div>

          {/* Slider 4: Battery Pack Voltage */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-stone-700">Battery Supply Voltage:</span>
              <span className="font-mono text-stone-900 font-bold">{batteryVoltage.toFixed(1)}V DC</span>
            </div>
            <input
              type="range"
              min={4.5}
              max={9.0}
              step={0.1}
              value={batteryVoltage}
              onChange={(e) => setBatteryVoltage(Number(e.target.value))}
              className="w-full h-2 bg-stone-200 rounded-lg appearance-none cursor-pointer accent-stone-900"
            />
            <div className="flex justify-between text-[10px] text-stone-400 font-mono">
              <span>4.5V (Low Bat)</span>
              <span>Nominal: 7.4V</span>
              <span>9.0V (Fresh)</span>
            </div>
          </div>

          {/* Pushbutton Switch */}
          <div className="pt-2 border-t border-stone-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">User Pushbutton (D2):</span>
            <button
              onMouseDown={() => setButtonPressed(true)}
              onMouseUp={() => setButtonPressed(false)}
              onTouchStart={() => setButtonPressed(true)}
              onTouchEnd={() => setButtonPressed(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none ${
                buttonPressed
                  ? 'bg-emerald-600 text-white shadow-inner scale-95'
                  : 'bg-stone-200 hover:bg-stone-300 text-stone-800'
              }`}
            >
              {buttonPressed ? 'PRESSED (HIGH)' : 'Press & Hold'}
            </button>
          </div>
        </div>

        {/* DIGITAL TWIN VISUAL ACTUATORS */}
        <div className="lg:col-span-7 space-y-6">
          {/* Actuators Visual Panel */}
          <div className="p-6 bg-stone-950 rounded-2xl border border-stone-800 shadow-xl space-y-6 text-stone-100">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-bold tracking-wider uppercase text-stone-300">
                  Hardware Digital Twin Response
                </span>
              </div>
              <span className="text-[11px] text-stone-400 font-mono">
                {latestSensors.warningTriggered ? 'OBSTACLE DETECTED' : 'NORMAL PROPULSION'}
              </span>
            </div>

            {/* Visual Indicators Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
              {/* Ultrasonic Wave Sensor */}
              <div className="p-4 bg-stone-900 rounded-xl border border-stone-800 space-y-2 flex flex-col items-center justify-center">
                <span className="text-[11px] text-stone-400 font-bold uppercase tracking-wider">
                  HC-SR04 Transducer
                </span>
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <div className="w-12 h-6 bg-stone-800 rounded-lg border border-stone-600 flex items-center justify-around px-1">
                    <div className="w-4 h-4 rounded-full bg-stone-700 border border-stone-500" />
                    <div className="w-4 h-4 rounded-full bg-stone-700 border border-stone-500" />
                  </div>
                  {/* Acoustic wave ripple */}
                  <div
                    className={`absolute -right-2 w-6 h-6 border-r-2 border-emerald-400 rounded-full animate-ping ${
                      obstacleDistanceCm < 20 ? 'border-rose-400' : ''
                    }`}
                  />
                </div>
                <div className="text-xs font-mono font-bold text-stone-200">
                  {obstacleDistanceCm} cm
                </div>
                <span className="text-[10px] text-stone-500">
                  Echo: {latestSensors.echoDurationMicros} µs
                </span>
              </div>

              {/* TT Motors */}
              <div className="p-4 bg-stone-900 rounded-xl border border-stone-800 space-y-2 flex flex-col items-center justify-center">
                <span className="text-[11px] text-stone-400 font-bold uppercase tracking-wider">
                  Dual TT DC Motors
                </span>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full border-2 border-dashed border-amber-400 flex items-center justify-center font-bold text-xs ${
                      latestSensors.motorPwmDutyCycle > 0 ? 'animate-spin' : ''
                    }`}
                  >
                    ⚙
                  </div>
                  <div
                    className={`w-8 h-8 rounded-full border-2 border-dashed border-amber-400 flex items-center justify-center font-bold text-xs ${
                      latestSensors.motorPwmDutyCycle > 0 ? 'animate-spin' : ''
                    }`}
                  >
                    ⚙
                  </div>
                </div>
                <div className="text-xs font-mono font-bold text-stone-200">
                  {latestSensors.motorPwmDutyCycle > 0 ? `Active (${latestSensors.motorPwmDutyCycle} PWM)` : 'STOPPED (0)'}
                </div>
                <span className="text-[10px] text-stone-500">
                  L298N H-Bridge Drive
                </span>
              </div>

              {/* Piezo Buzzer & Indicator LED */}
              <div className="p-4 bg-stone-900 rounded-xl border border-stone-800 space-y-2 flex flex-col items-center justify-center">
                <span className="text-[11px] text-stone-400 font-bold uppercase tracking-wider">
                  Piezo & LED Alert
                </span>
                <div className="flex items-center gap-3">
                  {latestSensors.buzzerActive ? (
                    <Volume2 className="w-8 h-8 text-rose-500 animate-bounce" />
                  ) : (
                    <VolumeX className="w-8 h-8 text-stone-600" />
                  )}
                  <div
                    className={`w-4 h-4 rounded-full transition-colors ${
                      latestSensors.buzzerActive ? 'bg-rose-500 shadow-lg shadow-rose-500/50' : 'bg-emerald-500'
                    }`}
                  />
                </div>
                <div className="text-xs font-mono font-bold text-stone-200">
                  {latestSensors.buzzerActive ? '2.5kHz AUDIO ALERT' : 'SILENT (Nominal)'}
                </div>
                <span className="text-[10px] text-stone-500">
                  Proximity Alert System
                </span>
              </div>
            </div>

            {/* Natural Language Behavior Summary */}
            <div className="p-3 bg-stone-900/80 rounded-xl border border-stone-800 text-xs text-stone-300">
              <strong className="text-stone-100 block mb-1">Empirical Observation:</strong>
              {latestBehavior}
            </div>
          </div>

          {/* REAL-TIME SERIAL MONITOR CONSOLE */}
          <div className="bg-stone-950 rounded-2xl border border-stone-800 shadow-xl overflow-hidden font-mono text-xs">
            <div className="flex items-center justify-between px-4 py-2.5 bg-stone-900 border-b border-stone-800 text-stone-400">
              <div className="flex items-center gap-2 text-stone-200">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span className="font-bold">Serial Monitor — COM3 @ 9600 Baud</span>
              </div>
              <button
                onClick={() => setTelemetryHistory([])}
                className="text-[11px] text-stone-500 hover:text-stone-300 cursor-pointer"
              >
                Clear Console
              </button>
            </div>

            <div className="p-4 h-44 overflow-y-auto space-y-1 text-emerald-400 text-xs">
              {telemetryHistory.length > 0 ? (
                telemetryHistory.map((line, idx) => (
                  <div
                    key={idx}
                    className={line.includes('ALERT') || line.includes('COLLISION') ? 'text-rose-400 font-bold' : ''}
                  >
                    {line}
                  </div>
                ))
              ) : (
                <div className="text-stone-600 italic">Listening for UART serial transmissions...</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
