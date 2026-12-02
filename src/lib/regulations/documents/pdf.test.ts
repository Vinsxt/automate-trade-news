import assert from "node:assert/strict";
import { test } from "node:test";
import { bpk } from "../crawler/adapters/bpk";
import { createTransport } from "../crawler/transport";
import { validatePdf } from "./pdf";

function tinyPdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
  ];
  let data = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = data.length;
    data += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = data.length;
  data += `xref\n0 4\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${data}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

test("PDF.js opens a valid PDF and rejects signature-only, truncated, and unparseable content", async () => {
  const pdf = tinyPdf();
  await validatePdf(pdf, 1000);
  await assert.rejects(validatePdf(Buffer.from("<html>Login</html>"), 1000), /invalid_pdf_structure/);
  await assert.rejects(validatePdf(pdf.subarray(0, -6), 1000), /invalid_pdf_structure/);
  await assert.rejects(validatePdf(Buffer.from("%PDF-1.4\nFake\n%%EOF\n"), 1000), /pdf_parser_rejected/);
});

test("the bounded PDF transport rejects oversized content and unsolicited 304s", async () => {
  const source = "/Download/1/test.pdf";
  let status = 304;
  const transport = createTransport(bpk, { requestLimit: 6, delayMs: 0, timeoutMs: 1000, retries: 0 },
    async (url) => url.pathname === "/robots.txt"
      ? { status: 200, body: Buffer.alloc(0), headers: {} }
      : { status, body: status === 304 ? Buffer.alloc(0) : tinyPdf(), headers: { "content-type": "application/pdf" } });
  const policy = { maxBytes: 20, timeoutMs: 1000, retries: 0, redirects: 0 };
  await assert.rejects(transport.downloadPdf(source, bpk.seeds[2], policy), /http_304/);
  status = 200;
  await assert.rejects(transport.downloadPdf(source, bpk.seeds[2], policy), /body_too_large/);
});

test("conditional requests use validators only on the recorded final validated URL", async () => {
  const original = new URL("/Download/1/test.pdf", bpk.seeds[2]);
  const final = new URL("/Download/2/test.pdf", original);
  const transport = createTransport(bpk, { requestLimit: 6, delayMs: 0, timeoutMs: 1000, retries: 0 },
    async (url, timeout, maxBytes, headers) => {
      if (url.pathname === "/robots.txt") return { status: 200, body: Buffer.alloc(0), headers: {} };
      assert.equal(timeout, 2000);
      assert.equal(maxBytes, 25_000_000);
      if (url.href === original.href) {
        assert.deepEqual(headers, {});
        return { status: 302, body: Buffer.alloc(0), headers: { location: final.href } };
      }
      assert.equal(headers?.["if-none-match"], 'W/"test"');
      assert.equal(headers?.["if-modified-since"], "Wed, 02 Dec 2026 01:00:00 GMT");
      return { status: 304, body: Buffer.alloc(0), headers: {} };
    });
  const policy = { maxBytes: 25_000_000, timeoutMs: 2000, retries: 0, redirects: 1 };
  const result = await transport.downloadPdf(original.href, bpk.seeds[2], policy, {
    finalUrl: final.href, etag: 'W/"test"', lastModified: "2026-12-02T01:00:00Z",
  });
  assert.equal(result.status, 304);
  await assert.rejects(transport.downloadPdf(original.href, bpk.seeds[2], { ...policy, redirects: 0 }), /redirect_rejected/);
});
