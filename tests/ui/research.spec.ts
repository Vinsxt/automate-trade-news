import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const browserErrors = new WeakMap<Page, string[]>();

test.beforeEach(({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
});

test.afterEach(({ page }) => {
  expect(browserErrors.get(page)).toEqual([]);
});

async function checkAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
}

async function checkPageWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("the landing page exposes the full catalog and keyboard navigation", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".landing-poster")).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("globe-scene").locator("canvas")).toHaveCount(0);
  await expect(page.getByTestId("scroll-ocean")).not.toHaveAttribute("src");
  await expect(page.locator(".landing-globe")).toHaveCSS("translate", "none");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const catalogLinks = page.locator('#products a[href^="/mulai/"]');
  await expect(catalogLinks).toHaveCount(12);
  await expect(page.locator('.landing-hero a[href^="/mulai/"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Green coffee/ })).toHaveAttribute("href", "/mulai/090111");
  await page.getByRole("link", { name: "Browse products" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Explore the catalog" })).toBeFocused();
  await checkPageWidth(page);
  await checkAccessibility(page);
  await testInfo.attach("landing", { body: await page.screenshot(), contentType: "image/png" });
});

test("old pilot links open the catalog without horizontal overflow on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/pilot?from=2021&to=2025");
  await expect(page).toHaveURL(/\/#products$/);
  await expect(page.getByRole("region", { name: "Explore the catalog" })).toBeInViewport();
  await expect(page.getByTestId("scroll-ocean")).toHaveAttribute("src", /scroll-ocean/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 390, height: 720 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("the ocean holds its frame and scrubs in both scroll directions", async ({ page }, testInfo) => {
  await page.goto("/");
  const ocean = page.getByTestId("scroll-ocean");
  const hero = page.locator(".landing-hero");
  const progress = () => hero.evaluate(element => Number(element.style.getPropertyValue("--hero-progress")));
  await expect(page.locator(".landing-field")).toHaveCSS("position", "fixed");
  const time = () => ocean.evaluate((video: HTMLVideoElement) => video.currentTime);
  await expect.poll(() => ocean.evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThan(1);
  await expect(page.getByTestId("globe-scene")).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("globe-scene").locator("canvas")).toBeVisible();
  await checkAccessibility(page);
  await testInfo.attach("shipping-routes", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(time).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 220));
  await expect.poll(time).toBeGreaterThan(0.5);
  await expect.poll(() => ocean.evaluate(element => {
    const range = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    return Math.abs(Number(element.style.getPropertyValue("--ocean-progress")) - scrollY / range);
  })).toBe(0);
  await expect.poll(() => ocean.evaluate((video: HTMLVideoElement) => video.seeking)).toBe(false);
  const atScroll = await time();
  await expect.poll(progress).toBeGreaterThan(0);
  await testInfo.attach("landing-parallax", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => ocean.evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 220)));
  expect(await time()).toBe(atScroll);
  await expect(page.getByRole("button", { name: /scene motion/ })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(time).toBe(0);
  await expect.poll(progress).toBe(0);
});

test("the static globe remains visible when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
      if (args[0] === "webgl2") return null;
      return getContext.apply(this, args);
    } as typeof getContext;
  });
  await page.goto("/");
  await expect(page.locator(".landing-poster")).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("globe-scene").locator("canvas")).toHaveCount(0);
});

