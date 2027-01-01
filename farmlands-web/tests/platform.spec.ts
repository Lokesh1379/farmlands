import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const dialog = (p: Page) => p.getByRole("dialog");
async function login(p: Page, role: string) {
  await p.goto("/");
  await button(p, "Sign in").click();
  await p.getByLabel("Email", { exact: true }).fill(role + "@example.test");
  await p.getByLabel("Password", { exact: true }).fill("Harvest2026!");
  await dialog(p).getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(dialog(p)).toBeHidden();
  await expect(p.locator("button.account")).toBeVisible();
}
async function section(p: Page, group: string) {
  await p.goto("/workspace/" + encodeURIComponent(group));
  await expect(
    p.getByRole("heading", { name: group, exact: true }),
  ).toBeVisible();
  await expect(
    p
      .locator(
        ".workspace section .record, .workspace section .empty, .workspace section .paper",
      )
      .first(),
  ).toBeVisible();
  await expect(
    p.getByRole("alert").filter({ hasText: /failed|access|invalid/i }),
  ).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => console.error("client", e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("auth/me"))
      console.log(r.status(), r.url());
  });
});
test("marketplace, search, save, mobile layout and basket", async ({
  page: p,
}) => {
  await p.goto("/");
  await expect(p.locator(".product")).toHaveCount(8);
  const more = p.getByLabel("More categories");
  for (const category of [
    "FIBER_CROPS",
    "PLANTATION_CROPS",
    "MEDICINAL_PLANTS",
  ]) {
    await expect(more.locator(`option[value="${category}"]`)).toHaveCount(1);
  }
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  await p.screenshot({ path: "proof/desktop.png" });
  await button(p, "Fruits").click();
  await expect(p.locator(".product")).toHaveCount(3);
  await button(p, "All produce").click();
  await p.getByLabel("Search produce").fill("Tomato");
  await expect(p.locator(".product")).toHaveCount(1);
  await button(p, "Save Vine Tomatoes").click();
  await p.getByLabel("Saved produce", { exact: true }).click();
  await expect(p.locator(".product")).toHaveCount(1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/");
  await expect(p.locator(".product")).toHaveCount(8);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "proof/mobile.png" });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await button(p, "Choose Vine Tomatoes").click();
  await p.getByRole("button", { name: /Add to basket/ }).click();
  await button(p, "Remove item").click();
  await expect(
    p.getByText("Your basket is empty.", { exact: false }),
  ).toBeVisible();
});
test("buyer checkout and account tools", async ({ page: p }) => {
  await login(p, "customer");
  await button(p, "Choose Vine Tomatoes").click();
  await p.getByLabel("Quantity (kg)").fill("3");
  await p.getByRole("button", { name: /Add to basket/ }).click();
  await button(p, "Checkout").click();
  for (const [key, value] of Object.entries({
    recipientName: "Test Buyer",
    phone: "9000000000",
    addressLine1: "123 Market Street",
    city: "Chittoor",
    district: "Chittoor",
    state: "Andhra Pradesh",
    postalCode: "517001",
  }))
    await dialog(p)
      .locator('[name="' + key + '"]')
      .fill(value);
  await button(p, "Place order").click();
  await p.getByRole("link", { name: "View orders" }).click();
  await expect(p.locator(".record").first()).toContainText("105");
  await section(p, "Profile");
  await button(p, "Edit").click();
  await dialog(p).locator("[name=displayName]").fill("New display");
  await button(p, "Save changes").click();
  await expect(p.locator("dl")).toContainText("New display");
  await section(p, "Sessions");
  await expect(p.getByText("Current session")).toBeVisible();
  await p.locator(".account").click();
  await button(p, "Sign out").click();
  await expect(button(p, "Sign in").first()).toBeVisible();
});
test("farmer workspace, field creation and supply management", async ({
  page: p,
}) => {
  await login(p, "farmer");
  await p.goto("/workspace");
  await expect(p.getByText("Welcome, Ravi")).toBeVisible();
  await expect(p.locator(".metrics b").first()).toHaveText("1");
  await p.screenshot({ path: "proof/workspace.png" });
  await section(p, "Farms");
  await button(p, "Add farm").click();
  for (const [k, v] of Object.entries({
    farmName: "East Field",
    totalArea: "3",
    village: "Pakala",
    district: "Chittoor",
    state: "Andhra Pradesh",
  }))
    await dialog(p)
      .locator('[name="' + k + '"]')
      .fill(v);
  await p.locator("[name=ownershipType]").selectOption("OWNED");
  await p.locator("[name=areaUnit]").selectOption("ACRE");
  await dialog(p).getByRole("button", { name: "Add farm" }).click();
  await expect(p.getByText("East Field")).toBeVisible();
  for (const group of [
    "Crops",
    "Inventory",
    "Listings",
    "Low stock",
    "Stock summary",
    "Farmer profile",
    "Orders",
  ])
    await section(p, group);
});
test("administrator, audit and verification", async ({ page: p }) => {
  await login(p, "admin");
  await section(p, "Administrators");
  await section(p, "Audit log");
  await p.locator(".recordTitle").first().click();
  await expect(dialog(p).locator("dl")).toBeVisible();
  await p.goto("/community");
  await button(p, "Verification").click();
  await expect(p.getByText("No verification requests")).toBeVisible();
});
for (const [role, tab] of [
  ["factory", "Bulk procurement"],
  ["organization", "Donations"],
  ["expert", "Consultations"],
]) {
  test(role + " community", async ({ page: p }) => {
    await login(p, role);
    await p.goto("/community");
    await expect(button(p, tab)).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator(".community .empty")).toBeVisible();
    if (role === "factory") {
      await button(p, "Publish").click();
      for (const [k, v] of Object.entries({
        title: "Local rice needed",
        description: "Seeking a supply partner",
        location: "Chittoor",
        remaining: "80",
        price: "50",
        until: "2032-10-10",
      }))
        await dialog(p)
          .locator('[name="' + k + '"]')
          .fill(v);
      await dialog(p).getByRole("button", { name: "Publish" }).click();
      await expect(p.getByText("Local rice needed")).toBeVisible();
    }
  });
}

