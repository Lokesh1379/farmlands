"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export const LANGUAGES = [
  { code: "en", name: "English", nativeName: "English", label: "Language" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", label: "భాష" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", label: "भाषा" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", label: "மொழி" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", label: "ഭാഷ" },
] as const;
export type Locale = (typeof LANGUAGES)[number]["code"];
const STORAGE_KEY = "farmland.language";
export const isLocale = (value: unknown): value is Locale =>
  LANGUAGES.some(({ code }) => code === value);

// English source phrases are stable UI keys, never API identifiers or user data.
import en from "./locales/en.json";
import te from "./locales/te.json";
import hi from "./locales/hi.json";
import ta from "./locales/ta.json";
import ml from "./locales/ml.json";
const dictionaries: Record<Locale, Record<string, string>> = {
  en,
  te,
  hi,
  ta,
  ml,
};

export function translate(
  source: string,
  language: Locale,
  values: Record<string, string | number> = {},
): string {
  // Preserve whitespace on mixed text nodes, such as "Welcome, " followed by a name.
  const prefix = source.match(/^\s*/)?.[0] ?? "";
  const suffix = source.match(/\s*$/)?.[0] ?? "";
  const key = source.trim();
  const exact = Object.hasOwn(dictionaries[language], key)
    ? dictionaries[language][key]
    : undefined;
  const message = exact ? prefix + exact + suffix : source;
  return message.replace(/\{(\w+)\}/g, (token, field: string) =>
    Object.hasOwn(values, field) ? String(values[field]) : token,
  );
}

type LocaleState = {
  locale: Locale;
  selected: boolean;
  setLocale: (locale: Locale) => void;
};
const LocaleContext = createContext<LocaleState | null>(null);
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, updateLocale] = useState<Locale>("en");
  const [selected, setSelected] = useState(false);
  useEffect(() => {
    try {
      const linkLocale = ["/verify-email", "/reset-password"].includes(
        location.pathname,
      )
        ? new URLSearchParams(location.search).get("lang")
        : null;
      const stored = isLocale(linkLocale)
        ? linkLocale
        : localStorage.getItem(STORAGE_KEY);
      if (isLocale(stored)) {
        updateLocale(stored);
        if (isLocale(linkLocale)) localStorage.setItem(STORAGE_KEY, linkLocale);
        setSelected(true);
      }
    } catch {
      /* Private browsing can restrict storage. */
    }
  }, []);
  const setLocale = useCallback((next: Locale) => {
    updateLocale(next);
    setSelected(true);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* harmless */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <LocaleContext.Provider value={{ locale, selected, setLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}
export function useLocale() {
  const state = useContext(LocaleContext);
  if (!state) throw new Error("useLocale must be used inside LocaleProvider");
  return state;
}
export function useTranslate() {
  const { locale } = useLocale();
  return (source: string, values?: Record<string, string | number>) =>
    translate(source, locale, values);
}
