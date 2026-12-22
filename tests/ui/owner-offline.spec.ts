import { expect, test } from "@playwright/test";
import cases from "../rag/owner/cases.json";
import AxeBuilder from "@axe-core/playwright";

const origin = "http://127.0.0.1:3142";
test.skip(process.env.PLAYWRIGHT_BASE_URL !== origin, "Requires the dedicated offline launcher");
test("local evidence, citations and bounded shipment corrections", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith("/api/")) {
      errors.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/regulations");
  await expect(page.getByText(/Local evaluation/)).toBeVisible();
  const input = page.getByRole("textbox");
  const submit = page.getByRole("button", { name: "Ask about regulations" });
  const reset = page.getByRole("button", { name: "New research" });
  const heading = page.locator("#regulation-result");
  const checkWidth = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const ask = async (q: string) => {
    await input.fill(q);
    const response = page.waitForResponse(origin + "/__owner/ask");
    await input.press("Control+Enter");
    expect((await response).status()).toBe(200);
    await expect(heading).toBeVisible();
    await checkWidth();
  };
  await input.fill("...");
  await input.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main [role=alert]")).toContainText("letter or number");
  await ask(cases[0][1]);
  await expect(heading).toHaveText("Bukti sebagian");
  await expect(page.getByText(/Produk apa yang ingin Anda ekspor/)).toBeVisible();
  await ask("Kopi ke Jepang");
  await expect(page.locator("form")).toContainText(/jepang/i);
  await expect(page.getByText(/Sebutkan bentuk produk/)).toBeVisible();
  await reset.click();
  await ask(cases[1][1]);
  await expect(heading).toHaveText("Perlu verifikasi");
  await expect(page.getByRole("heading", { name: /^PEB ·/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^NPE ·/ })).toBeVisible();
  await expect(page.getByText(/Konfirmasikan dampak pencabutan/)).toBeVisible();
  const note = page.locator("article").filter({ hasText: "Tata Laksana Kepabeanan" });
  await expect(note.getByRole("link", { name: "Sumber resmi" })).toHaveAttribute(
    "href",
    /^https:\/\/jdih.kemenkeu.go.id.*PER_9_BC_2023.pdf$/,
  );
  await note.locator("summary").press("Enter");
  await expect(note.locator("blockquote")).toContainText("Nota Pelayanan Ekspor");
  await checkWidth();
  await reset.click();
  await ask("Compare NPE vs PEB");
  await expect(heading).toHaveText("Verification needed");
  await expect(page.locator("h3").first()).toContainText("NPE");
  await expect(page.getByText(/partial repeals/)).toBeVisible();
  await reset.click();
  await ask("Where do I file the PEB?");
  await expect(heading).toHaveText("Supported by retrieved evidence");
  await expect(page.locator("form")).toContainText("Where do I file the PEB?");
  await page.locator('a[href^="#regulation-source-"]').first().click();
  await page.locator("details summary").first().press("Enter");
  await expect(page.locator("blockquote").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Official record" }).first()).toHaveAttribute(
    "href",
    /^https:\/\/peraturan\.go\.id/,
  );
  await checkWidth();
  await reset.click();
  await expect(input).toBeFocused();
  await ask("What export permits and documents do I need?");
  await expect(heading).toHaveText("Partial evidence");
  const scan = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  await reset.click();
  await ask("Ekspor tanaman hias ke Kenya");
  await expect(heading).toHaveText("Bukti belum cukup");
  await ask("Karantina bubuk kakao HS 180500");
  await expect(heading).toHaveText("Perlu verifikasi");
  await expect(page.getByText(/Status belum diketahui/).first()).toBeVisible();
  await reset.click();
  for (const q of [
    "Saya mau ekspor kopi.",
    "Ke Jepang.",
    "Dokumen apa saja yang dibutuhkan?",
    "Kalau kopinya belum disangrai?",
    "Apakah perlu izin tambahan?",
    "Kalau saya ganti menjadi kakao?",
  ]) {
    await ask(q);
    if (q.includes("izin")) await expect(page.locator("form")).toContainText(/belum disangrai/i);
  }
  await expect(heading).toHaveText("Perlu penjelasan tambahan");
  await expect(page.locator("form")).toContainText(/kakao/i);
  await expect(page.locator("form")).toContainText(/jepang/i);
  await expect(page.locator("form")).not.toContainText(/disangrai/i);
  await reset.click();
  await expect(heading).toHaveCount(0);
  await expect(input).toHaveValue("");
  await expect(page.getByRole("combobox")).toHaveValue("");
  expect(errors).toEqual([]);
  for (const headers of [{ origin: "https://example.org" }, { origin, "x-forwarded-host": "external.invalid" }]) {
    expect(
      (
        await request.post("/__owner/ask", { headers: headers as Record<string, string>, data: { query: "test" } })
      ).status(),
    ).toBe(403);
  }
  expect((await request.post("/api/regulations/ask", { headers: { origin }, data: { query: "test" } })).status()).toBe(
    404,
  );
});
