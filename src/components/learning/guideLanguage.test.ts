import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_LANGUAGE_STORAGE_KEY,
  HINGLISH_QUICK_START_STEPS,
  HINGLISH_SAFETY_NOTES,
  readSavedGuideLanguage,
  saveGuideLanguage,
} from './GuideLanguageToggle';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

describe('GuideLanguageToggle helpers', () => {
  it('defaults to English when localStorage is unavailable or empty', () => {
    const prevWindow = (globalThis as any).window;
    try {
      delete (globalThis as any).window;
      assert.equal(readSavedGuideLanguage(), 'en');

      (globalThis as any).window = { localStorage: createMemoryStorage() };
      assert.equal(readSavedGuideLanguage(), 'en');

      (globalThis as any).window.localStorage.setItem(GUIDE_LANGUAGE_STORAGE_KEY, 'unknown');
      assert.equal(readSavedGuideLanguage(), 'en');
    } finally {
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
    }
  });

  it('persists and reads back hinglish and en values via localStorage', () => {
    const prevWindow = (globalThis as any).window;
    try {
      const storage = createMemoryStorage();
      (globalThis as any).window = { localStorage: storage };

      saveGuideLanguage('hinglish');
      assert.equal(storage.getItem(GUIDE_LANGUAGE_STORAGE_KEY), 'hinglish');
      assert.equal(readSavedGuideLanguage(), 'hinglish');

      saveGuideLanguage('en');
      assert.equal(storage.getItem(GUIDE_LANGUAGE_STORAGE_KEY), 'en');
      assert.equal(readSavedGuideLanguage(), 'en');
    } finally {
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
    }
  });

  it('includes accurate Hinglish safety notes preserving all electrical & supervision cautions', () => {
    const joined = HINGLISH_SAFETY_NOTES.join(' ').toLowerCase();
    assert.ok(HINGLISH_SAFETY_NOTES.length >= 4);
    assert.ok(joined.includes('power') && joined.includes('off'), 'Must warn to keep power OFF during wiring');
    assert.ok(joined.includes('3.3v') && joined.includes('5v'), 'Must warn about 3.3V vs 5V voltage limits');
    assert.ok(joined.includes('low-voltage') && joined.includes('230v'), 'Must warn against mains AC');
    assert.ok(joined.includes('paani') && joined.includes('moisture'), 'Must warn to keep water away from electronics');
    assert.ok(joined.includes('12') && joined.includes('supervision'), 'Must warn about adult supervision under 12');
  });

  it('includes all 5 Hinglish quick-start steps matching the 5-Step Learn flow', () => {
    assert.equal(HINGLISH_QUICK_START_STEPS.length, 5);
    assert.ok(HINGLISH_QUICK_START_STEPS[0].title.includes('Step 1'));
    assert.ok(HINGLISH_QUICK_START_STEPS[4].title.includes('Step 5'));
    assert.ok(HINGLISH_QUICK_START_STEPS[4].detail.toLowerCase().includes('certificate'));
  });
});
