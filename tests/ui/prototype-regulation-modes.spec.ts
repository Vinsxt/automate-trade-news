import { expect, test } from "@playwright/test";

test.skip(process.env.PROTOTYPE_RAG_ENABLED !== "true", "Run with the prototype trial enabled on loopback.");

test("prototype distinguishes direct, AI-assisted, and partial results", async ({ page }) => {
  await page.route("**/api/guest/session", (route) => route.fulfill({ json: { state: "ready", trialRemaining: 5 } }));
  const cases = [
    { evidenceStatus: "supported", generation: "direct", label: "Jawaban langsung dari peraturan", remaining: 4 },
    { evidenceStatus: "supported", generation: "gemini", label: "Jawaban dengan bantuan AI", remaining: 3 },
    { evidenceStatus: "partial", generation: "evidence", label: "Kutipan resmi", remaining: 2 },
  ];
  let requests = 0;
  await page.route("**/api/regulations/ask", (route) => {
    const { evidenceStatus, generation, remaining } = cases[requests++];
    return route.fulfill({ headers: { "X-Trial-Remaining": String(remaining) }, json: {
      answer: "Pemberitahuan Pabean Ekspor (PEB).", evidenceStatus, generation, mode: "current", asOf: "2026-12-13",
      warnings: [], coverage: { jurisdiction: "Indonesia" }, sections: [{ title: "Dokumen", evidenceIds: ["S1"] }],
      citations: [{ id: "S1", title: "Ketentuan Kepabeanan di Bidang Ekspor", identifier: "PMK 155/PMK.04/2022",
        article: "2", pageStart: 5, pageEnd: 5, text: "Pemberitahuan Pabean Ekspor", context: [], amendments: [],
        sourceUrls: ["https://peraturan.go.id/id/permenkeu-no-155-pmk-04-2022-tahun-2022"] }],
    } });
  });
  await page.goto("/regulations");
  const question = page.getByRole("textbox", { name: "Pertanyaan ekspor Anda" });
  await question.fill("Dokumen apa saja yang diperlukan untuk ekspor?");
  const submit = page.getByRole("button", { name: "Ajukan pertanyaan" });
  for (const entry of cases) {
    await submit.click();
    await expect(page.getByText(entry.label, { exact: true })).toBeVisible();
    await expect(page.getByText(`Sisa kuota bersama hari ini ${entry.remaining} dari 5 pertanyaan.`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Official record" })).toHaveAttribute("href", /^https:\/\/peraturan\.go\.id\//);
  }
  await expect(page.getByRole("heading", { name: "Bukti sebagian" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("another guest can exhaust the shared quota and the form unlocks at Jakarta midnight", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-20T16:55:00Z") });
  await page.route("**/api/guest/session", (route) => route.fulfill({ json: { state: "ready", trialRemaining: 1 } }));
  await page.route("**/api/regulations/ask", (route) => route.fulfill({
    status: 429, headers: { "X-Trial-Remaining": "0", "Retry-After": "300" },
    json: { error: { code: "global_day", resetAt: "2026-12-20T17:00:00Z" } },
  }));
  await page.goto("/regulations");
  await expect(page.getByText("Sisa kuota bersama hari ini 1 dari 5 pertanyaan.")).toBeVisible();
  await page.getByRole("textbox", { name: "Pertanyaan ekspor Anda" }).fill("Dokumen apa saja yang diperlukan untuk ekspor?");
  const submit = page.getByRole("button", { name: "Ajukan pertanyaan" });
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Kuota bersama hari ini habis. Coba lagi pukul 00.00 WIB.")).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.clock.fastForward("06:00");
  await expect(submit).toBeEnabled();
});
