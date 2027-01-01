import { useSyncExternalStore } from 'react';
import {
  COMPARE_PARTS_STORAGE_KEY,
  MAX_COMPARE_PARTS,
  sanitizeIdList,
  toggleComparePartId,
} from './shoppingUx';

interface CompareStoreState {
  ids: string[];
  limitNotice: string | null;
}

const listeners = new Set<() => void>();
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

function readInitialIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(COMPARE_PARTS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeIdList(JSON.parse(raw)).slice(0, MAX_COMPARE_PARTS);
  } catch {
    return [];
  }
}

let state: CompareStoreState = {
  ids: readInitialIds(),
  limitNotice: null,
};

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function persist(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(COMPARE_PARTS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

function setLimitNotice(message: string | null) {
  if (noticeTimer) {
    clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  state = { ...state, limitNotice: message };
  emit();
  if (message) {
    noticeTimer = setTimeout(() => {
      state = { ...state, limitNotice: null };
      emit();
    }, 3000);
  }
}

export function toggleComparePart(id: string) {
  const result = toggleComparePartId(state.ids, id, MAX_COMPARE_PARTS);
  if (result.limitReached) {
    setLimitNotice(`You can compare up to ${MAX_COMPARE_PARTS} parts at a time.`);
    return result;
  }
  state = { ids: result.ids, limitNotice: null };
  persist(result.ids);
  emit();
  return result;
}

export function removeComparePart(id: string) {
  const next = state.ids.filter((item) => item !== id);
  state = { ids: next, limitNotice: null };
  persist(next);
  emit();
}

export function clearCompareParts() {
  state = { ids: [], limitNotice: null };
  persist([]);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CompareStoreState {
  return state;
}

export function usePartCompare() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
