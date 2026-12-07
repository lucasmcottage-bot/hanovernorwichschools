import type { Conversation, Settings, ThemeMode } from '../types';

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable — non-fatal
  }
}

export function loadSettings(): Settings {
  const s = loadJSON<Partial<Settings>>('wc:settings', {});
  const localLayout=loadJSON<unknown>('nexus:device-layout-json',null);
  let deviceLayout=localLayout;try{deviceLayout=localStorage.getItem('nexus:device-layout')??s.layout;}catch{}
  return {
    theme: (['light', 'dark', 'christmas', 'halloween', 'ocean', 'rose', 'midnight', 'forest', 'sunset'] as ThemeMode[]).includes(s.theme as ThemeMode)
      ? (s.theme as ThemeMode)
      : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    layout: deviceLayout === 'phone' || deviceLayout === 'laptop' ? deviceLayout : 'auto',
    folders: Array.isArray(s.folders) ? s.folders.filter(f => typeof f === 'string') : [],
    complexity: s.complexity === 'simple' || s.complexity === 'detailed' ? s.complexity : 'normal',
    fontFamily: s.fontFamily === 'inter' || s.fontFamily === 'mono' ? s.fontFamily : 'system',
    fontSize: s.fontSize === 'small' || s.fontSize === 'large' ? s.fontSize : 'medium',
    boldText: s.boldText === true,
    textColor: typeof s.textColor === 'string' ? s.textColor : 'auto',
    accentColor: typeof s.accentColor === 'string' ? s.accentColor : 'auto',
    animations: s.animations !== false,
    vibration: s.vibration === true,
  };
}

export function loadConversations(): Conversation[] {
  const convos = loadJSON<Conversation[]>('wc:conversations', []);
  return Array.isArray(convos)
    ? convos.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
    : [];
}
