import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { getLang, setLang, type Lang } from '@/i18n';

interface Settings {
  loaded: boolean;
  lang: Lang;
  lowPower: boolean;
  /** Simulovaná chůze místo GPS (jen pro testování / demo). */
  simulate: boolean;
  /** V simulaci: klepnutí na mapu = jdi sem. */
  walkOnTap: boolean;
  onboarded: boolean;
  load(): Promise<void>;
  set(patch: Partial<Omit<Settings, 'loaded' | 'load' | 'set'>>): void;
}

const KEY = 'gg.settings.v1';

export const useSettings = create<Settings>((set, get) => ({
  loaded: false,
  lang: getLang(),
  lowPower: false,
  simulate: false,
  walkOnTap: true,
  onboarded: false,
  async load() {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        set({ ...saved });
        if (saved.lang) setLang(saved.lang);
      }
    } catch {
      /* výchozí nastavení */
    }
    set({ loaded: true });
  },
  set(patch) {
    set(patch);
    if (patch.lang) setLang(patch.lang);
    const { lang, lowPower, simulate, walkOnTap, onboarded } = get();
    AsyncStorage.setItem(KEY, JSON.stringify({ lang, lowPower, simulate, walkOnTap, onboarded })).catch(
      () => undefined,
    );
  },
}));
