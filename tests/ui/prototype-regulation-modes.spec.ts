import { expect, test } from "@playwright/test";

test.skip(process.env.PROTOTYPE_RAG_ENABLED !== "true", "Run with the prototype trial enabled on loopback.");

test("prototype distinguishes direct, AI-assisted, and partial results", async ({ page }) => {
  await page.route("**/api/guest/session", (route) => route.fulfill({ json: { state: "ready", trialRemaining: 3 } }));
  const cases = [
    { evidenceStatus: "supported", generation: "direct", label: "Jawaban langsung dari peraturan", remaining: 2 },
    { evidenceStatus: "supported", generation: "gemini", label: "Jawaban dengan bantuan AI", remaining: 1 },
    { evidenceStatus: "partial", generation: "evidence", label: "Kutipan resmi", remaining: 1 },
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
    await expect(page.getByText(`Sisa kredit uji coba: ${entry.remaining} dari 3.`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Official record" })).toHaveAttribute("href", /^https:\/\/peraturan\.go\.id\//);
  }
  await expect(page.getByRole("heading", { name: "Bukti sebagian" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
