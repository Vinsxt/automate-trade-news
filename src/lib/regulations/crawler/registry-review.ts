import { createHash } from "node:crypto";
import { z } from "zod";
import { ditjenPp, registryTopics } from "./adapters/ditjen-pp";
import { approvedUrl } from "./filters";
import { CrawlFailure } from "./transport";
import { instrumentKey } from "../validity/relationships";
import type { DiscoveredDocument } from "./types";

export function registryCandidate(document: DiscoveredDocument, pdfUrls: string[]) {
  const reasons: string[] = [];
  const identity = document.type && document.number && document.year ? `${document.type} ${document.number} Tahun ${document.year}` : null;
  if (!identity || !document.authority || !instrumentKey(identity) || instrumentKey(identity) !== instrumentKey(document.title)) {
    reasons.push("registry_identity_conflict");
  }
  if (/\b(?:rancangan|draft|rpmk|rpp|working copy)\b/i.test(document.title) ||
      pdfUrls.some((url) => /(?:^|[\/_+ .-])(?:rancangan|draft|rpmk|rpp|abstrak|abstract|working[+_-]copy)(?=[+_ ./-]|$)/i.test(url.replace(/%20/gi, " ")))) {
    reasons.push("registry_draft_or_nonbinding_file");
  }
  if (pdfUrls.length !== 1) reasons.push("registry_original_uncertain");
  if (!document.enactedOn || !document.promulgatedOn || !document.raw["nomor pengundangan"]) {
    reasons.push("registry_gazette_metadata_missing");
  }
  if (!document.legalStatus || (document.enactedOn && document.promulgatedOn && document.enactedOn > document.promulgatedOn) ||
      (document.effectiveOn && document.enactedOn && document.effectiveOn < document.enactedOn)) {
    reasons.push("registry_legal_metadata_uncertain");
  }
  return { identity, status: reasons.length ? "quarantined" as const : "metadata_checked" as const, reasons };
}

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const gazetteUrl = z.url({ protocol: /^https$/ }).refine((input) => {
  const url = new URL(input);
  return url.hostname.endsWith(".go.id") && !url.username && !url.password && !url.port;
});
const reviewedDocument = z.strictObject({
  registryUrl: z.url().refine((input) => {
    const url = approvedUrl(ditjenPp, input);
    return url?.href === input && ditjenPp.classify(url) === "REGULATION_DETAIL";
  }),
  pdfUrl: z.url().refine((input) => approvedUrl(ditjenPp, input, undefined, "pdf")?.href === input),
  metadataSha256: hash,
  pdfSha256: hash,
  gazetteUrl,
  effectiveOn: z.iso.date().optional(),
});
type ReviewedDocument = z.infer<typeof reviewedDocument>;

const reviewedBatch = z.strictObject({
  approvalReference: z.string().trim().min(3).max(240),
  documents: z.array(reviewedDocument).min(1).max(5),
}).refine(({ documents }) => new Set(documents.map(({ registryUrl }) => registryUrl)).size === documents.length &&
  new Set(documents.map(({ pdfUrl }) => pdfUrl)).size === documents.length, "Reviewed URLs must be unique");

export function parseRegistryBatch(value: unknown) {
  return reviewedBatch.parse(value);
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

export function verifyRegistryCandidate(document: DiscoveredDocument, pdfUrls: string[], review: ReviewedDocument) {
  const snapshot = registrySnapshot(document, pdfUrls);
  if (snapshot.status === "quarantined") throw new CrawlFailure("registry_quarantined");
  if (snapshot.metadataSha256 !== review.metadataSha256 || pdfUrls[0] !== review.pdfUrl ||
      (review.effectiveOn && document.effectiveOn && review.effectiveOn !== document.effectiveOn) ||
      (review.effectiveOn && document.enactedOn && review.effectiveOn < document.enactedOn)) {
    throw new CrawlFailure("registry_review_changed");
  }
}

export function verifyRegistryOriginal(finalUrl: URL, body: Uint8Array, review: ReviewedDocument) {
  if (finalUrl.href !== review.pdfUrl || createHash("sha256").update(body).digest("hex") !== review.pdfSha256) {
    throw new CrawlFailure("registry_pdf_changed");
  }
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
