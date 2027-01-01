# Phase 2: localization foundation

UI copy is rendered with React's locale context, including Radix dialogs.
There is no DOM mutation observer. The locale files in `lib/locales/` have
matching English-source keys across en, te, hi, ta and ml. Add new keys to
all five dictionaries. Use `useTranslate()` for UI text, and interpolate
names or values with named placeholders rather than translating user data.

The navbar preserves its rotating greeting until the user explicitly
chooses a locale. The selection is retained in localStorage and updates the
document language. Profile editing also offers all five languages and applies
the selection after a successful save. Profile preference synchronization
across devices is not part of this initial change.

Remaining work: complete specialized field/enum and API error translations,
localize transactional emails/SMS and review regional wording with native
speakers. Product titles, farmer names, descriptions and messages remain
in the language entered by their authors. Google sign-in UI is provider-owned.

The browser suite checks language persistence/responsive layout, dictionary
key parity and translated market/auth-dialog content across all five languages.
