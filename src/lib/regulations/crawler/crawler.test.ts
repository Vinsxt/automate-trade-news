import assert from "node:assert/strict";
import { test } from "node:test";
import { bpk } from "./adapters/bpk";
import { crawlSource } from "./index";
import { createTransport, isPublicAddress, type NetworkResponse } from "./transport";

function response(status: number, body = "", headers: NetworkResponse["headers"] = {}): NetworkResponse {
  return { status, body: Buffer.from(body), headers: { "content-type": "text/html; charset=utf-8", ...headers } };
}

const limits = { requestLimit: 12, delayMs: 0, timeoutMs: 1000, retries: 1 };

test("only globally reachable DNS answers can be used", () => {
  for (const address of ["127.0.0.1", "100.100.10.10", "169.254.169.254", "198.18.0.1", "192.0.2.1",
    "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1", "2001:db8::1", "2002::1"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("1.1.1.1"), true);
  assert.equal(isPublicAddress("2606:4700::1111"), true);
});

test("rejects redirects before making any network request to their destination", async () => {
  const requested: string[] = [];
  const network = async (url: URL) => {
    requested.push(url.href);
    return url.pathname === "/robots.txt" ? response(200, "", { "content-type": "text/plain" }) :
      response(302, "", { location: "https://127.0.0.1/Admin" });
  };
  const transport = createTransport(bpk, limits, network);
  await assert.rejects(transport.page(bpk.seeds[0]), /redirect_rejected/);
  await assert.rejects(transport.downloadPdf("/Download/1/original.pdf", bpk.seeds[2]), /redirect_rejected/);
  assert.ok(requested.every((url) => url.startsWith("https://peraturan.bpk.go.id/")));
});

test("checks robots for PDF paths and stops a source that explicitly denies access", async () => {
  let calls = 0;
  const transport = createTransport(bpk, limits, async (url) => {
    calls++;
    if (url.pathname === "/robots.txt") return response(200, "User-agent: *\nDisallow: /Download", { "content-type": "text/plain" });
    return response(403);
  });
  await assert.rejects(transport.downloadPdf("/Download/1/original.pdf", bpk.seeds[2]), /robots_disallowed/);
  assert.equal(calls, 1);
  await assert.rejects(transport.page(bpk.seeds[0]), /source_access_denied/);
  await assert.rejects(transport.page(bpk.seeds[1]), /source_access_denied/);
  assert.equal(calls, 2);
});

test("suspends on long Retry-After and rejects an HTML response posing as PDF", async () => {
  const longWait = createTransport(bpk, limits, async (url) => url.pathname === "/robots.txt"
    ? response(200, "", { "content-type": "text/plain" })
    : response(429, "", { "retry-after": "120" }));
  await assert.rejects(longWait.page(bpk.seeds[0]), /retry_after_suspend/);
  assert.equal(longWait.attempts(), 2);
  const disguised = createTransport(bpk, limits, async (url) => url.pathname === "/robots.txt"
    ? response(200, "", { "content-type": "text/plain" })
    : response(200, "<html>Not PDF</html>", { "content-type": "application/pdf" }));
  await assert.rejects(disguised.downloadPdf("/Download/1/original.pdf", bpk.seeds[2]), /unexpected_pdf_type/);
});

test("Crawlee follows pagination and deduplicates detail ID aliases within the hard request budget", async () => {
  const calls: string[] = [];
  const accepted: string[] = [];
  const failures: string[] = [];
  const progress = {
    pending: [{ url: "https://peraturan.bpk.go.id/Search?keywords=Ekspor", kind: "SEARCH_RESULTS" as const, depth: 0 }],
    seen: [],
  };
  const report = await crawlSource(bpk, {
    ...limits, requestLimit: 6, documentLimit: 3, progress,
    network: async (url) => {
      calls.push(url.href);
      if (url.pathname === "/robots.txt") return response(200, "", { "content-type": "text/plain" });
      if (url.pathname === "/Search" && !url.searchParams.has("p")) return response(200,
        '<div class="pagination"><a href="?keywords=Ekspor&p=2">2</a></div>');
      if (url.pathname === "/Search") return response(200,
        '<div class="fs-2 fw-bold"><a href="/Details/1/sample">Kepabeanan</a><a href="/Details/1/alias">Kepabeanan</a>' +
        '<a href="/Details/2/missing">Ekspor</a><a href="/Details/3/temporary">Ekspor</a></div>');
      if (url.pathname.includes("/2/")) return response(404);
      if (url.pathname.includes("/3/")) return response(503);
      return response(200, '<div class="row"><div class="col-lg-3 fw-bold">Judul</div><div class="col-lg-9">Kepabeanan</div></div>' +
        '<a class="download-file" href="/Download/1/original.pdf">PDF</a>');
    },
    onDocument: async ({ url }) => { accepted.push(url); },
    onFailure: async ({ code }) => { failures.push(code); },
  });
  assert.deepEqual(accepted, ["https://peraturan.bpk.go.id/Details/1/sample"]);
  assert.deepEqual(failures, ["http_404"]);
  assert.equal(calls.some((url) => url.endsWith("p=2")), true);
  assert.equal(calls.some((url) => url.includes("alias") || url.includes("Download")), false);
  assert.equal(report.requests, 6);
  assert.equal(report.stopReason, "request_limit");
  assert.equal(report.progress.pending[0]?.url.endsWith("/3/temporary"), true);
});
