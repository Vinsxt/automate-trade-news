import { reviewedProductSections } from "./product-evidence";
import { z } from "zod";
import { createRegulationClient, createRegulationRepository, RegulationStorageError } from "../repository";
import { chunkEvidence, chunkerVersion, type CountTokens } from "./chunk";
import { extractHtml } from "./extract-html";
import { extractPdf } from "./extract-pdf";
import { parseLegalPages } from "./legal";
import { recoverRegistryPdf } from "./registry-recovery";
import { legalPdfEvidence } from "../validity/provisions";

type Options = { count: CountTokens; limit: number; versionId?: string; development?: boolean; pendingOnly?: boolean };
const storageUrl = z.object({ finalUrl: z.url({ protocol: /^https$/ }) });
const reviewableChunkErrors = ["chunk_context_too_long", "unsplittable_provision_token", "oversized_table_row"];

export async function extractRegulationOriginals(
  options: Options,
  db = createRegulationClient(),
  report: (event: Record<string, unknown>) => void = () => {},
) {
  const repo = createRegulationRepository(db);
  const queue = db.from("regulation_extraction_queue").select();
  const candidates = options.versionId
    ? await (options.pendingOnly ? queue : db.from("regulation_document_versions").select()).eq("id", options.versionId)
    : await queue.order("downloaded_at").order("id").limit(options.limit);
  if (candidates.error || !candidates.data || (options.versionId && !options.pendingOnly && !candidates.data.length)) {
    throw new Error("extraction_queue_unavailable");
  }
  const results = { processed: 0, review: 0, failed: 0 };
  for (const row of candidates.data) {
    const versionId = row.id!;
    let failure = "extraction_original_unavailable";
    try {
      const receipt = await db.from("regulation_download_receipts").select("stored_receipt")
        .eq("version_id", versionId).eq("state", "stored").order("source_reference_id").order("source_url").limit(1).maybeSingle();
      if (receipt.error || !receipt.data) throw new Error(failure);
      const bytes = await repo.readOriginalObject(row.storage_path!, row.byte_size!, row.content_sha256!);
      if (!bytes) throw new Error(failure);

      failure = "extraction_metadata_unavailable";
      const document = await db.from("regulation_documents")
        .select("id,title,category,regulation_type,regulation_number,regulation_year,enacted_on,promulgated_on,effective_on").eq("id", row.document_id!).single();
      if (document.error || !document.data) throw new Error(failure);

      failure = "document_parse_failed";
      const pdf = row.mime_type === "application/pdf";
      const originalPdf = pdf ? await extractPdf(bytes) : undefined;
      const pages = originalPdf?.pages ?? [];
      const originalHtml = pdf ? undefined : extractHtml(bytes.toString("utf8"), storageUrl.parse(receipt.data.stored_receipt).finalUrl);
      const legal = parseLegalPages(pages);
      const recovery = originalPdf && row.content_sha256 ? recoverRegistryPdf(pages, row.content_sha256) : undefined;
      const body = recovery?.omittedAnnex ? parseLegalPages(recovery.body) : legal;
      const reviewed = originalPdf && row.content_sha256 ? reviewedProductSections(row.content_sha256) : [];
      const sections = originalHtml?.sections ?? [...body.sections, ...reviewed];
      const parserVersion = (originalPdf?.parserVersion ?? originalHtml!.parserVersion) + (recovery ? `/reviewed-${recovery.revision}` : "");
      // PostgreSQL text cannot contain NUL. Preserve its location as an escaped marker in the raw extraction.
      const raw = (originalPdf ? pages.map((page) => `[PDF page ${page.number}]\n${page.original}`).join("\n\f\n")
        : originalHtml!.original).replace(/\0/g, "\\u0000");
      const cleaned = sections.flatMap((section) => section.parts.map((part) => part.text)).join("\n");
      const warnings = [...(originalHtml?.warnings ?? [])];
      if (body.ocrPages.length) warnings.push("pdf_pages_need_ocr");
      if (body.tablePages.length) warnings.push("pdf_tables_need_review");
      if (!sections.length) warnings.push("no_usable_text");

      failure = "regulation_chunking_failed";
      const { id, title, category, regulation_type, regulation_number, regulation_year } = document.data;
      let chunks: ReturnType<typeof chunkEvidence> = [];
      try {
        chunks = chunkEvidence(sections, {
          documentId: id, versionId, title, parserVersion,
          identifier: [regulation_type, regulation_number, regulation_year].filter(Boolean).join(" "),
          guidance: category !== "legislation",
        }, options.count);
      } catch (error) {
        if (!(error instanceof Error) || !reviewableChunkErrors.includes(error.message)) throw error;
        warnings.push(error.message);
      }

      const legalEvidence = pdf && category === "legislation" ? legalPdfEvidence(title, recovery?.evidencePages ?? pages, body.tablePages) : null;
      if (legalEvidence && recovery?.reviewedLegal) {
        legalEvidence.starts.push(...recovery.reviewedLegal.starts);
        legalEvidence.relationships.push(...recovery.reviewedLegal.relationships);
      }
      if (legalEvidence && recovery?.signing) {
        const signingPage = recovery.evidencePages.filter((page) => page.number === recovery.signing?.page);
        for (const date of legalPdfEvidence(title, signingPage, []).otherDates) {
          if (!legalEvidence.otherDates.some((entry) => entry.field === date.field && entry.value === date.value)) {
            legalEvidence.otherDates.push(date);
          }
        }
      }
      const source = await db.from("regulation_source_references").select("source_id,raw_metadata")
        .eq("id", row.source_reference_id!).single();
      if (source.error || !source.data) throw new Error("extraction_source_unavailable");
      if (options.development || source.data.source_id === "ditjen_pp") {
        const metadata = document.data;
        const dateChecks = { enactedOn: metadata.enacted_on, promulgatedOn: metadata.promulgated_on, expiresOn: null };
        if (legalEvidence?.otherDates.some(({ field, value }) => dateChecks[field] && dateChecks[field] !== value) ||
            (metadata.effective_on && legalEvidence?.starts.some(({ effectiveOn }) => effectiveOn !== metadata.effective_on))) {
          warnings.push("registry_signed_date_conflict");
        }
        const gazette = z.object({ "nomor pengundangan": z.string() }).safeParse(source.data.raw_metadata).data?.["nomor pengundangan"];
        const colophons = [...raw.matchAll(/(?:BERITA|LEMBARAN) NEGARA REPUBLIK INDONESIA\s+TAHUN\s+(\d{4})\s+NOMOR\s+(\d+)/gi)];
        if (gazette && (recovery?.signing ? recovery.signing.gazette !== Number(gazette)
          : colophons.length === 1 && (colophons[0][2] !== gazette || Number(colophons[0][1]) !== regulation_year))) {
          warnings.push("registry_gazette_conflict");
        }
        if (!legalEvidence?.otherDates.some(({ field }) => field === "promulgatedOn")) warnings.push("registry_signed_promulgation_unverified");
      }
      const quality = {
        totalPages: pdf ? pages.length : null,
        extractedPages: pdf ? pages.length - legal.ocrPages.length : null,
        usablePages: pdf ? new Set(chunks.flatMap((chunk) => chunk.page_start === undefined ? [] :
          Array.from({ length: (chunk.page_end ?? chunk.page_start) - chunk.page_start + 1 },
            (_, index) => chunk.page_start! + index))).size : null,
        totalCharacters: cleaned.length,
        rawCharacters: pdf ? pages.reduce((total, page) => total + page.original.length, 0) : raw.length,
        totalTokens: cleaned ? options.count(cleaned) : 0,
        chunks: chunks.length,
        emptyPages: pages.filter((page) => !page.original.trim()).map((page) => page.number),
        ocrPages: legal.ocrPages,
        tablePages: legal.tablePages,
        warnings,
        legalEvidence,
        reviewedProductRows: reviewed.length,
        ...(recovery && { recovery: { method: "rendered_official_pdf_review", revision: recovery.revision, signing: recovery.signing,
          omittedAnnex: recovery.omittedAnnex } }),
      };

      failure = "extraction_persistence_failed";
      const stored = await db.rpc("finish_regulation_extraction", {
        version_id: versionId, method: pdf ? "pdf_text" : "html_dom", parser: parserVersion, chunker: chunkerVersion,
        source_text: raw.trim() ? raw : "[No extractable HTML content]", clean_text: cleaned,
        quality_report: quality, chunks, force_reprocess: Boolean(options.versionId && !options.pendingOnly),
      });
      if (stored.error) throw new Error(failure);
      for (const chunk of chunks) {
        const evidence = chunk.locator.productEvidence;
        if (!evidence) continue;
        failure = "product_hs_metadata_write_failed";
        const tagged = await db.from("regulation_chunks").update({
          hs_codes: [evidence.code], hs_edition: evidence.edition, hs_verified_on: evidence.verifiedOn ?? "2026-12-04",
        }).eq("id", chunk.id).select("id").single();
        if (tagged.error || !tagged.data) throw new Error(failure);
      }
      results.processed++;
      if (warnings.length) results.review++;
      report({ event: "regulation_extracted", versionId, extractionId: stored.data, ...quality });
    } catch (error) {
      results.failed++;
      report({ event: "regulation_extraction_failed", versionId,
        code: error instanceof RegulationStorageError ? error.code : failure });
    }
  }
  return results;
}
