import { describe, expect, it } from "vitest";
import { accountEmailTemplate } from "./account-email.template.js";
import { supportedLocales } from "../../../localization/locale.js";

describe("localized account emails", () => {
  it.each(supportedLocales)("renders verification and reset email in %s", (locale) => {
    for (const kind of ["verify", "reset"] as const) {
      const content = accountEmailTemplate({
        kind, locale, firstName: "<script> & Farmer",
        url: "https://example.test/auth?token=abc&lang=" + locale, expiresInMinutes: 15,
      });
      expect(content.html).toContain('lang="' + locale + '"');
      expect(content.html).not.toContain("<script>");
      expect(content.html).toContain("&lt;script&gt; &amp; Farmer");
      expect(content.html).toContain("token=abc&amp;lang=");
      expect(content.text).toContain("token=abc&lang=");
      expect(content.text).toContain("15");
      if (locale !== "en") expect(content.subject).not.toMatch(/^(Verify your|Reset your)/);
    }
  });
  it("falls back to English for an unsupported legacy locale", () => {
    expect(accountEmailTemplate({ kind: "reset", locale: "xx", firstName: "Farmer", url: "https://example.test", expiresInMinutes: 15 }).subject).toBe("Reset your FarmLand password");
  });
});
