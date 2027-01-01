"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe2 } from "lucide-react";
import { LANGUAGES, useLocale, useTranslate } from "@/lib/i18n";

// Kannada is part of the rotating greeting requested by the product owner;
// it is not currently a selectable app language.
const ROTATING_LABELS = ["Language", "భాష", "ಭಾಷೆ", "மொழி", "भाषा", "ഭാഷ"];

export function LanguageSwitcher({
  onSelect,
  busy = false,
}: {
  onSelect?: (locale: (typeof LANGUAGES)[number]["code"]) => void;
  busy?: boolean;
}) {
  const { locale, selected, setLocale } = useLocale();
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) return;
    const timer = window.setInterval(
      () => setStep((current) => (current + 1) % ROTATING_LABELS.length),
      1800,
    );
    return () => window.clearInterval(timer);
  }, [selected]);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open]);

  const display = selected
    ? (LANGUAGES.find((language) => language.code === locale)?.nativeName ??
      "English")
    : ROTATING_LABELS[step];

  return (
    <div className="farmLanguage" ref={root} data-i18n-ignore>
      <button
        type="button"
        className="farmLanguageButton"
        aria-label={t("Choose language")}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        <Globe2 size={18} aria-hidden="true" />
        <span key={display} className="farmLanguageName">
          {display}
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="farmLanguageMenu"
          role="listbox"
          aria-label={t("Choose language")}
        >
          <div className="farmLanguageHeading">{t("Choose language")}</div>
          {LANGUAGES.map((language) => (
            <button
              type="button"
              key={language.code}
              role="option"
              aria-selected={locale === language.code}
              className="farmLanguageOption"
              onClick={() => {
                (onSelect ?? setLocale)(language.code);
                setOpen(false);
              }}
            >
              <span className="farmLanguageNative" lang={language.code}>
                {language.nativeName}
              </span>
              <span className="farmLanguageEnglish">{language.name}</span>
              {locale === language.code && (
                <Check size={16} aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
