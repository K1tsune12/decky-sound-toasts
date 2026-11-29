// Replaces Steam's notification sound with a custom, per-category one by
// wrapping NotificationStore.PlayNotificationSound(e). That method lives on the
// store prototype (writable + configurable) and receives the notification, whose
// `e.eType` is our category key. When a category has a custom sound enabled we
// play ours and skip the original (suppressing the native sound); otherwise we
// call through untouched.
//
// Sound files are read by the Python backend and returned as data: URIs (CEF
// can't load raw filesystem paths in <audio>), cached in memory for instant
// playback. All hooking is wrapped so a failure never blocks the plugin load.
// (ProcessNotification is deliberately not patched — it's a read-only,
// non-configurable property on the store.)

import { call } from '@decky/api';

import { SoundCategory, categoryForEType } from './categories';
import { effectiveVolume, getSettings } from './settings';

declare global {
  interface Window {
    NotificationStore: any;
  }
}

interface SoundDataRes {
  ok: boolean;
  uri?: string;
  error?: string;
}

const PROP = 'PlayNotificationSound';
// Steam plays a separate native "shutter" sound here (gated by the
// enable_screenshot_sound client setting), independent of the toast.
const SCREENSHOT_PROP = 'OnScreenshotStarted';

/** Whether Decky Trophy Toasts currently owns the achievement sound. Older
 *  versions only expose `active` and always swallow Steam's achievement sound. */
function trophyToastsOwnsSound(): boolean {
  try {
    const api = (window as any).__kitsuneAchievementToasts;
    if (!api) return false;
    if (typeof api.handlesAchievementSound === 'function') return !!api.handlesAchievementSound();
    return !!api.active;
  } catch {
    return false;
  }
}

// Walk the prototype chain to find the object that actually owns `prop`.
function findOwner(obj: any, prop: string): any {
  let o = obj;
  while (o) {
    if (Object.prototype.hasOwnProperty.call(o, prop)) return o;
    o = Object.getPrototypeOf(o);
  }
  return null;
}

export class SoundCustomizer {
  private restore?: () => void;
  private restoreScreenshot?: () => void;
  private audio?: HTMLAudioElement;
  // path -> data: URI (loaded via the backend)
  private cache = new Map<string, string>();
  private loading = new Set<string>();

  init(): boolean {
    try {
      const store = window.NotificationStore;
      if (!store) {
        console.warn('[sound-toasts] NotificationStore missing; sound disabled');
        return false;
      }

      const owner = findOwner(store, PROP);
      const orig = owner?.[PROP];
      if (typeof orig !== 'function') {
        console.warn('[sound-toasts] PlayNotificationSound not found; sound disabled');
        return false;
      }

      const desc = Object.getOwnPropertyDescriptor(owner, PROP);
      const self = this;
      // Unloading only goes inert when another plugin patched on top of us; putting
      // `orig` back then would also tear that plugin's hook out of the chain.
      let live = true;

      const patched = function (this: any, ...args: any[]) {
        try {
          if (live && self.handleAndMaybeSuppress(args)) return; // custom sound played
        } catch (e) {
          console.error('[sound-toasts] sound handler error', e);
        }
        return orig.apply(this, args);
      };
      try {
        patched.toString = () => orig.toString();
      } catch {
        /* ignore */
      }

      if (desc && (desc.writable || typeof desc.set === 'function')) {
        owner[PROP] = patched;
        this.restore = () => {
          live = false;
          if (owner[PROP] === patched) owner[PROP] = orig;
        };
      } else if (!desc || desc.configurable) {
        Object.defineProperty(owner, PROP, {
          value: patched,
          writable: true,
          configurable: true,
          enumerable: desc?.enumerable ?? false,
        });
        this.restore = () => {
          live = false;
          if (owner[PROP] !== patched) return;
          if (desc) Object.defineProperty(owner, PROP, desc);
          else delete owner[PROP];
        };
      } else {
        console.warn('[sound-toasts] PlayNotificationSound is read-only & non-configurable; sound disabled');
        return false;
      }

      // Also suppress Steam's native screenshot "shutter" sound when a custom
      // screenshot sound is set — ours plays via the toast, so without this you'd
      // hear BOTH. Survives Steam updates that re-enable enable_screenshot_sound.
      this.hookScreenshotShutter(store);

      // Warm the cache for every enabled category so real notifications play instantly.
      this.preloadEnabled();
      return true;
    } catch (e) {
      console.error('[sound-toasts] failed to hook PlayNotificationSound; sound disabled', e);
      return false;
    }
  }

