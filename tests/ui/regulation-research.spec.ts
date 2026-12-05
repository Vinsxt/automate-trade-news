import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const coverage = { jurisdiction: "Indonesia", sources: [], oldestRelevantVerification: null, latestRelevantVerification: null };

test("regulation research supports keyboard submission, loading, dated citations, and evidence expansion", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/regulations/ask", (route) => route.fulfill({ json: {
    query: "Dokumen untuk ekspor?", answer: "Kutipan resmi berikut dapat menjadi rujukan awal.",
    evidenceStatus: "partial", mode: "current", asOf: "2026-12-02", warnings: ["unresolved_relationship"],
    coverage: { ...coverage, latestRelevantVerification: "2026-12-02" },
    sections: [{ title: "Dokumen yang diperlukan", content: "Periksa daftar dokumen dalam rujukan resmi.", evidenceIds: ["S1"] }],
    citations: [{ id: "S1", title: "Ketentuan Kepabeanan di Bidang Ekspor", identifier: "PMK 155/2022",
      article: "1", pageStart: 2, pageEnd: 2, binding: true, text: "Pemberitahuan Pabean Ekspor", context: [],
      legalStatus: "ACTIVE", effectiveDate: "2023-01-02", verifiedOn: "2026-12-02", amendments: [],
      sourceUrls: ["https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022"] }],
  } }));
  await page.goto("/regulations");
  await expect(page.getByRole("heading", { name: "Export regulation research" })).toBeVisible();
  await page.getByRole("textbox", { name: "Your export question" }).fill("Dokumen untuk ekspor?");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Ask about regulations" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Retrieving official sources");
  await expect(page.getByRole("heading", { name: "Partial evidence" })).toBeVisible();
  await expect(page.getByText("Periksa daftar dokumen dalam rujukan resmi.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Official record" })).toHaveAttribute("href", /peraturan\.bpk\.go\.id/);
  await page.getByText("Original excerpt and context").click();
  await expect(page.locator("details")).toHaveAttribute("open", "");
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("regulation research provides a retry path and an honest empty state", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/regulations/ask", (route) => {
    if (++calls === 1) return route.fulfill({ status: 503, json: { error: { code: "unavailable" } } });
    return route.fulfill({ json: { query: "Apakah perlu izin?", answer: "Sumber belum cukup.", evidenceStatus: "insufficient",
      mode: "current", asOf: "2026-12-02", warnings: [], coverage, sections: [], citations: [] } });
  });
  await page.goto("/regulations");
  await page.getByRole("textbox", { name: "Your export question" }).fill("Apakah perlu izin?");
  const ask = page.getByRole("button", { name: "Ask about regulations" });
  await ask.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Try again");
  await ask.click();
  await expect(page.getByRole("heading", { name: "Insufficient evidence" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Official sources" })).toHaveCount(0);
});

test("regulation research sends the selected catalog HS code with the question", async ({ page }) => {
  await page.route("**/api/regulations/ask", (route) => route.fulfill({ json: {
    query: "What export documents are needed?", answer: "Official sources cover general export procedures.",
    evidenceStatus: "partial", mode: "current", asOf: "2026-12-04",
    warnings: ["product_specific_evidence_unavailable"], coverage, sections: [], citations: [],
  } }));
  await page.goto("/regulations?hs=090111");
  const products = page.getByRole("combobox", { name: "Product (optional)" });
  await expect(products).toHaveValue("090111");
  await expect(products.locator("option")).toHaveCount(13);
  await page.getByRole("textbox", { name: "Your export question" }).fill("What export documents are needed?");
  const submitted = page.waitForRequest((request) => request.url().endsWith("/api/regulations/ask"));
  await page.getByRole("button", { name: "Ask about regulations" }).click();
  expect((await submitted).postDataJSON()).toEqual({ query: "What export documents are needed?", productHs: "090111" });
  await expect(page.getByText("Only general evidence is available for this product and question.")).toBeVisible();
});
