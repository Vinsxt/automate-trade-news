import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("offline launcher denies production, hosted previews and CI before preparing resources", () => {
  for (const env of [{ NODE_ENV: "production" as const }, { VERCEL_ENV: "preview" }, { VERCEL: "1" }, { CI: "true" }, { CODESPACES: "true" }]) {
    const run = spawnSync(process.execPath, ["tests/rag/owner/dev.mjs"], {
      env: { NODE_ENV: "development", TRADE_OWNER_OFFLINE: "1", ...env }, timeout: 3000, encoding: "utf8",
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /requires local development/);
  }
});