  /** Suppress the native screenshot shutter sound when a custom one is configured. */
  private hookScreenshotShutter(store: any): void {
    try {
      const owner = findOwner(store, SCREENSHOT_PROP);
      const orig = owner?.[SCREENSHOT_PROP];
      if (typeof orig !== 'function') return;
      let live = true;

      const patched = function (this: any, ...args: any[]) {
        try {
          const s = getSettings();
          if (!live) return orig.apply(this, args);
          const cfg = s.sounds.screenshots;
          if (s.soundEnabled && cfg?.enabled && cfg.path) return; // suppress; custom plays via toast
        } catch (e) {
          console.error('[sound-toasts] screenshot shutter handler error', e);
        }
        return orig.apply(this, args);
      };
      try {
        patched.toString = () => orig.toString();
      } catch {
        /* ignore */
      }

      const desc = Object.getOwnPropertyDescriptor(owner, SCREENSHOT_PROP);
      if (desc && (desc.writable || typeof desc.set === 'function')) {
        owner[SCREENSHOT_PROP] = patched;
        this.restoreScreenshot = () => {
          live = false;
          if (owner[SCREENSHOT_PROP] === patched) owner[SCREENSHOT_PROP] = orig;
        };
      } else if (!desc || desc.configurable) {
        Object.defineProperty(owner, SCREENSHOT_PROP, {
          value: patched,
          writable: true,
          configurable: true,
          enumerable: desc?.enumerable ?? false,
        });
        this.restoreScreenshot = () => {
          live = false;
          if (owner[SCREENSHOT_PROP] !== patched) return;
          if (desc) Object.defineProperty(owner, SCREENSHOT_PROP, desc);
          else delete owner[SCREENSHOT_PROP];
        };
      }
    } catch (e) {
      console.error('[sound-toasts] failed to hook OnScreenshotStarted', e);
    }
  }

  /** Load (and cache) the data: URI for a filesystem path. Safe to call repeatedly. */
  async preload(path: string): Promise<string | undefined> {
    if (!path) return undefined;
    const cached = this.cache.get(path);
    if (cached) return cached;
    if (this.loading.has(path)) return undefined;
    this.loading.add(path);
    try {
      const res = await call<[string], SoundDataRes>('read_sound_data_uri', path);
      if (res?.ok && res.uri) {
        this.cache.set(path, res.uri);
        return res.uri;
      }
      console.warn(`[sound-toasts] could not load sound "${path}": ${res?.error}`);
      return undefined;
    } catch (e) {
      console.error('[sound-toasts] backend read_sound_data_uri failed', e);
      return undefined;
    } finally {
      this.loading.delete(path);
    }
  }

  private preloadEnabled(): void {
    const s = getSettings();
    for (const cfg of Object.values(s.sounds)) {
      if (cfg.enabled && cfg.path) void this.preload(cfg.path);
    }
  }

  /** @returns true if we played a custom sound and the native one should be suppressed. */
  private handleAndMaybeSuppress(args: any[]): boolean {
    const notification = args?.[0];
    const eType: number | undefined = notification?.eType;
    const s = getSettings();

    if (s.debugLogEType) {
      console.log(`[sound-toasts] PlayNotificationSound eType=${eType} -> ${categoryForEType(eType)}`);
    }

    if (!s.soundEnabled) return false;

    const category = categoryForEType(eType);
    // Decky Trophy Toasts plays its own achievement sound and swallows Steam's
    // further down this same chain: pass the call on without playing ours. If its
    // sound cannot play it replays this call with the claim released, so ours
    // (or Steam's) still plays as the fallback.
    if (category === 'achievements' && trophyToastsOwnsSound()) return false;
    const cfg = s.sounds[category];
    if (!cfg?.enabled || !cfg.path) return false;

    const uri = this.cache.get(cfg.path);
    if (!uri) {
      // Not cached yet — kick off a load for next time and let the native sound play now.
      void this.preload(cfg.path);
      return false;
    }
    this.playUri(uri, effectiveVolume(cfg.volume));
    return true;
  }

  /** Play the sound configured for a category (used by the "Test" buttons). */
  async playCategory(category: SoundCategory): Promise<void> {
    const cfg = getSettings().sounds[category];
    if (!cfg?.path) return;
    const uri = this.cache.get(cfg.path) ?? (await this.preload(cfg.path));
    if (uri) this.playUri(uri, effectiveVolume(cfg.volume));
  }

  private playUri(uri: string, volume: number): void {
    try {
      if (!this.audio) this.audio = new Audio();
      this.audio.src = uri;
      this.audio.volume = Math.max(0, Math.min(1, volume));
      this.audio.currentTime = 0;
      void this.audio.play();
    } catch (e) {
      console.error('[sound-toasts] failed to play sound', e);
    }
  }

  deinit(): void {
    try {
      this.restore?.();
    } catch (e) {
      console.error('[sound-toasts] failed to restore PlayNotificationSound', e);
    }
    try {
      this.restoreScreenshot?.();
    } catch (e) {
      console.error('[sound-toasts] failed to restore OnScreenshotStarted', e);
    }
    this.restore = undefined;
    this.restoreScreenshot = undefined;
    this.audio = undefined;
    this.cache.clear();
    this.loading.clear();
  }
}
