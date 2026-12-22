import { documents, digest } from "../expanded/inventory";
import passages from "./passages.json";

// Narrow snapshot of reviewed clauses only. No approval or dates written to the product database.
export const reviewDate = "2026-12-21";
const laws = documents
  .filter((d) => ["customs", "b292a552"].includes(d.key))
  .map((d) => ({
    ...d,
    first_discovered_at: reviewDate,
    last_checked_at: reviewDate,
    effective_on: d.key === "customs" ? "2023-01-02" : "2026-01-28",
    promulgated_on: d.key === "customs" ? "2022-11-03" : "2026-01-14",
  }));
export const reviewed = passages.map(([key, page, article, paragraph, text], i) => {
  const source = laws.find((d) => d.key === (key === "standard" ? "b292a552" : "customs"))!;
  const id = digest(String(key))
    .slice(0, 32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
  return {
    id,
    key: String(key),
    document_id: source.id,
    document_version_id: source.id,
    extraction_id: source.id,
    source,
    sequence_no: i * 2,
    chunker_version: "review",
    original_text: String(text),
    page_start: page,
    page_end: page,
    article,
    paragraph,
    hs_codes: [],
    locator: {},
    content_sha256: digest(String(text)),
  };
});
export const snapshot = {
  regulation_documents: laws,
  regulation_chunks: reviewed,
  regulation_embedding_queue: reviewed,
  regulation_document_versions: laws.map(({ id }) => ({
    id,
    document_id: id,
    source_reference_id: id,
    processing_status: "succeeded",
  })),
  regulation_source_references: laws.map(({ id, official_url }) => ({
    id,
    document_id: id,
    official_url,
    last_checked_at: reviewDate,
  })),
  regulation_download_receipts: laws.map(({ id }) => ({ version_id: id, state: "stored" })),
  regulation_status_observations: laws.map((d) => ({
    document_id: d.id,
    source_reference_id: d.id,
    reported_status: "Berlaku",
    effective_on: d.effective_on,
    promulgated_on: d.promulgated_on,
    verified_on: reviewDate,
    observed_at: reviewDate + "T00:00:00Z",
    relationships: [],
  })),
};
