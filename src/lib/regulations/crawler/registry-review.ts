import { createHash } from "node:crypto";
import { registryTopics } from "./adapters/ditjen-pp";
import { CrawlFailure } from "./transport";
import { normalizeLegalStatus } from "../validity/status";
import { instrumentKey } from "../validity/relationships";
import type { DiscoveredDocument } from "./types";

// The registry calls the PDF a draft. The signed original and the issuer's
// record agree on its enacted title, promulgation date and gazette number.
export function reviewedRegistryOriginal(url: string, snapshot: ReturnType<typeof registrySnapshot>) {
  if (url !== "https://peraturan.go.id/id/permenkeu-no-68--tahun-2025" ||
      snapshot.metadataSha256 !== "43aef51be7438f791017ce4ca6d3b75c636f8472347160f8435d7c7b8dfa9f34") return;
  return {
    sha256: "8ce0423fc9fc0b00d50ec713f64f2c7b4fc8fbbbc1f7cbc133d9e230d9da73d0",
    title: "Peraturan Menteri Keuangan Nomor 68 Tahun 2025 Tentang Perubahan Atas Peraturan Menteri Keuangan Nomor 38 Tahun 2024 Tentang Penetapan Barang Ekspor yang Dikenakan Bea Keluar dan Tarif Bea Keluar",
    issuerUrl: "https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025",
  };
}

function nonbindingFilename(input: string) {
  try {
    const filename = decodeURIComponent(new URL(input).pathname);
    return /(?:^|[\/_+ .-])(?:rancangan|draft|rpmk|rpp|abstrak|abstract|working[+_ -]copy)(?=[+_ ./-]|$)/i.test(filename);
  } catch { return true; }
}

export function registryCandidate(document: DiscoveredDocument, pdfUrls: string[]) {
  const reasons: string[] = [];
  const identity = document.type && document.number && document.year ? `${document.type} ${document.number} Tahun ${document.year}` : null;
  if (!identity || !document.authority || !instrumentKey(identity) || instrumentKey(identity) !== instrumentKey(document.title)) {
    reasons.push("registry_identity_conflict");
  }
  if (/\b(?:rancangan|draft|rpmk|rpp|working copy)\b/i.test(document.title) ||
      pdfUrls.some(nonbindingFilename)) {
    reasons.push("registry_draft_or_nonbinding_file");
  }
  if (pdfUrls.length !== 1) reasons.push("registry_original_uncertain");
  if (!document.enactedOn || !document.promulgatedOn || !document.raw["nomor pengundangan"]) {
    reasons.push("registry_gazette_metadata_missing");
  }
  if (normalizeLegalStatus(document.legalStatus) === "UNKNOWN" || (document.enactedOn && document.promulgatedOn && document.enactedOn > document.promulgatedOn) ||
      (document.effectiveOn && document.enactedOn && document.effectiveOn < document.enactedOn)) {
    reasons.push("registry_legal_metadata_uncertain");
  }
  return { identity, status: reasons.length ? "quarantined" as const : "metadata_checked" as const, reasons };
}

export function registrySnapshot(document: DiscoveredDocument, pdfUrls: string[]) {
  const snapshot = {
    title: document.title, pdfUrls,
    ...registryCandidate(document, pdfUrls),
    topics: registryTopics(document.subject ?? document.title),
    issuer: document.authority ?? null,
    enactedOn: document.enactedOn ?? null, promulgatedOn: document.promulgatedOn ?? null,
    effectiveOn: document.effectiveOn ?? null, gazette: document.raw["nomor pengundangan"] ?? null,
    legalStatus: document.legalStatus ?? null, relationships: document.relationships,
  };
  return { ...snapshot, metadataSha256: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex") };
}

export function verifyRegistryPdfHeading(text: string, document: DiscoveredDocument) {
  const header = text.normalize("NFKC").replace(/\s+/g, " ").slice(0, 600)
    .split(/\b(?:tentang|dengan rahmat|menimbang)\b/i, 1)[0];
  const identity = instrumentKey(header.replace(/\s+republik indonesia\s+/gi, " "));
  if (!identity || identity !== instrumentKey(document.title) ||
      /\b(?:rancangan|draft|rpmk|rpp|abstrak|abstract)\b/i.test(header)) {
    throw new CrawlFailure("registry_pdf_identity_uncertain");
  }
}
