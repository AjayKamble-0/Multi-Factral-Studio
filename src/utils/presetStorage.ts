import type { Dimension } from '../engines/dimensions';
import type { FractalParams } from '../engines/types';

export interface SavedPreset {
  id: string;
  name: string;
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  customFormula?: string | null;
  createdAt: number;
}

const STORAGE_KEY = 'mfs_saved_presets_v1';

function isValidPreset(item: unknown): item is SavedPreset {
  if (!item || typeof item !== 'object') return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.dimension === 'string' &&
    typeof p.algorithmId === 'string' &&
    typeof p.params === 'object' &&
    p.params !== null
  );
}

export function loadSavedPresets(): SavedPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset);
  } catch {
    return [];
  }
}

function persistPresets(presets: SavedPreset[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function saveNewPreset(
  name: string,
  dimension: Dimension,
  algorithmId: string,
  params: FractalParams,
  customFormula?: string | null,
): SavedPreset[] {
  const existing = loadSavedPresets();
  const entry: SavedPreset = {
    id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || `${algorithmId} Preset`,
    dimension,
    algorithmId,
    params: { ...params },
    customFormula: customFormula ?? null,
    createdAt: Date.now(),
  };
  const next = [entry, ...existing];
  persistPresets(next);
  return next;
}

export function renameSavedPreset(id: string, newName: string): SavedPreset[] {
  const clean = newName.trim();
  const existing = loadSavedPresets();
  if (!clean) return existing;
  const next = existing.map((p) => (p.id === id ? { ...p, name: clean } : p));
  persistPresets(next);
  return next;
}

export function deleteSavedPreset(id: string): SavedPreset[] {
  const existing = loadSavedPresets();
  const next = existing.filter((p) => p.id !== id);
  persistPresets(next);
  return next;
}
