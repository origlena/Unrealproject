import React, { useEffect, useState } from 'react';
import { Globe, ShieldAlert, Zap } from 'lucide-react';

export type GuideLanguage = 'en' | 'hinglish';

export const GUIDE_LANGUAGE_STORAGE_KEY = 'cl_guide_language';

export const HINGLISH_SAFETY_NOTES: ReadonlyArray<string> = [
  'Wiring karte waqt power (USB ya battery) hamesha OFF rakhein. Pehle sab connections double-check karein, phir power lagayein.',
  'Voltage limit dhyaan se dekhein: ESP32 jaise 3.3V pins par 5V seedha na lagayein, warna board damage ho sakta hai. Reverse polarity aur short circuit se bachein.',
  'Sirf low-voltage DC power (USB / battery pack) use karein — mains 230V AC se kabhi direct connect na karein.',
  'Paani wale projects (jaise Plant Watering Kit) mein microcontroller aur electronics board ko paani aur moisture se door sukhi jagah par rakhein.',
  '12 saal se chhote students wiring ya tools use karte waqt adult ya teacher ki supervision mein kaam karein.',
];

export const HINGLISH_QUICK_START_STEPS: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Step 1: Intro padhein',
    detail: 'Project ka goal, voltage notes aur kit ka overview ek baar samajh lein.',
  },
  {
    title: 'Step 2: Checklist check karein',
    detail: 'Box ke saare parts nikaal kar ek-ek item tick karein taaki koi wire ya module miss na ho.',
  },
  {
    title: 'Step 3: Code upload karein',
    detail: 'Arduino IDE mein sahi board aur COM port choose karke tested code copy/upload karein.',
  },
  {
    title: 'Step 4: Diagram ke hisaab se wire karein',
    detail: 'Power OFF rakhkar diagram zoom karke har GND, VCC aur signal pin match karein.',
  },
  {
    title: 'Step 5: Build photo submit karein',
    detail: 'Working project ki clear photo upload karein — verification approve hone ke baad QR certificate milta hai.',
  },
];

export function readSavedGuideLanguage(): GuideLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(GUIDE_LANGUAGE_STORAGE_KEY);
    return raw === 'hinglish' ? 'hinglish' : 'en';
  } catch {
    return 'en';
  }
}

export function saveGuideLanguage(lang: GuideLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUIDE_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

interface GuideLanguageToggleProps {
  className?: string;
}

export const GuideLanguageToggle: React.FC<GuideLanguageToggleProps> = ({ className = '' }) => {
  const [language, setLanguage] = useState<GuideLanguage>(() => readSavedGuideLanguage());

  useEffect(() => {
    saveGuideLanguage(language);
  }, [language]);

  return (
    <section
      aria-label="Guide language and quick-start summary"
      className={`rounded-2xl border border-[#E4EBE6] bg-[#F8FAFC] p-3.5 sm:p-4 space-y-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
          <Globe className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>Guide Language</span>
          <span className="text-[11px] font-medium text-[#475569]">
            {language === 'hinglish'
              ? '(Hinglish safety & quick-start shown alongside English)'
              : '(English default — switch for Hinglish summary)'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Guide language"
          className="inline-flex items-center rounded-xl border border-[#CBD5E1] bg-white p-0.5"
        >
          <button
            type="button"
            aria-pressed={language === 'en'}
            aria-label="Show guide in English"
            onClick={() => setLanguage('en')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              language === 'en'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            English
          </button>
          <button
            type="button"
            aria-pressed={language === 'hinglish'}
            aria-label="Show Hinglish safety and quick-start summary"
            onClick={() => setLanguage('hinglish')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              language === 'hinglish'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            Hinglish
          </button>
        </div>
      </div>

      {language === 'hinglish' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              Safety Summary (Hinglish)
            </h3>
            <ul className="space-y-1.5 text-xs text-amber-950 leading-relaxed list-disc pl-4">
              {HINGLISH_SAFETY_NOTES.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-white border border-[#BFDBFE] p-3.5 space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1E3A8A] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#2563EB] shrink-0" />
              Quick-Start Summary (Hinglish)
            </h3>
            <ol className="space-y-1.5 text-xs text-[#1E293B] leading-relaxed">
              {HINGLISH_QUICK_START_STEPS.map((step) => (
                <li key={step.title}>
                  <strong className="text-[#0F172A]">{step.title}:</strong> {step.detail}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
};
