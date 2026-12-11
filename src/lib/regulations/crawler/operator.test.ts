import assert from "node:assert/strict";
import { test } from "node:test";
import type { createRegulationClient } from "../repository";
import { outsideDiscoveryWindow, parseRegulationArgs, runRegulations } from "./operator";

test("CLI rejects arbitrary URLs, unsafe budgets, and resume in dry-run", () => {
  for (const args of [
    ["--url=https://localhost/"], ["--source=https://localhost/"], ["--requests=201"], ["--limit=21"],
    ["--delay-ms=100"], ["--topic=https://localhost/"],
    ["--dry-run", "--source=bpk", "--resume=123e4567-e89b-42d3-a456-426614174000"],
  ]) assert.throws(() => parseRegulationArgs(args));
});

test("dry-run never uses the database or downloader and reports bounded results", async () => {
  const events: Record<string, unknown>[] = [];
  const urls: string[] = [];
  const forbiddenDb = new Proxy({}, {
    get() { throw new Error("dry-run attempted to access persistent data"); },
  }) as ReturnType<typeof createRegulationClient>;
  const result = await runRegulations(parseRegulationArgs([
    "--source=bpk", "--dry-run", "--limit=1", "--requests=4", "--retries=0",
  ]), (event) => events.push(event), {
    db: forbiddenDb, approvedSources: "bpk",
    network: async (url) => {
      urls.push(url.pathname);
      const robots = url.pathname === "/robots.txt";
      const listing = url.pathname === "/Search";
      const details = '<div class="row"><div class="col-lg-3 fw-bold">Judul</div><div class="col-lg-9">Ekspor</div></div>' +
        '<a class="download-file" href="/Download/1/official.pdf">PDF</a>';
      return { status: 200, headers: { "content-type": robots ? "text/plain" : "text/html" },
        body: Buffer.from(robots || listing ? "" : details) };
    },
  });
  assert.equal(result, true);
  assert.equal(events.filter((event) => event.event === "candidate").length, 1);
  assert.equal(events.at(-1)?.requests, 4);
  assert.equal(urls.some((url) => url.includes("Download")), false);
});

test("default approval gate rejects Kemendag and DJBC before making requests", async () => {
  for (const source of ["kemendag", "djbc"]) {
    const events: Record<string, unknown>[] = [];
    const result = await runRegulations(parseRegulationArgs([`--source=${source}`, "--dry-run"]),
      (event) => events.push(event), { approvedSources: "bpk", network: async () => { throw new Error("unexpected request"); } });
    assert.equal(result, false);
    assert.equal(events[0]?.event, "source_rejected");
  }
});


test("the discovery window keeps undated, updated and legally related instruments eligible", () => {
  const since = "2026-09-01";
  const old = { promulgatedOn: "2023-07-10", relationships: [] };
  assert.equal(outsideDiscoveryWindow(old, since), true);
  assert.equal(outsideDiscoveryWindow({ ...old, updatedOn: since }, since), false);
  assert.equal(outsideDiscoveryWindow({ relationships: [] }, since), false);
  assert.equal(outsideDiscoveryWindow({ ...old, relationships: [{
    type: "amended_by", identifier: "Permendag 6 Tahun 2026", locator: "diubah oleh",
  }] }, since), false);
});
