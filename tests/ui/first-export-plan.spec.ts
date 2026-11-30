import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a green coffee seller can check a shipment, estimate cash, and recover the draft", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/mulai/090111");
  await page.getByRole("button", { name: "Create an export plan" }).focus();
  await page.keyboard.press("Enter");
  const plan = page.getByRole("region", { name: "First Export Plan" });
  await expect(plan.getByRole("heading", { name: "First Export Plan" })).toBeFocused();
  await plan.getByRole("combobox", { name: "Destination", exact: true }).selectOption({ label: "Japan" });
  await expect(plan.getByText(/in BPS shipments/)).toBeVisible();
  await plan.getByLabel("Shipment type").selectOption("sample");
  await expect(plan.getByLabel("Available to supply (kg)")).toHaveCSS("background-image", "none");
  await plan.getByLabel("Available to supply (kg)").fill("100");
  await plan.getByLabel("Planned shipment (kg)").fill("101");
  await expect(plan.getByRole("heading", { name: "Adjust the shipment size" })).toBeVisible();
  await plan.getByLabel("Planned shipment (kg)").fill("10");
  await plan.getByLabel("Prospective buyer").selectOption("no");
  await plan.getByRole("link", { name: "View buyer brief" }).click();
  await expect(plan.getByRole("textbox", { name: "Buyer brief" })).toHaveValue(/Japan[\s\S]+Sample/);
  await plan.getByLabel("Prospective buyer").selectOption("yes");
  await plan.getByRole("link", { name: "See official checks" }).click();
  await expect(plan.getByRole("link", { name: /Bea Cukai parcel FAQ/ })).toBeVisible();
  await expect(plan.getByRole("link", { name: /Japan Plant Protection Station/ })).toBeVisible();
  await plan.getByRole("checkbox", { name: "I checked these requirements for this shipment." }).check();
  await plan.getByRole("link", { name: "View freight quote request" }).click();
  await expect(plan.getByRole("textbox", { name: "Freight quote request" })).toHaveValue(/Net weight: 10 kg/);
  await plan.locator("#export-plan-budget > summary").click();
  const total = plan.getByLabel("Total buyer payment (IDR)");
  await total.fill("1000");
  await plan.getByLabel("Total documented costs you pay (IDR)").fill("600");
  await plan.getByLabel("Costs due before the final payment (IDR)").fill("500");
  await plan.getByLabel("Buyer advance available before those costs (IDR)").fill("150");
  await expect(plan.getByText("IDR 400", { exact: true })).toBeVisible();
  await expect(page.locator("#export-plan-budget").getByText("IDR 350", { exact: true })).toBeVisible();
  await expect(plan.getByRole("heading", { name: "Review the costs and cash needed" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include("#first-export-plan").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await testInfo.attach("open-export-plan", { body: await plan.screenshot(), contentType: "image/png" });
  await page.reload();
  await page.getByRole("button", { name: "Create an export plan" }).click();
  await expect(plan.getByRole("heading", { name: "Review the costs and cash needed" })).toBeVisible();
  await plan.getByLabel("Shipment type").selectOption("order");
  await expect(plan.getByRole("heading", { name: "Confirm the shipment requirements" })).toBeVisible();
  await plan.getByRole("link", { name: "See official checks" }).click();
  await expect(plan.getByRole("checkbox", { name: "I checked these requirements for this shipment." })).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("freight review links original lines to confirmed costs without sending or saving the quote", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.route("**/api/ai/freight-quote", async route => {
    expect(route.request().postDataJSON()).toEqual({ signals: [
      { line: 0, category: "transport", aspect: "timing" },
      { line: 1, category: "documents", aspect: "currency" },
      { line: 2, category: "handling", aspect: "excluded" },
      { line: 3, category: "other", aspect: "timing" },
    ] });
    await route.fulfill({ json: { state: "ai", line: 2 } });
  });
  await page.goto("/mulai/090111");
  await page.getByRole("button", { name: "Create an export plan" }).click();
  await page.locator("#export-plan-budget > summary").click();
  await page.getByLabel("Total buyer payment (IDR)").fill("1500000");
  await page.getByLabel("Total documented costs you pay (IDR)").fill("50000");
  await page.getByLabel("Costs due before the final payment (IDR)").fill("20000");
  await page.getByLabel("Buyer advance available before those costs (IDR)").fill("100000");
  await page.getByText("Review a freight quote", { exact: true }).click();
  const review = page.getByRole("region", { name: "Freight quote review" });
  await review.getByLabel("Paste freight quote").fill([
    "Freight IDR 600,000", "Documentation USD 10", "Destination handling excluded",
    "Payment due 10 Dec 2026", "Grand total IDR 900,000", "Contact seller@example.test",
  ].join("\n"));
  await review.getByRole("button", { name: "Review quote", exact: true }).click();
  await expect(review.getByRole("status")).toHaveText("Preparing quote review…");
  await expect(review.getByText("AI-prioritized review")).toBeVisible();
  await expect(review.getByLabel("Ask your freight forwarder")).toHaveValue(/Destination handling excluded/);
  await expect(review.getByRole("checkbox", { name: /I pay this charge/ })).toHaveCount(2);
  await review.getByRole("checkbox", { name: "I pay this charge on line 1" }).check();
  await expect(review.getByLabel("Confirmed total for line 1 (IDR)")).toHaveValue("600000");
  await review.getByLabel("When is line 1 due?").selectOption("before");
  await review.getByRole("checkbox", { name: "I pay this charge on line 2" }).check();
  await expect(review.getByLabel("Confirmed total for line 2 (IDR)")).toHaveValue("");
  await expect(review.getByText(/Enter a valid IDR total/)).toBeVisible();
  await review.getByLabel("Confirmed total for line 2 (IDR)").fill("150000");
  await review.getByLabel("When is line 2 due?").selectOption("after");
  const apply = review.getByRole("button", { name: "Apply confirmed charges to budget" });
  await expect(apply).toBeDisabled();
  await review.getByRole("checkbox", { name: "My existing budget amounts exclude these freight charges." }).check();
  await review.getByRole("checkbox", { name: "I checked the quote exclusions and confirmed which costs apply." }).check();
  await apply.click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("trade:first-export-plan:090111:v1") ?? "{}").freight,
  )).toMatchObject({ exclusionsReviewed: true });
  await expect(page.getByText("IDR 700.000", { exact: true })).toBeVisible();
  await expect(page.locator("#export-plan-budget").getByText("IDR 520.000", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Other documented costs you pay (IDR)")).toHaveValue("50000");
  const { violations } = await new AxeBuilder({ page }).include("#export-plan-budget")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await testInfo.attach("freight-quote-review", { body: await review.screenshot(), contentType: "image/png" });
  await page.reload();
  await page.getByRole("button", { name: "Create an export plan" }).click();
  await page.locator("#export-plan-budget > summary").click();
  await expect(page.getByText("IDR 700.000", { exact: true })).toBeVisible();
  await page.getByText("Review a freight quote", { exact: true }).click();
  await expect(review.getByLabel("Paste freight quote")).toHaveValue("");
  await review.getByRole("button", { name: "Remove applied freight charges" }).click();
  await expect(page.getByText("IDR 1.450.000", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("buyer offer checks a freight quote and transfers only confirmed buyer amounts", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.route("**/api/ai/freight-quote", route => route.fulfill({ json: { state: "local", line: 0 } }));
  let checks = 0;
  await page.route("**/api/ai/buyer-offer", async route => {
    checks++;
    expect(route.request().postDataJSON()).toEqual({
      issues: checks === 1 ? ["capacity", "quantity", "grade", "trade_term", "delivery_date"] : ["cash_gap"],
    });
    await route.fulfill({ json: { state: "ai", issue: checks === 1 ? "delivery_date" : "cash_gap" } });
  });

  await page.goto("/mulai/090111");
  await page.getByRole("button", { name: "Create an export plan" }).click();
  const plan = page.getByRole("region", { name: "First Export Plan" });
  await plan.getByRole("combobox", { name: "Destination", exact: true }).selectOption("JP");
  await plan.getByLabel("Shipment type").selectOption("order");
  await plan.getByLabel("Available to supply (kg)").fill("100");
  await plan.getByLabel("Planned shipment (kg)").fill("100");
  await plan.getByLabel("Planned coffee grade").fill("Grade 1");
  await page.locator("#export-plan-budget > summary").click();
  await page.getByText("Review a freight quote", { exact: true }).click();
  const freight = page.getByRole("region", { name: "Freight quote review" });
  await freight.getByLabel("Paste freight quote").fill("Air freight IDR 600,000\nQuoted term FOB\nETA 18 Dec 2026");
  await freight.getByRole("button", { name: "Review quote", exact: true }).click();
  await freight.getByRole("checkbox", { name: "I pay this charge on line 1" }).check();
  await freight.getByLabel("When is line 1 due?").selectOption("before");
  await expect(freight.getByLabel("Quoted trade term")).toHaveValue("FOB");
  await expect(freight.getByLabel("Quoted arrival date")).toHaveValue("2026-12-18");
  await freight.getByRole("button", { name: "Apply confirmed charges to budget" }).click();
  await page.getByText("Review a freight quote", { exact: true }).click();

  await page.getByText("Check a buyer offer", { exact: true }).click();
  const offer = page.getByRole("region", { name: "Buyer offer check" });
  await offer.getByLabel("Paste the buyer’s offer").fill([
    "Grade: Grade 2", "Quantity: 120 kg", "Order total: IDR 1,500,000", "Delivery term: CIF Yokohama",
    "Required arrival date: 12 Dec 2026", "Balance payment due Dec 30, 2026", "Buyer: private@example.test",
  ].join("\n"));
  await offer.getByRole("button", { name: "Read offer details" }).click();
  await expect(offer.getByLabel("Buyer’s balance payment date")).toHaveValue("2026-12-30");
  await offer.getByLabel("Confirmed advance available before costs (IDR)").fill("100000");
  await offer.getByRole("checkbox", { name: /costs marked as due/ }).check();
  await offer.getByRole("button", { name: "Check confirmed offer with AI" }).click();
  await expect(offer.getByRole("status")).toHaveText("Preparing offer check…");
  await expect(offer.getByText("Quoted arrival is after the requested arrival date")).toBeVisible();
  await expect(offer.getByRole("button", { name: "Use confirmed buyer amounts in budget" })).toHaveCount(0);
  await expect(plan.getByLabel("Total buyer payment (IDR)")).toHaveValue("");

  await offer.getByLabel("Offered coffee grade").fill("Grade 1");
  await offer.getByLabel("Offered net quantity (kg)").fill("100");
  await offer.getByLabel("Buyer’s trade term").selectOption("FOB");
  await offer.getByLabel("Buyer’s requested arrival date").fill("2026-12-20");
  await offer.getByRole("button", { name: "Check confirmed offer with AI" }).click();
  await expect(offer.getByLabel("Ask the buyer")).toHaveValue(/Could you pay an advance/);
  await expect(offer.getByText("IDR 500.000", { exact: true })).toBeVisible();
  await offer.getByRole("button", { name: "Use confirmed buyer amounts in budget" }).click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("trade:first-export-plan:090111:v1") ?? "{}").buyerTerms,
  )).toEqual({ grade: "Grade 1", quantity: "100", tradeTerm: "FOB", arrivalDate: "2026-12-20", paymentDate: "2026-12-30" });
  await expect(plan.getByLabel("Total buyer payment (IDR)")).toHaveValue("1500000");
  await expect(plan.getByLabel("Buyer advance available before those costs (IDR)")).toHaveValue("100000");
  await expect(plan.getByRole("region", { name: "Shipment outcome" })).toContainText("IDR 900.000");
  const { violations } = await new AxeBuilder({ page }).include("#buyer-offer-review")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await testInfo.attach("buyer-offer-check", { body: await offer.screenshot(), contentType: "image/png" });

  await page.reload();
  await page.getByRole("button", { name: "Create an export plan" }).click();
  await page.locator("#export-plan-budget > summary").click();
  await expect(plan.getByLabel("Total buyer payment (IDR)")).toHaveValue("1500000");
  await page.getByText("Check a buyer offer", { exact: true }).click();
  await expect(offer.getByLabel("Paste the buyer’s offer")).toHaveValue("");
  expect(errors).toEqual([]);
});

test("shipment readiness explains a shortfall and links directly to incomplete checks", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => {
    const key = "trade:first-export-plan:090111:v1";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      destination: "JP", shipment: "order", buyer: "yes", size: "100", capacity: "120", grade: "Grade 1", checks: false,
      costs: "", earlyCosts: "", revenue: "1500000", advance: "100000",
      freight: { total: 60000000, early: 60000000, tradeTerm: "FOB", arrivalDate: "2026-12-18", exclusionsReviewed: true },
      buyerTerms: { grade: "1", quantity: "100", tradeTerm: "FOB", arrivalDate: "2026-12-20", paymentDate: "2026-12-30" },
    }));
  });
  let requests = 0;
  await page.route("**/api/ai/shipment-readiness", async route => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({ issues: ["official", "cash_gap"] });
    await route.fulfill({ json: { state: "ai", issue: "cash_gap" } });
  });
  await page.goto("/mulai/090111");
  await page.getByRole("button", { name: "Create an export plan" }).click();
  const summary = page.locator("#shipment-readiness > summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  const readiness = page.getByRole("region", { name: "Shipment readiness" });
  const cash = readiness.getByLabel("Cash available for this shipment (IDR)");
  await expect(readiness.getByText("Needs more information")).toBeVisible();
  await cash.fill("200000");
  await expect(readiness.getByText("IDR 500.000", { exact: true })).toBeVisible();
  await expect(readiness.getByText("IDR 300.000", { exact: true })).toBeVisible();
  await readiness.getByRole("button", { name: "Prioritize one next action with AI" }).click();
  await expect(readiness.getByRole("status")).toHaveText("Preparing readiness guidance…");
  await expect(readiness.getByText("AI-prioritized action")).toBeVisible();
  await expect(readiness.getByLabel("Ask the buyer")).toHaveValue(/additional advance of IDR 300\.000/);
  const { violations } = await new AxeBuilder({ page }).include("#shipment-readiness")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await testInfo.attach("shipment-readiness", { body: await readiness.screenshot(), contentType: "image/png" });

  await readiness.getByRole("link", { name: "Open this step" }).click();
  await expect(page.getByRole("region", { name: "Buyer offer check" })).toBeVisible();
  const requirements = readiness.getByRole("link", { name: "Official requirements still need your check" });
  await requirements.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#export-plan-checks > summary")).toBeFocused();
  await page.getByRole("checkbox", { name: "I checked these requirements for this shipment." }).check();
  await expect(readiness.getByLabel("Ask the buyer")).toHaveCount(0);
  await cash.fill("500000");
  await expect(summary).toContainText("Checklist complete for this draft");
  await expect(readiness.getByRole("button", { name: "Prioritize one next action with AI" })).toHaveCount(0);
  expect(requests).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "Create an export plan" }).click();
  await page.locator("#shipment-readiness > summary").click();
  await expect(cash).toHaveValue("500000");
  await expect(summary).toContainText("Checklist complete for this draft");
  expect(errors).toEqual([]);
});
