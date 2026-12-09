import { LocalGameApi } from './local';
import { SupabaseGameApi } from './supabase';
import type { GameApi } from './types';

export type { GameApi, CellUpdate } from './types';
export { LocalGameApi } from './local';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Když je v .env nastavený Supabase, hraje se online. Jinak offline demo s boty. */
export function createApi(): GameApi {
  if (URL && KEY) return new SupabaseGameApi(URL, KEY);
  return new LocalGameApi();
}

export const isOnlineConfigured = !!(URL && KEY);
