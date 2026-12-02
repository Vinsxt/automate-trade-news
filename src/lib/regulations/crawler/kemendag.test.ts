import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load } from "cheerio";
import { legislationIdentity } from "../repository";
import { bpk } from "./adapters/bpk";
import { kemendag } from "./adapters/kemendag";
import { compareObservations, observationFields } from "./observations";

const fixture = (file: string) => load(readFileSync(new URL(`./fixtures/${file}`, import.meta.url)));
const amendment = new URL("https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-12-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor");

test("indexed Kemendag form variations share a BPK instrument identity while amendments stay separate", () => {
  const issuer = kemendag.inspect(fixture("kemendag-index-amendment.html"), amendment, "REGULATION_DETAIL");
  const mirror = bpk.inspect(fixture("bpk-amendment.html"), new URL("https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026"), "REGULATION_DETAIL");
  assert.ok(issuer.document && mirror.document);
  const keys = [issuer.document, mirror.document].map((doc) => legislationIdentity(doc.authority!, doc.type!, doc.number!, doc.year!));
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], legislationIdentity("Kementerian Perdagangan", "Permendag", "23", 2023));
  assert.equal(issuer.document.enactedOn, "2026-04-28");
  assert.equal(issuer.document.effectiveOn, undefined);
  assert.equal(issuer.document.sourceInstitution, "Kementerian Perdagangan Republik Indonesia");
  assert.equal(issuer.document.relationships[0]?.type, "amends");
  assert.equal(issuer.links[0]?.href, kemendag.seeds[1]);
  assert.deepEqual(issuer.document.pdfLinks, ["/peraturan/download/3352/2"]);
});

test("separates explicitly labelled annexes from the main instrument and excludes abstracts", () => {
  const $ = fixture("kemendag-index-amendment.html");
  // Synthetic label variants, independent of the archived record's zero annex count.
  $("body").append('<a href="/peraturan/stream/10/2">Unduh Lampiran</a><a href="/peraturan/stream/11/2">Abstrak</a>');
  const result = kemendag.inspect($, amendment, "REGULATION_DETAIL").document;
  assert.deepEqual(result?.pdfLinks, ["/peraturan/download/3352/2"]);
  assert.deepEqual(result?.annexLinks, ["/peraturan/stream/10/2"]);
});

test("preserves source conflicts and distinguishes missing fields from disagreement", () => {
  const bpk = observationFields({ judul: "Peraturan", status: "Berlaku", "tanggal berlaku": "2 Januari 2023" }, "law:a");
  const other = { identityKey: "law:b", legalStatus: "Tidak Berlaku", effectiveOn: "2023-01-03" };
  assert.deepEqual(compareObservations(other, bpk).map((item) => item.field), ["identityKey", "legalStatus", "effectiveOn"]);
  assert.deepEqual(compareObservations({ identityKey: "law:a", legalStatus: " berlaku ", effectiveOn: null }, bpk), []);
});
