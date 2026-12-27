import type { Project } from '../types';

export interface WiringCheckItem {
  id: string;
  label: string;
  fromPin?: string;
  toPin?: string;
  wireColor?: string;
}

const OFFLINE_LAB_PREFIX = 'cl_v6_offline_lab_';
const WIRING_CHECK_PREFIX = 'cl_v6_wiring_checks_';

export function extractWiringChecklist(project: Project): WiringCheckItem[] {
  const items: WiringCheckItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: WiringCheckItem) => {
    const sig = `${item.label}|${item.fromPin || ''}|${item.toPin || ''}`.toLowerCase();
    if (!seen.has(sig)) {
      seen.add(sig);
      items.push(item);
    }
  };

  // 1. Structured interactiveWiringDiagram connections
  const diagramConnections = project.interactiveWiringDiagram?.connections || [];
  diagramConnections.forEach((conn, idx) => {
    const fromLabel = `${conn.from || 'Board'}${conn.fromPin ? `:${conn.fromPin}` : ''}`;
    const toLabel = `${conn.to || 'Module'}${conn.toPin ? `:${conn.toPin}` : ''}`;
    pushUnique({
      id: `diag-${conn.id || idx}`,
      label: conn.notes || `Connect ${fromLabel} to ${toLabel}`,
      fromPin: fromLabel,
      toPin: toLabel,
      wireColor: conn.wireColor,
    });
  });

  // 2. Module-level pinConnections
  (project.modules || []).forEach((mod, mIdx) => {
    (mod.pinConnections || []).forEach((conn, cIdx) => {
      const fromLabel = conn.fromComponent
        ? `${conn.fromComponent}:${conn.fromPin}`
        : conn.fromPin;
      const toLabel = conn.toComponent
        ? `${conn.toComponent}:${conn.toPin}`
        : conn.toPin;
      pushUnique({
        id: `mod-${mIdx}-${cIdx}`,
        label: conn.notes || (conn.toComponent ? `Connect ${conn.fromComponent || 'Board'} to ${conn.toComponent}` : `${mod.title} wiring`),
        fromPin: fromLabel,
        toPin: toLabel,
      });
    });
  });

  // 3. Free-text wiring instructions lines if no structured entries found (or supplement)
  if (items.length === 0 && project.wiringInformation?.instructions) {
    const lines = project.wiringInformation.instructions
      .split(/\r?\n+/)
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter((line) => line.length >= 6);

    lines.slice(0, 12).forEach((line, idx) => {
      const arrowMatch = line.match(/([A-Za-z0-9_.\s/-]{2,24})\s*(?:->|→|to|=)\s*([A-Za-z0-9_.\s/-]{2,24})/i);
      pushUnique({
        id: `instr-${idx}`,
        label: line,
        fromPin: arrowMatch ? arrowMatch[1].trim() : undefined,
        toPin: arrowMatch ? arrowMatch[2].trim() : undefined,
      });
    });
  }

  return items;
}

export function loadWiringChecklistState(projectKey: string): Record<string, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(`${WIRING_CHECK_PREFIX}${projectKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveWiringChecklistState(projectKey: string, state: Record<string, boolean>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${WIRING_CHECK_PREFIX}${projectKey}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface OfflineSavedLab {
  slug: string;
  savedAt: string;
  project: Project;
}

export function getOfflineSavedLab(slug: string): OfflineSavedLab | null {
  if (!slug || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${OFFLINE_LAB_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSavedLab;
    return parsed?.project ? parsed : null;
  } catch {
    return null;
  }
}

export function isLabSavedOffline(slug: string): boolean {
  return Boolean(getOfflineSavedLab(slug));
}

export function listOfflineSavedSlugs(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const slugs: string[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(OFFLINE_LAB_PREFIX)) {
        slugs.push(key.slice(OFFLINE_LAB_PREFIX.length));
      }
    }
  } catch {
    // Ignore
  }
  return slugs;
}

export async function saveLabForOffline(project: Project): Promise<OfflineSavedLab> {
  const payload: OfflineSavedLab = {
    slug: project.slug,
    savedAt: new Date().toISOString(),
    project,
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(`${OFFLINE_LAB_PREFIX}${project.slug}`, JSON.stringify(payload));
  }
  // Best-effort Cache API caching for guide diagrams/photos
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open('craftolearn-offline-labs-v1');
      const assetUrls = [
        project.coverImage,
        project.thumbnail,
        project.wiringInformation?.diagram,
        ...(project.buildSteps || []).map((s) => s.image),
      ].filter((u): u is string => Boolean(u && u.startsWith('http')));
      await Promise.allSettled(assetUrls.map((url) => cache.add(url)));
    } catch {
      // Cache API best-effort only
    }
  }
  return payload;
}

export function removeOfflineSavedLab(slug: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${OFFLINE_LAB_PREFIX}${slug}`);
  } catch {
    // Ignore
  }
}
