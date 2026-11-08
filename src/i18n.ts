// Minimal i18n: English + Brazilian Portuguese. The language follows Steam's
// UI language (Portuguese -> pt-BR, anything else -> English).

import { useEffect, useReducer } from 'react';

export type Lang = 'en' | 'pt-BR';

const en = {
  'lang.title': 'Language',
  'lang.label': 'Language',
  'lang.auto': 'Automatic ({lang})',
  // categories
  'category.messages': 'Messages',
  'category.achievements': 'Achievements',
  'category.screenshots': 'Screenshots',
  'category.friendOnline': 'Friend online',
  'category.friendInGame': 'Friend in-game',
  'category.general': 'General (everything else)',

  // per-category section
  'row.sound': 'Sound',
  'row.chooseSound': 'Choose a sound',
  'row.noSound': 'No sound',
  'row.customNamed': 'Custom: {file}',
  'row.customFile': 'Custom file…',
  'row.changeFile': 'Change file…',
  'row.volume': 'Volume',
  'row.test': 'Test',
  'row.edit': 'Edit',
  'modal.close': 'Close',

  // built-in sounds, by file id (looked up by builtinSoundName)
  'sound.alert': 'Alert',
  'sound.chime': 'Chime',
  'sound.knock': 'Knock',
  'sound.marimba': 'Marimba',
  'sound.ping': 'Ping',
  'sound.pop': 'Pop',

  // main panel
  'main.title': 'Custom sounds',
  'main.enable': 'Enable custom notification sounds',
  'main.masterVolume': 'Master volume',
  'main.masterVolumeDesc': "Scales every category's volume.",
  'main.categories': 'Categories',
  'advanced.title': 'Advanced',
  'main.debug': 'Debug: log eType to console',
  'main.debugDesc': "Prints each notification's type id — use it to confirm the category mapping.",
  'preview.title': 'Preview',
  'preview.toastBody': 'This is a test notification.',
  'preview.send': 'Send test notification',
};

export type Key = keyof typeof en;

const ptBR: Record<Key, string> = {
  'lang.title': 'Idioma',
  'lang.label': 'Idioma',
  'lang.auto': 'Automático ({lang})',
  'category.messages': 'Mensagens',
  'category.achievements': 'Conquistas',
  'category.screenshots': 'Capturas de tela',
  'category.friendOnline': 'Amigo ficou online',
  'category.friendInGame': 'Amigo entrou em jogo',
  'category.general': 'Geral (todo o resto)',

  'row.sound': 'Som',
  'row.chooseSound': 'Escolha um som',
  'row.noSound': 'Sem som',
  'row.customNamed': 'Personalizado: {file}',
  'row.customFile': 'Arquivo personalizado…',
  'row.changeFile': 'Trocar arquivo…',
  'row.volume': 'Volume',
  'row.test': 'Testar',
  'row.edit': 'Editar',
  'modal.close': 'Fechar',

  'sound.alert': 'Alerta',
  'sound.chime': 'Sino',
  'sound.knock': 'Batida',
  'sound.marimba': 'Marimba',
  'sound.ping': 'Ping',
  'sound.pop': 'Pop',

  'main.title': 'Sons personalizados',
  'main.enable': 'Ativar sons de notificação personalizados',
  'main.masterVolume': 'Volume geral',
  'main.masterVolumeDesc': 'Ajusta o volume de todas as categorias.',
  'main.categories': 'Categorias',
  'advanced.title': 'Avançado',
  'main.debug': 'Depuração: registrar o eType no console',
  'main.debugDesc': 'Mostra o ID do tipo de cada notificação, útil para conferir o mapeamento das categorias.',
  'preview.title': 'Prévia',
  'preview.toastBody': 'Esta é uma notificação de teste.',
  'preview.send': 'Enviar notificação de teste',
};

const TABLES: Record<Lang, Record<Key, string>> = { en, 'pt-BR': ptBR };

let current: Lang = 'en';
const listeners = new Set<() => void>();

export function t(key: Key, vars?: Record<string, string | number>): string {
  let text = TABLES[current][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
  return text;
}

/** Name of a bundled sound; falls back to the name the backend derived from the file. */
export function builtinSoundName(id: string, fallback: string): string {
  const key = `sound.${id}`;
  return key in en ? t(key as Key) : fallback;
}

async function steamLanguage(): Promise<Lang> {
  try {
    const lang: string = await (window as any).SteamClient.Settings.GetCurrentLanguage();
    return lang === 'brazilian' || lang === 'portuguese' ? 'pt-BR' : 'en';
  } catch {
    return 'en';
  }
}

export type LangSetting = 'auto' | Lang;
const SETTING_KEY = 'decky-sound-toasts:lang';

/** Language names are always shown in their own language. */
export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', 'pt-BR': 'Português (Brasil)' };

/** 'auto' follows Steam's language; otherwise the language picked in the panel. */
export function getLangSetting(): LangSetting {
  try {
    const v = localStorage.getItem(SETTING_KEY);
    return v === 'en' || v === 'pt-BR' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** The language Steam itself uses, for the "Automatic" label. */
export const steamLanguageNow = steamLanguage;

async function apply(setting: LangSetting): Promise<void> {
  current = setting === 'auto' ? await steamLanguage() : setting;
  listeners.forEach((l) => l());
}

/** Applies the saved choice (or Steam's language) and re-renders anything using useLanguage(). */
export function initLanguage(): Promise<void> {
  return apply(getLangSetting());
}

export function setLangSetting(setting: LangSetting): Promise<void> {
  try {
    if (setting === 'auto') localStorage.removeItem(SETTING_KEY);
    else localStorage.setItem(SETTING_KEY, setting);
  } catch {
    // only a convenience: the language still changes for this session
  }
  return apply(setting);
}

/** Re-render the calling component when the language changes. */
export function useLanguage(): Lang {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);
  return current;
}