test("new crop through harvest, inventory movement and published listing", async ({
  page: p,
}) => {
  test.setTimeout(165000);
  await login(p, "farmer");
  const form = async (
    title: string,
    values: Record<string, string>,
    submit = title,
  ) => {
    await button(p, title).first().click();
    for (const [key, value] of Object.entries(values)) {
      const field = dialog(p).locator('[name="' + key + '"]');
      if ((await field.evaluate((el) => el.tagName)) === "SELECT") {
        if (value.startsWith("@"))
          await field.selectOption({ label: value.slice(1) });
        else await field.selectOption(value);
      } else await field.fill(value);
    }
    await dialog(p).getByRole("button", { name: submit, exact: true }).click();
    await expect(dialog(p)).toBeHidden();
  };
  await section(p, "Crops");
  await form("Add crop", {
    farmId: "@Pakala Valley Farm",
    cropName: "Sweet corn",
    category: "CEREALS",
    season: "RABI",
    cultivatedArea: "1",
    areaUnit: "ACRE",
  });
  await expect(p.locator(".record").first()).toContainText("Sweet corn");
  await form("Update status", { status: "SOWN" });
  await form("Edit", { actualHarvestDate: "2026-01-15" }, "Save changes");
  await form("Update status", { status: "HARVESTED" });
  await section(p, "Inventory");
  await form("Add inventory", {
    itemName: "Corn harvest",
    category: "HARVESTED_PRODUCE",
    farmId: "@Pakala Valley Farm",
    cropId: "@Sweet corn",
    quantity: "120",
    unit: "KILOGRAM",
  });
  await expect(p.locator(".record").first()).toContainText("Corn harvest");
  await form("Record movement", { transactionType: "SALE", quantity: "10" });
  await expect(p.locator(".record").first()).toContainText("110");
  await section(p, "Listings");
  await form("Create listing", {
    inventoryId: "@Corn harvest",
    listingQuantity: "50",
    saleUnit: "KILOGRAM",
    pricingType: "FIXED",
    title: "Fresh sweet corn",
    pricePerUnit: "45",
    buyerType: "BOTH",
  });
  await form("Activate", {});
  await p.goto("/");
  await expect(p.getByText("Fresh sweet corn")).toBeVisible();
});

