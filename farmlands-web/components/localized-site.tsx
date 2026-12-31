"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { translate, useLocale, type Locale } from "@/lib/i18n";

/**
 * Compatibility adapter for existing hard-coded UI copy.
 * It only translates exact, known interface strings in rendered text, placeholders,
 * aria-labels, and titles. Backend/user-provided text stays in its source language.
 * New feature code should use useTranslate() directly rather than depend on this.
 */
export function LocalizedSite({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const root = useRef<HTMLDivElement>(null);
  const language = useRef<Locale>(locale);
  const sourceText = useRef(new WeakMap<Text, { original: string; displayed: string }>());
  const sourceAttrs = useRef(new WeakMap<Element, Record<string, { original: string; displayed: string }>>());

  useEffect(() => {
    language.current = locale;
    const element = root.current;
    if (!element) return;

    function updateText(node: Text) {
      if (node.parentElement?.closest("[data-i18n-ignore], script, style, textarea, [contenteditable='true']")) return;
      const value = node.nodeValue ?? "";
      const history = sourceText.current.get(node);
      const original = !history || value !== history.displayed ? value : history.original;
      const displayed = translate(original, language.current);
      sourceText.current.set(node, { original, displayed });
      if (value !== displayed) node.nodeValue = displayed;
    }
    function updateAttrs(node: Element) {
      if (node.closest("[data-i18n-ignore]")) return;
      const attrs = sourceAttrs.current.get(node) ?? {};
      for (const key of ["placeholder", "aria-label", "title"]) {
        const value = node.getAttribute(key);
        if (value === null) continue;
        const history = attrs[key];
        const original = !history || history.displayed !== value ? value : history.original;
        const displayed = translate(original, language.current);
        attrs[key] = { original, displayed };
        if (value !== displayed) node.setAttribute(key, displayed);
      }
      sourceAttrs.current.set(node, attrs);
    }
    function translateTree(node: Node) {
      if (node.nodeType === Node.TEXT_NODE) {
        updateText(node as Text);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (el.closest("[data-i18n-ignore]")) return;
      updateAttrs(el);
      for (const child of Array.from(el.childNodes)) translateTree(child);
    }

    translateTree(element);
    const observer = new MutationObserver((records) => {
      // Observe subsequent React renders and newly loaded API screens.
      for (const record of records) {
        if (record.type === "characterData") updateText(record.target as Text);
        else if (record.type === "attributes") updateAttrs(record.target as Element);
        else for (const node of Array.from(record.addedNodes)) translateTree(node);
      }
    });
    observer.observe(element, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder", "aria-label", "title"],
    });
    return () => observer.disconnect();
  }, [locale]);

  return <div className="farmLocalizedRoot" ref={root}>{children}</div>;
}