test("the coffee outlook reveals once and reuses the result on reopen", async ({ page }, testInfo) => {
  let attempts = 0;
  await page.route("**/api/ai/coffee-outlook/*", route => {
    attempts++;
    if (attempts > 1) return route.fulfill({ json: {
      state: "data", generatedAt: null, coverage: "2022–2025",
      sections: ["Observed export values", "Potential research", "Compare trade quantities"],
    } });
    return route.fulfill({ json: {
      state: "outdated",
      generatedAt: "2026-11-26T00:00:00Z",
      coverage: "2022–2025",
      sections: [
        "If recent trade patterns persist, the United States could remain one of the largest covered markets in 2026.",
        "China’s export value grew 45.93% per year over 2022–2025.",
        "Rising export value can reflect higher prices, larger orders, or both.",
      ],
    } });
  });
  await page.goto("/mulai/090111");
  const leaders = page.getByRole("region", { name: "Top 3 destinations" });
  await expect(leaders.getByRole("listitem")).toHaveCount(3);
  await expect(leaders.getByText(/Export value \(USD\)/)).toBeVisible();
  await expect(leaders.getByRole("link", { name: /View monthly history/ }).first()).toHaveAttribute("href", /snapshot=.*#export-history$/);
  await expect(page.getByLabel("Trade year")).toBeHidden();
  const rankings = page.getByRole("table", { name: /^Destination rankings for / });
  const rankedNames = await rankings.getByRole("link").allTextContents();
  for (const [index, name] of rankedNames.slice(0, 3).entries()) {
    await expect(leaders.getByRole("listitem").nth(index)).toContainText(name.trim());
  }
  await expect(rankings.getByRole("link", { name: "United States" })).toBeVisible();
  const button = page.getByRole("button", { name: /Predict with AI/ });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Preparing AI insights…")).toBeVisible();
  await expect(page.locator(".ai-spinner")).toHaveCSS("animation-duration", "1.1s");
  await expect(page.getByText("Outdated analysis")).toBeVisible();
  const outlook = page.getByRole("region", { name: "Green coffee outlook" });
  const words = outlook.locator(".analysis-word");
  await expect(outlook.locator("time")).toHaveCount(0);
  await expect(words.first()).toHaveCSS("animation-name", "analysis-word-reveal");
  expect(parseFloat(await words.last().evaluate(element => getComputedStyle(element).animationDelay))).toBeGreaterThan(0);
  await expect(words.last()).toHaveCSS("opacity", "1");

  await checkPageWidth(page);
  await checkAccessibility(page);
  await testInfo.attach("coffee-outlook", { body: await page.screenshot(), contentType: "image/png" });
  await button.click();
  await button.click();
  await expect(outlook.getByText(/If recent trade patterns persist/)).toBeVisible();
  await expect(words).toHaveCount(0);
  expect(attempts).toBe(1);

  await page.reload();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.click();
  await expect(page.getByText("Data-based outlook")).toBeVisible();
  await expect(words.last()).toHaveCSS("animation-name", "none");
  await expect(words.last()).toHaveCSS("opacity", "1");
});

test("BPS research displays a monthly chart, accessible data, and the unavailable year", async ({ page }, testInfo) => {
  await page.goto("/mulai/090111?market=DE&compare=CN");
  await expect(page.getByRole("heading", { name: "Monthly export history" })).toBeVisible();
  await expect(page.getByTestId("import-chart").locator("svg.recharts-surface").first()).toBeVisible();
  await expect(page.locator(".recharts-line-curve")).toHaveCount(2);
  await page.getByText("View monthly data table").click();
  await expect(page.getByRole("table", { name: "Monthly exports for Germany and China" })).toBeVisible();
  await checkPageWidth(page);
  await checkAccessibility(page);
  await testInfo.attach("bps-monthly-comparison", { body: await page.screenshot(), contentType: "image/png" });

  await page.goto("/rankings/090111/276");
  await expect(page).toHaveURL(/\/mulai\/090111\?market=276$/);
  await expect(page.getByRole("heading", { name: "Monthly export history" })).toBeVisible();
  const filters = page.getByText("Change year or compare destinations", { exact: true });
  await filters.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Trade year")).toBeVisible();
  await page.getByLabel("Trade year").selectOption("2022");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("BPS has no monthly export data available for 2022.")).toBeVisible();
});

