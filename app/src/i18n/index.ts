import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { cs, type Dict } from './cs';
import { en } from './en';

export type Lang = 'cs' | 'en';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'cs', label: 'Čeština' },
  { id: 'en', label: 'English' },
];

const dicts: Record<Lang, Dict> = { cs, en };

function deviceLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode;
    return code === 'cs' || code === 'sk' ? 'cs' : 'en';
  } catch {
    return 'en';
  }
}

let current: Lang = deviceLang();
const listeners = new Set<() => void>();

export function setLang(l: Lang) {
  if (l === current) return;
  current = l;
  listeners.forEach((f) => f());
}

export function getLang(): Lang {
  return current;
}

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TKey = Leaves<Dict>;

export function t(key: TKey, params?: Record<string, string | number>): string {
  const parts = key.split('.');
  let v: unknown = dicts[current];
  for (const p of parts) v = (v as Record<string, unknown>)?.[p];
  let s = typeof v === 'string' ? v : key;
  if (params) for (const [k, val] of Object.entries(params)) s = s.split(`{{${k}}}`).join(String(val));
  return s;
}

/** Hook – překreslí komponentu při změně jazyka. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current,
  );
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 60) return t('time.s', { n: s });
  if (s < 3600) return t('time.min', { n: Math.ceil(s / 60) });
  return t('time.h', { n: Math.round(s / 360) / 10 });
}

export function formatDistance(m: number): string {
  if (m < 1000) return t('time.m', { n: Math.round(m) });
  return t('time.km', { n: (m / 1000).toFixed(1) });
}

export function formatNumber(n: number): string {
  if (n >= 100_000) return `${Math.floor(n / 1000)}k`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.floor(n));
}
