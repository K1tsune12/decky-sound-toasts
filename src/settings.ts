// Settings model + persistence.
//
// We persist in localStorage because SteamUI keeps it across sessions and it
// avoids a backend round-trip for something this small. If you later want the
// settings to be shared/backed-up, move this to the Python backend via
// @decky/api `call`/`callable` and decky.DECKY_PLUGIN_SETTINGS_DIR.

import { CATEGORY_ORDER, SoundCategory } from './categories';

/** Per-category custom sound. */
export interface CategorySound {
  enabled: boolean;
  /** Absolute filesystem path chosen via the file picker. Empty = no sound. */
  path: string;
  /** Playback volume, 0..1. */
  volume: number;
}

export interface NotifSettings {
  /** Master switch for custom sounds. */
  soundEnabled: boolean;
  /** Per-category sound config. */
  sounds: Record<SoundCategory, CategorySound>;
  /** Log each incoming notification's eType to the console (helps mapping). */
  debugLogEType: boolean;
  /** Master volume, 0..100. Scales every category's own volume. */
  masterVolume: number;
}

function defaultCategorySound(): CategorySound {
  return { enabled: false, path: '', volume: 0.6 };
}

function defaultSounds(): Record<SoundCategory, CategorySound> {
  return CATEGORY_ORDER.reduce(
    (acc, c) => {
      acc[c] = defaultCategorySound();
      return acc;
    },
    {} as Record<SoundCategory, CategorySound>,
  );
}

export const DEFAULT_SETTINGS: NotifSettings = {
  soundEnabled: false,
  sounds: defaultSounds(),
  debugLogEType: false,
  masterVolume: 100,
};

const STORAGE_KEY = 'sound-toasts:settings';

// Simple pub/sub in case future features want to react to settings changes.
type Listener = (s: NotifSettings) => void;
const listeners = new Set<Listener>();

let cache: NotifSettings | null = null;

// Deep-ish merge so newly added categories/fields get their defaults filled in
// for users upgrading from an older saved blob.
function hydrate(raw: Partial<NotifSettings>): NotifSettings {
  const sounds = { ...defaultSounds(), ...(raw.sounds ?? {}) };
  for (const c of CATEGORY_ORDER) {
    sounds[c] = { ...defaultCategorySound(), ...(sounds[c] ?? {}) };
  }
  return { ...DEFAULT_SETTINGS, ...raw, sounds };
}

/** Final playback volume (0..1) for a category volume, after the master volume. */
export function effectiveVolume(categoryVolume: number): number {
  const master = getSettings().masterVolume;
  const scale = typeof master === 'number' && Number.isFinite(master) ? master / 100 : 1;
  return categoryVolume * scale;
}

export function getSettings(): NotifSettings {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cache = raw ? hydrate(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
  } catch {
    cache = { ...DEFAULT_SETTINGS };
  }
  return cache;
}

export function saveSettings(patch: Partial<NotifSettings>): NotifSettings {
  const next = { ...getSettings(), ...patch };
  cache = next;
  persist(next);
  return next;
}

/** Update a single category's sound config and persist. */
export function saveCategorySound(category: SoundCategory, patch: Partial<CategorySound>): NotifSettings {
  const current = getSettings();
  const next: NotifSettings = {
    ...current,
    sounds: { ...current.sounds, [category]: { ...current.sounds[category], ...patch } },
  };
  cache = next;
  persist(next);
  return next;
}

function persist(next: NotifSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore write failures (private mode / quota) — cache still holds the value
  }
  listeners.forEach((l) => l(next));
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