test("product navigation keeps the dark theme through browser history", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const hero = page.getByRole("heading", { name: "Find your next export market." });
  await expect(hero).toHaveCSS("color", "rgb(250, 252, 255)");
  await page.getByRole("link", { name: /Green coffee/ }).click();
  await expect(page.getByRole("heading", { name: "Green coffee", exact: true })).toBeVisible();
  await expect(page.locator("main:visible")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator(".research-shell:visible")).toHaveCSS("background-color", "rgb(9, 23, 34)");
  await page.goBack();
  await expect(hero).toBeVisible();
  await expect(hero).toHaveCSS("color", "rgb(250, 252, 255)");
  await checkPageWidth(page);
  await checkAccessibility(page);
});

test("a beginner compares markets with AI and carries the scenario into the export plan", async ({ page }, testInfo) => {
  let requests = 0;
  await page.route("**/api/ai/coffee-comparison/**", async route => {
    requests++;
    if (requests === 2) return route.fulfill({ json: {
      state: "data", coverage: "2025", generatedAt: null,
      sections: ["BPS recorded green coffee shipments to Germany.", "Agree on the planned net weight with your buyer.", "Verify buyer interest before committing."],
    } });
    const options = new URL(route.request().url()).searchParams;
    expect(options.get("first")).toBe("US");
    expect(options.get("second")).toBe("DE");
    expect(options.get("buyer")).toBe("second");
    expect(options.get("shipment")).toBe("sample");
    await route.fulfill({ json: {
      state: "current", coverage: "2025", generatedAt: "2026-11-30T00:00:00Z",
      sections: ["BPS recorded green coffee shipments to Germany.", "Confirm the sample grade and weight with your prospect.", "Verify buyer interest before committing."],
    } });
  });
  await page.goto("/mulai/090111");
  await page.getByText("Compare two markets with AI", { exact: true }).click();
  const comparison = page.getByRole("region", { name: "Green coffee market comparison" });
  const first = comparison.getByLabel("First destination");
  const second = comparison.getByLabel("Second destination");
  if (await second.inputValue() === "US") await second.selectOption("JP");
  await first.selectOption("US");
  await second.selectOption("DE");
  await expect(comparison.getByText(/Latest common year/)).toBeVisible();
  await expect(comparison.getByRole("link", { name: "UN Comtrade" })).toHaveCount(2);
  await expect(comparison.getByText("Unavailable", { exact: true })).toHaveCount(0);
  await comparison.getByLabel("What are you sending?").selectOption("sample");
  await comparison.getByLabel("Where do you have a buyer prospect?").selectOption("second");
  const explain = comparison.getByRole("button", { name: "Explain the comparison with AI" });
  await explain.click();
  await expect(comparison.getByRole("status")).toHaveText("Preparing AI insights…");
  await expect(comparison.getByText(/AI-assisted comparison/)).toBeVisible();
  await expect(comparison.getByText(/Confirm the sample grade and weight/)).toBeVisible();
  await expect.poll(() => comparison.locator(".analysis-word").evaluateAll(words =>
    words.every(word => getComputedStyle(word).opacity === "1"))).toBe(true);
  await checkPageWidth(page);
  await checkAccessibility(page);
  await testInfo.attach("market-comparison", { body: await comparison.screenshot(), contentType: "image/png" });
  await explain.click();
  await explain.click();
  expect(requests).toBe(1);
  await comparison.getByLabel("What are you sending?").selectOption("order");
  await explain.click();
  await expect(comparison.getByText("Data-based comparison")).toBeVisible();
  await expect(comparison.getByText(/Agree on the planned net weight/)).toBeVisible();
  await comparison.getByRole("link", { name: "Plan a shipment to Germany" }).click();
  await expect(page.getByText("Continue planning your shipment to Germany.")).toBeVisible();
  await page.getByRole("button", { name: "Create an export plan" }).click();
  const plan = page.getByRole("region", { name: "First Export Plan" });
  await expect(plan.getByRole("combobox", { name: "Destination", exact: true })).toHaveValue("DE");
  await expect(plan.getByLabel("Shipment type")).toHaveValue("order");
  await expect(plan.getByLabel("Prospective buyer")).toHaveValue("yes");
});
