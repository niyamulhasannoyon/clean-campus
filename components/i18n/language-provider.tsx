"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  formatDate as formatDateHelper,
  formatNumber as formatNumberHelper,
  getDictionary,
  type AppLocale,
  type TranslationDictionary,
} from "@/lib/i18n";
import { getLanguagePreference, saveLanguagePreference } from "@/lib/native";

const LANG_STORAGE_KEY = "cleancampus_lang";

interface LanguageContextValue {
  lang: AppLocale;
  setLang: (next: AppLocale) => void;
  toggleLang: () => void;
  t: TranslationDictionary;
  formatDate: (
    date: string | number | Date,
    options?: Intl.DateTimeFormatOptions,
  ) => string;
  formatNumber: (
    value: number | string,
    options?: Intl.NumberFormatOptions,
  ) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function applyDocumentLanguage(next: AppLocale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = next;
  document.documentElement.dataset.lang = next;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLocale>("en");

  useEffect(() => {
    let active = true;
    let initial: AppLocale = "en";

    try {
      const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (stored === "bn" || stored === "en") {
        initial = stored;
      }
    } catch {
      initial = "en";
    }

    setLangState(initial);
    applyDocumentLanguage(initial);

    void getLanguagePreference().then((nativeLang) => {
      if (!active || !nativeLang) return;
      if (nativeLang !== initial) {
        setLangState(nativeLang);
        applyDocumentLanguage(nativeLang);
        try {
          window.localStorage.setItem(LANG_STORAGE_KEY, nativeLang);
        } catch {
          // Ignore storage errors
        }
      }
    });

    const onStorage = (event: StorageEvent) => {
      if (event.key !== LANG_STORAGE_KEY) return;
      const next: AppLocale = event.newValue === "bn" ? "bn" : "en";
      setLangState(next);
      applyDocumentLanguage(next);
    };

    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setLang = useCallback((next: AppLocale) => {
    setLangState(next);
    applyDocumentLanguage(next);
    void saveLanguagePreference(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "bn" ? "en" : "bn");
  }, [lang, setLang]);

  const value = useMemo<LanguageContextValue>(() => {
    const t = getDictionary(lang);
    return {
      lang,
      setLang,
      toggleLang,
      t,
      formatDate: (date, options) => formatDateHelper(date, lang, options),
      formatNumber: (val, options) => formatNumberHelper(val, lang, options),
    };
  }, [lang, setLang, toggleLang]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}
