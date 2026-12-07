"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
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

function readUrlLang(): Lang | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("lang");
    return isLang(fromUrl) ? fromUrl : null;
  } catch {
    return null;
  }
}

function readSavedLang(): Lang | null {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return isLang(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** Drop ?lang= after it has been applied, so a later toggle is not overridden on reload. */
function stripLangParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("lang")) return;
    url.searchParams.delete("lang");
    const search = url.searchParams.toString();
    window.history.replaceState(window.history.state, "", `${url.pathname}${search ? `?${search}` : ""}${url.hash}`);
  } catch {
    // ignore
  }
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
    // A leftover ?lang= must not override this choice on the next reload.
    stripLangParam();
  }, []);

  // Layout effect so this runs before child useEffects (e.g. TournamentBrowser rewriting the query).
  useLayoutEffect(() => {
    const fromUrl = readUrlLang();
    if (fromUrl) {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, fromUrl);
      } catch {
        // Ignore blocked storage; the choice still applies to this visit.
      }
      stripLangParam();
      setLangState(fromUrl);
      return;
    }
    const saved = readSavedLang();
    if (saved) setLangState(saved);
  }, []);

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
