import { useSyncExternalStore } from 'react';

export type Theme = 'auto' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

const STORAGE_KEY = 'tacker.theme';
const LIGHT_CLASS = 'theme-light';
const SYSTEM_QUERY = '(prefers-color-scheme: light)';
const listeners = new Set<() => void>();
let watchingSystem = false;

let cached: { theme: Theme; resolved: ResolvedTheme } = { theme: 'auto', resolved: 'dark' };

function emit() {
  for (const listener of listeners) listener();
}

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'auto' || stored === 'dark' || stored === 'light') return stored;
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function systemTheme(): ResolvedTheme {
  return window.matchMedia(SYSTEM_QUERY).matches ? 'light' : 'dark';
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  return theme === 'auto' ? systemTheme() : theme;
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle(LIGHT_CLASS, resolveTheme(theme) === 'light');
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Preference stays in memory for this session if storage is unavailable.
  }
  applyTheme(theme);
  emit();
}

export function watchSystemTheme() {
  if (watchingSystem) return;
  watchingSystem = true;
  const media = window.matchMedia(SYSTEM_QUERY);
  media.addEventListener('change', () => {
    if (readTheme() === 'auto') {
      applyTheme('auto');
      emit();
    }
  });
}

function snapshot() {
  const theme = readTheme();
  const resolved = resolveTheme(theme);
  if (cached.theme !== theme || cached.resolved !== resolved) {
    cached = { theme, resolved };
  }
  return cached;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const serverSnapshot = { theme: 'auto' as const, resolved: 'dark' as const };

export function useTheme() {
  const { theme, resolved } = useSyncExternalStore(subscribe, snapshot, () => serverSnapshot);
  return { theme, resolved, setTheme };
}
