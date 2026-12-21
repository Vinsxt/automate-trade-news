import assert from "node:assert/strict";
import test from "node:test";
import { isMerchantPublicPath, merchantLinks } from "../merchant-prototype";

test("prototype allows published trade and merchant pages and denies private feature routes", () => {
  ["/", "/pricing", "/methodology", "/mulai/090111", "/rankings/090111/842", "/trade/green-coffee.webp",
    ...merchantLinks.map(({ href }) => href)].forEach(path => assert.ok(isMerchantPublicPath(path), path));
  ["/api/regulations/search", "/api/regulations/ask", "/api/admin/ingest", "/api/guest/session",
    "/api/ai/coffee-outlook/a", "/api/trade", "/auth/callback", "/account", "/assistant", "/regulations",
    "/mulai/090111/private", "/trade/credits.md", "/trade/scroll-ocean.mp4"].forEach(path => assert.ok(!isMerchantPublicPath(path), path));
});
