import { createHash } from "node:crypto";
import { registryTopics } from "./adapters/ditjen-pp";
import { CrawlFailure } from "./transport";
import { normalizeLegalStatus } from "../validity/status";
import { instrumentKey } from "../validity/relationships";
import type { DiscoveredDocument } from "./types";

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
