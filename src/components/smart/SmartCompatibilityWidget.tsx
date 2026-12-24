import React, { useState } from 'react';
import {
  Cpu,
  Zap,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface SmartCompatibilityWidgetProps {
  categoryName?: string;
  tags?: string[];
  voltage?: string;
  title?: string;
}

export const SmartCompatibilityWidget: React.FC<SmartCompatibilityWidgetProps> = ({
  categoryName = 'Microcontroller',
  tags = [],
  voltage = '3.3V / 5V DC',
  title = 'Hardware Compatibility Matrix',
}) => {
  const [expanded, setExpanded] = useState(false);

  const mcuCompatibility = [
    { name: 'Arduino Uno / Mega / Nano', compatible: true, voltage: '5V Logic', note: 'Direct Plug-and-Play' },
    { name: 'ESP32 & NodeMCU (WiFi/BLE)', compatible: true, voltage: '3.3V Logic', note: 'Fully Compatible (ADC/I2C/SPI)' },
    { name: 'Raspberry Pi Pico / Pi 4', compatible: true, voltage: '3.3V Logic', note: 'Compatible with GPIO / MicroPython' },
    { name: 'STM32 Nucleo & BluePill', compatible: true, voltage: '3.3V Logic', note: 'Standard Pinout' },
  ];

  return (
    <div
      id="smart-hardware-compatibility-widget"
      className="p-4 bg-stone-50/90 border border-stone-200 rounded-2xl space-y-3 shadow-2xs"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
              <span>{title}</span>
              <span className="text-[9px] font-mono uppercase bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded">
                Verified
              </span>
            </h4>
            <p className="text-[10px] text-stone-500">
              Logic levels, communication buses & power ratings
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="text-stone-500 hover:text-stone-800 text-xs flex items-center gap-1 font-bold cursor-pointer"
        >
          <span>{expanded ? 'Collapse' : 'Details'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Quick Specs Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        <div className="p-2 bg-white rounded-xl border border-stone-200 text-center">
          <span className="block text-[9px] font-bold text-stone-400 uppercase font-mono">
            Operating Logic
          </span>
          <span className="text-[11px] font-extrabold text-stone-900 font-mono">
            {voltage}
          </span>
        </div>

        <div className="p-2 bg-white rounded-xl border border-stone-200 text-center">
          <span className="block text-[9px] font-bold text-stone-400 uppercase font-mono">
            Protocols
          </span>
          <span className="text-[11px] font-extrabold text-stone-900 font-mono">
            I2C / SPI / GPIO
          </span>
        </div>

        <div className="p-2 bg-white rounded-xl border border-stone-200 text-center">
          <span className="block text-[9px] font-bold text-stone-400 uppercase font-mono">
            QC Testing
          </span>
          <span className="text-[11px] font-extrabold text-emerald-600 font-mono">
            100% Lab Tested
          </span>
        </div>

        <div className="p-2 bg-white rounded-xl border border-stone-200 text-center">
          <span className="block text-[9px] font-bold text-stone-400 uppercase font-mono">
            Code Libraries
          </span>
          <span className="text-[11px] font-extrabold text-orange-600 font-mono">
            C++ / Python
          </span>
        </div>
      </div>

      {/* Expanded MCU Matrix */}
      {expanded && (
        <div className="pt-2 border-t border-stone-200 space-y-2 animate-in fade-in">
          <div className="space-y-1.5">
            {mcuCompatibility.map((mcu, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-2 bg-white rounded-xl border border-stone-200 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-bold text-stone-800">{mcu.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded">
                    {mcu.voltage}
                  </span>
                  <span className="text-[10px] font-medium text-emerald-700 hidden sm:inline">
                    {mcu.note}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-[10px] text-amber-800">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Smart Wiring Guard:</strong> Always ensure common ground (GND) is shared between your development board and external power supplies before turning on the circuit.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
