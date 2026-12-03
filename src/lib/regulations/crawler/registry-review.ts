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
