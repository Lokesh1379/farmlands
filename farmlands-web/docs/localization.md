# Phase 2: localization

UI copy is rendered with React's locale context, including Radix dialogs.
There is no DOM mutation observer. The locale files in `lib/locales/` have
matching English-source keys across en, te, hi, ta and ml. Add new keys to
all five dictionaries. Use `useTranslate()` for UI text, and interpolate
names or values with named placeholders rather than translating user data.
Record formatting translates known enum fields only; it preserves entered names.

## Preference policy

Guests start with English and a rotating navbar greeting until selection.
Browser preferences are saved locally. Once signed in, the account's stored
language takes precedence, including on a new device. A navbar change is
saved via the authenticated profile PATCH before applying it; unsuccessful
writes show an error. Registration initializes the account with the selected
language. Profile editing also supports all five. Unsupported historical
values display English; new registration/profile inputs accept only supported codes.

## Errors and notifications

The web client translates common API errors by known text/code and gives
localized status-based fallback messages for unmapped errors. English keeps
the original validation details. API response shapes/statuses remain stable;
third-party/raw API users still receive the original backend messages.

Registration verification, verification resend, and password reset emails
use account language and include a language hint on their links. SMS OTP
creation stores the selected locale on the challenge so resend uses the same
template. Configure provider-approved `MSG91_TEMPLATE_ID_TE`,
`MSG91_TEMPLATE_ID_HI`, `MSG91_TEMPLATE_ID_TA`, `MSG91_TEMPLATE_ID_ML` in the
backend environment; if absent, the existing `MSG91_TEMPLATE_ID` is used.
The regional templates must use the existing OTP variable. No template IDs
are embedded in the repository. Live email/SMS sending needs real credentials
and approved templates; local testing uses mocks. Admin invitation email and
Google-owned sign-in control are outside this pass.

## Validation

Automated checks cover all five language catalogs, market/auth-dialog text,
mobile layout, account preference across independent browser contexts, and
localized authentication errors. Backend checks cover language validation,
account persistence, verification/reset email content and OTP locale.
Native-speaker review, detailed API field validation translations, remaining
specialized record/audit labels, and live provider delivery verification are
still recommended before production rollout.
