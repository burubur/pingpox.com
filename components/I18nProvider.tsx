"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LANG, LANG_STORAGE_KEY, isLang, translate, type Lang, type MessageKey, type Vars } from "@/lib/i18n";

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Vars) => string;
};

const I18nContext = createContext<I18n>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (key, vars) => translate(DEFAULT_LANG, key, vars),
});

/** Saved choice, or a `?lang=en` link; null when neither is set. */
function readStoredLang(): Lang | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("lang");
    if (isLang(fromUrl)) return fromUrl;
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    // Storage can be blocked; fall back to the default.
  }
  return null;
}

/**
 * Language for the whole app. Pages stay statically generated in Indonesian (the default);
 * after hydration the saved choice is applied, so the first paint always matches the static HTML.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore blocked storage; the choice still applies to this visit.
    }
  }, []);

  useEffect(() => {
    const stored = readStoredLang();
    if (stored) setLang(stored);
  }, [setLang]);

  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}

/** Inline message for server components: `<T k="results.title" />`. */
export function T({ k, v }: { k: MessageKey; v?: Vars }) {
  return <>{useI18n().t(k, v)}</>;
}