test("regional language selector fits small and tablet headers", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 844 });
  await p.goto("/");
  await expect(p.locator(".product")).not.toHaveCount(0);
  const trigger = p.locator(".farmLanguageButton");
  const dropdown = p.locator(".farmLanguageMenu");
  const languages = [
    ["English", "en"],
    ["తెలుగు", "te"],
    ["हिन्दी", "hi"],
    ["தமிழ்", "ta"],
    ["മലയാളം", "ml"],
  ];
  for (const width of [320, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    for (const [name, code] of languages) {
      await trigger.click();
      await expect(dropdown).toBeVisible();
      const bounds = await dropdown.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      await dropdown.getByRole("option").filter({ hasText: name }).click();
      await expect(trigger.locator(".farmLanguageName")).toHaveText(name);
      await expect(p.locator("html")).toHaveAttribute("lang", code);
      await expect(p.locator("header .icons .mobile")).toBeVisible();
      const header = await p.locator(".head").evaluate((el) => ({
        scroll: el.scrollWidth,
        width: el.clientWidth,
      }));
      expect(header.scroll).toBeLessThanOrEqual(header.width);
    }
  }
  await p.reload();
  await expect(trigger.locator(".farmLanguageName")).toHaveText("മലയാളം");
});

test("language changes translate React dialogs and preserve produce names", async ({
  page: p,
}) => {
  await p.goto("/");
  const names = [
    ["తెలుగు", "te", "లాగిన్ అవ్వండి"],
    ["हिन्दी", "hi", "लॉग इन करें"],
    ["தமிழ்", "ta", "உள்நுழையவும்"],
    ["മലയാളം", "ml", "ലോഗിൻ ചെയ്യുക"],
    ["English", "en", "Sign in"],
  ] as const;
  const catalogs = Object.fromEntries(
    names.map(([, code]) => [
      code,
      JSON.parse(
        readFileSync(resolve("lib/locales", code + ".json"), "utf8"),
      ) as Record<string, string>,
    ]),
  );
  for (const [native, code, signin] of names) {
    const catalog = catalogs[code];
    expect(Object.keys(catalog).sort()).toEqual(
      Object.keys(catalogs.en).sort(),
    );
    await p.locator(".farmLanguageButton").click();
    await p.getByRole("option").filter({ hasText: native }).click();
    await expect(
      p.getByRole("heading", { name: catalog["Fresh picks"], exact: true }),
    ).toBeVisible();
    await expect(p.getByText("Vine Tomatoes", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: signin, exact: true }).click();
    await expect(
      dialog(p).getByRole("heading", { name: signin }),
    ).toBeVisible();
    await expect(
      dialog(p).getByLabel(catalog.Email, { exact: true }),
    ).toBeVisible();
    await expect(
      dialog(p).getByLabel(catalog.Password, { exact: true }),
    ).toBeVisible();
    await dialog(p)
      .getByRole("button", { name: catalog.Close, exact: true })
      .click();
  }
});

test("account language follows a user across browser contexts and login errors are translated", async ({
  page: p,
  browser,
}) => {
  await login(p, "customer");
  const choose = async (page: Page, name: string) => {
    await page.locator(".farmLanguageButton").click();
    await page.getByRole("option").filter({ hasText: name }).click();
    await expect(page.locator(".farmLanguageName")).toHaveText(name);
  };
  await choose(p, "తెలుగు");
  const profile = await p.request.get("/api/v1/users/me/profile");
  expect((await profile.json()).data.profile.preferredLanguage).toBe("te");
  const independent = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
  });
  try {
    const second = await independent.newPage();
    await login(second, "customer");
    await expect(second.locator("html")).toHaveAttribute("lang", "te");
    await expect(second.locator(".farmLanguageName")).toHaveText("తెలుగు");
    await choose(second, "English");
    await expect(second.locator("html")).toHaveAttribute("lang", "en");
    await p.reload();
    await expect(p.locator(".farmLanguageName")).toHaveText("English");
  } finally {
    await independent.close();
  }
  await p.locator("button.account").click();
  await dialog(p)
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await expect(
    p.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await choose(p, "తెలుగు");
  await p.getByRole("button", { name: "లాగిన్ అవ్వండి", exact: true }).click();
  await dialog(p).locator('[name="email"]').fill("customer@example.test");
  await dialog(p).locator('[name="password"]').fill("wrong-password");
  await dialog(p)
    .getByRole("button", { name: "లాగిన్ అవ్వండి", exact: true })
    .click();
  await expect(dialog(p).getByRole("alert")).toContainText("పాస్‌వర్డ్ తప్పు");
});
