import { expect, test } from "@playwright/test";
import { merchantLinks } from "../../src/lib/merchant-prototype";

for (const path of ["/", "/methodology"]) {
  test(`the merchant footer paints at the bottom of ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.keyboard.press("End");

    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeInViewport({ ratio: 0.95 });
    const navigation = footer.getByRole("navigation", { name: "Informasi dan kebijakan" });
    for (const { href, label } of merchantLinks) {
      const link = navigation.getByRole("link", { name: label, exact: true });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toBeInViewport();
    }

    await expect(async () => {
      const screenshot = await page.screenshot({ scale: "css" });
      const { painted, expected } = await footer.evaluate(async (element, png) => {
        const context = new OffscreenCanvas(1, 1).getContext("2d")!;
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)], { type: "image/png" }));
        const rect = element.getBoundingClientRect();
        // Sample the gutter to detect decorative layers that paint over the footer.
        context.drawImage(bitmap, rect.left + 8, rect.top + 24, 1, 1, 0, 0, 1, 1);
        const painted = Array.from(context.getImageData(0, 0, 1, 1).data);
        bitmap.close();
        context.fillStyle = getComputedStyle(element).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        const expected = Array.from(context.getImageData(0, 0, 1, 1).data);
        return { painted, expected };
      }, Array.from(screenshot));
      expect(painted).toEqual(expected);
    }).toPass({ timeout: 3000 });
  });
}
