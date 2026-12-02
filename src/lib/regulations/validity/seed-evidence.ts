import type { ExtractedEvidence, RegulationRecord, StatusEvidence } from "./resolve";
import { instrumentKey } from "./relationships";

const publishedReview = "https://pusdiklat.kemendag.go.id/storage/publikasi/OKA3EDIY17cShdMCc5HNJLpHZm1p1PNzpciLdirD.pdf#page=48";
const gazette = "https://peraturan.bpk.go.id/Download/317197/no-23-tahun-2023.pdf#page=45";

/** Corroborating official evidence outside the approved automated source adapters. */
const baseReference = "https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023";

export function seedEvidence(documents: RegulationRecord[], observations: StatusEvidence[] = []): ExtractedEvidence[] {
  const base = documents.filter((row) => row.category === "legislation" && row.type && row.number && row.year &&
    instrumentKey(`${row.type} ${row.number} Tahun ${row.year}`) === "permendag:23:2023");
  const verifiedId = observations.find((row) => row.sourceUrl === baseReference && base.some((doc) => doc.id === row.documentId))?.documentId;
  const documentId = verifiedId ?? (base.length === 1 ? base[0].id : null);
  if (!documentId) return [];
  return [
    { documentId, url: publishedReview, relationships: [], review: [],
      starts: [{ effectiveOn: "2023-07-19", url: publishedReview, locator: "Kemendag publication, p. 48" }] },
    { documentId, url: gazette, starts: [], review: [{ operation: "transition" }],
      relationships: [{ type: "revokes", scope: "document", identifier: "Permendag Nomor 19 Tahun 2021",
        href: "https://peraturan.bpk.go.id/Details/204854/permendag-no-19-tahun-2021",
        locator: "Pasal 53–54", evidence: "Repeal takes effect when Permendag 23/2023 enters into force; Pasal 54 specifies seven working days after promulgation." }] },
  ];
}
