import { catalogProduct, hasProduct, inferProduct } from "../products";
import { quarantineDocumentCodes, readProductEvidence } from "../documents/product-evidence";
import { excludesProductionAnnex } from "../documents/registry-recovery";
import type { RegulationDatabase } from "../database.types";
import { createRegulationClient } from "../repository";
import { loadRegulationValidity, validityOptions } from "../validity/retrieval";
import { instrumentKey } from "../validity/relationships";
import { hydrate, read } from "../vectors/store";
import { productionNamespace } from "../vectors/pinecone";
import { describesEntity, explainsPaperwork, supportsQuery, understandQuery, type SearchInput } from "./query";
import { hasProvisionHeading, matchesParagraph } from "./reference";
import { questionRequirements, type RetrievalHints } from "./question";

type Db = ReturnType<typeof createRegulationClient>;
type Semantic = (query: string, count: number) => Promise<{ id: string; score?: number }[]>;

export function fuseRanks(ranked: string[][], k: number) {
  const scores = new Map<string, number>();
  for (const channel of ranked) {
    for (const [index, id] of [...new Set(channel)].entries()) {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
    }
  }
  return scores;
}

function officialUrl(value?: string | null) {
  if (!value) return [];
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      (url.hostname === "go.id" || url.hostname.endsWith(".go.id")) ? [url.href] : [];
  } catch { return []; }
}

export async function hybridSearch(input: SearchInput, db: Db, settings: {
  index: string; namespace: string; semantic?: Semantic; freshnessDays?: number; timings?: Record<string, number>;
  hints?: RetrievalHints; contextualDocuments?: boolean; clarify?: boolean;
  contextFocus?: "issuer" | "cost";
}) {
  const processing = performance.now();
  const query = understandQuery(input.query);
  const requestedHs = input.hsCode ?? query.hsCode;
  const incompleteHs = !input.hsCode && /\.xx$/i.test(query.hsRaw ?? "");
  const requestedParent = requestedHs?.slice(0, 6);
  const selectedHs = input.productHs ?? (requestedParent && hasProduct(requestedParent) ? requestedParent : undefined) ??
    inferProduct(input.product ?? input.query);
  const product = selectedHs && (!requestedHs || requestedHs.startsWith(selectedHs)) ? catalogProduct(selectedHs) : undefined;
  const lookupHs = requestedHs ?? product?.hsCode;
  const overview = !lookupHs && !input.product ? query.generalExport : null;
  const requirements = questionRequirements(input.query);
  const documentsOverview = settings.contextualDocuments || (requirements.length > 1 && requirements.includes("documents") &&
    /\b(?:ekspor|export(?:ing)?)\b/.test(query.normalized));
  const licensingOverview = overview === "licensing" || (requirements.length > 1 && requirements.includes("licensing") &&
    /\b(?:ekspor|export(?:ing)?)\b/.test(query.normalized));
  const explain = query.explainEntities && !lookupHs && !query.commodity && !query.destination && !query.supportingDocuments;
  const generalProcedure = !query.commodity && !lookupHs && !query.destination &&
    (query.procedures.includes("PEB") || overview !== null || query.invoiceComparison);
  const customsDocuments = requirements.includes("documents") || documentsOverview || query.intent === "required_documents" ||
    overview === "procedure" || query.invoiceComparison || /\bdokumen pelengkap pabean\b/.test(query.normalized);
  const options = validityOptions.parse({ mode: input.mode ?? (query.historical || input.asOf ? "historical" : "current"),
    asOf: input.asOf ?? query.asOf ?? undefined, freshnessDays: settings.freshnessDays });
  const warnings = ["official_sources_in_corpus_only"];
  if (incompleteHs) warnings.push("incomplete_hs_code");
  if ((!product && (input.product || input.productHs)) || (input.productCategory && input.productCategory !== product?.category)) warnings.push("product_context_unresolved");
  if (query.destination || query.importRules) warnings.push("destination_country_rules_outside_scope");
  if (options.mode === "historical" && !input.asOf && !query.asOf) warnings.push("historical_date_unspecified");
  const summary = {
    query: input.query, normalizedQuery: query.normalized, intent: query.intent,
    understood: { language: query.language, commodity: query.commodity, hsCode: lookupHs ?? null, hsInput: query.hsRaw,
      law: query.law, article: query.article, procedure: query.procedure, procedures: query.procedures, entities: query.requested, origin: query.origin, destination: query.destination },
    appliedFilters: input.filters, mode: options.mode, asOf: options.asOf,
  };
  if (settings.timings) settings.timings.query_processing = (settings.timings.query_processing ?? 0) + performance.now() - processing;
  if (query.foreignImportOnly || settings.clarify) {
    return { ...summary, ...(lookupHs && { productCoverage: "insufficient_evidence", product: product ?? null, jurisdiction: "ID" }),
      retrieval: "skipped", status: "insufficient_evidence", warnings, evidence: [] };
  }
  const [lawType, lawNumber, lawYear] = query.law?.split(":") ?? [];
  const args: RegulationDatabase["public"]["Functions"]["search_regulation_chunks"]["Args"] = {
    terms: query.terms, law_type: lawType ?? null, law_number: lawNumber ?? null, law_year: lawYear ? Number(lawYear) : null,
    article_no: query.article, hs_code: requestedHs, category_filter: input.filters.category ?? null, year_filter: input.filters.year ?? null,
    historical: options.mode === "historical", candidate_limit: input.topK, index_name: settings.index, namespace_name: settings.namespace,
  };
  const lexical = async (extra: Partial<typeof args> = {}) =>
    read(await db.rpc("search_regulation_chunks", { ...args, ...extra })) ?? [];
  const scopedProductIds = async () => lookupHs
    ? read(await db.from("regulation_embedding_queue").select("id")
      .contains("locator", { productEvidence: { productCodes: [lookupHs] } }).order("id").limit(60)) ?? []
    : [];
  const generalIds = async (licensing: boolean) => {
    const base = read(await db.from("regulation_documents").select("id").eq("regulation_type", licensing ? "Permendag" : "PMK")
      .eq("regulation_number", licensing ? "23" : "155/PMK.04/2022").eq("regulation_year", licensing ? 2023 : 2022).maybeSingle());
    return base ? read(await db.from("regulation_embedding_queue").select("id")
      .eq("document_id", base.id).in("article", licensing ? ["2"] : customsDocuments ? ["2", "3", "5", "12"] : ["2", "3", "4", "5"])
      .order("sequence_no").limit(12)) ?? [] : [];
  };
  const generalWork = query.law || query.article ? Promise.resolve([]) : Promise.all([
    overview !== "licensing" && (product || generalProcedure || documentsOverview) ? generalIds(false) : [],
    licensingOverview ? generalIds(true) : [],
  ]).then((rows) => rows.flat());
  // Definitions with an explicit controlled term can use lexical aliases alone.
  const semantic = options.mode === "current" && !query.termDefinition && settings.semantic;
  const semanticWork = semantic ? semantic(settings.hints?.semantic ?? query.normalized, input.topK).then((hits) => ({ hits, available: true }))
    .catch(() => ({ hits: [], available: false })) : Promise.resolve({ hits: [], available: false });
  const [keyword, semanticResult, corpus, productRows, generalRows, hinted] = await Promise.all([
    lexical(), semanticWork, loadRegulationValidity(options, db), scopedProductIds(), generalWork,
    Promise.all((settings.hints?.keywords ?? []).slice(0, 2).map((phrase) =>
      lexical({ terms: [phrase], candidate_limit: Math.min(input.topK, 12) }).catch(() => []))),
  ]).finally(() => semanticWork);
  if (options.mode === "current" && !query.termDefinition && !semanticResult.available) warnings.push("semantic_search_unavailable");
  const semanticHits = semanticResult.hits;
  const vectorScores = new Map(semanticHits.map(({ id, score }) => [id, score]));
  const keywordHits = [...hinted.flat(), ...keyword];
  const keywordScores = new Map(keywordHits.map(({ chunk_id, keyword_score }) => [chunk_id, keyword_score]));
  const fused = fuseRanks([semanticHits.map(({ id }) => id), keyword.map(({ chunk_id }) => chunk_id),
    ...hinted.map((hits) => hits.map(({ chunk_id }) => chunk_id))], input.rrfK);
  const exactIds = new Set(keyword.filter((hit) => hit.exact_law).map((hit) => hit.chunk_id));
  const general = new Set(generalRows.map((row) => row.id));
  const primary = await hydrate(db, [...fused.keys(), ...productRows.map((row) => row.id), ...general]);
  const linked = new Set<string>();
  const articles = new Set<string>();
  for (const chunk of primary) {
    if (corpus.applicability(chunk.document_id, chunk)?.excluded !== false) continue;
    if (query.law && !exactIds.has(chunk.id)) continue;
    if (lookupHs) continue;
    if (!query.law && !query.article && !lookupHs && !supportsQuery(query, chunk.cleaned_text ?? chunk.original_text)) continue;
    for (const id of corpus.relatedIds(chunk.document_id)) linked.add(id);
    if (chunk.article) articles.add(chunk.article.toUpperCase());
  }
  const expanded = linked.size && (!query.law || query.intent === "regulatory_changes") ? await lexical({ related_docs: [...linked].slice(0, 40), linked_articles: [...articles].slice(0, 40),
    law_type: null, law_number: null, law_year: null,
    article_no: query.intent === "regulatory_changes" ? query.article ?? "I" : null, candidate_limit: Math.min(input.topK, 20) }) : [];
  for (const [i, row] of expanded.entries()) if (!fused.has(row.chunk_id)) fused.set(row.chunk_id, 0.65 / (input.rrfK + i + 1));
  const extra = await hydrate(db, expanded.map((row) => row.chunk_id).filter((id) => !primary.some((chunk) => chunk.id === id)));
  const chunks = [...primary, ...extra];
  const docIds = [...new Set(chunks.map((chunk) => chunk.document_id))];
  const versionIds = [...new Set(chunks.map((chunk) => chunk.document_version_id))];
  const [docs, versions] = docIds.length ? await Promise.all([
    db.from("regulation_documents").select("id,title,subject,category,regulation_type,regulation_number,regulation_year,issuing_authority,official_url").in("id", docIds).then((r) => read(r)),
    db.from("regulation_document_versions").select("id,downloaded_at,source_reference_id,processing_status,omitted_annex:extraction_quality->recovery->omittedAnnex").in("id", versionIds).then((r) => read(r)),
  ]) : [[], []];
  const referenceIds = [...new Set((versions ?? []).map((row) => row.source_reference_id))];
  const [refs, receipts] = referenceIds.length ? await Promise.all([
    db.from("regulation_source_references").select("id,source_id,official_url").in("id", referenceIds).then((r) => read(r)),
    db.from("regulation_download_receipts").select("version_id,stored_receipt").in("version_id", versionIds)
      .eq("state", "stored").order("source_reference_id").order("source_url").then((r) => read(r)),
  ]) : [[], []];
  const storedVersions = new Set((receipts ?? []).map((receipt) => receipt.version_id));
  const exactUrls = new Map<string, string[]>();
  for (const receipt of receipts ?? []) {
    const value = receipt.stored_receipt;
    if (receipt.version_id && value && typeof value === "object" && !Array.isArray(value) && typeof value.finalUrl === "string") {
      exactUrls.set(receipt.version_id, [...(exactUrls.get(receipt.version_id) ?? []), ...officialUrl(value.finalUrl)]);
    }
  }
  const documents = new Map((docs ?? []).map((row) => [row.id, row]));
  const sources = new Map((refs ?? []).map((row) => [row.id, row]));
  const versionsById = new Map((versions ?? []).map((row) => [row.id, row]));
  const changesBy = { amends: "amended_by", revokes: "revoked_by", replaces: "replaced_by" } as const;

  const candidates = chunks.flatMap((chunk) => {
    const doc = documents.get(chunk.document_id);
    const version = versionsById.get(chunk.document_version_id);
    const validity = corpus.applicability(chunk.document_id, chunk);
    if (!doc || !version || !validity || validity.excluded ||
        (input.filters.category && doc.category !== input.filters.category) || (input.filters.year && doc.regulation_year !== input.filters.year)) return [];
    if (settings.contextFocus && !(settings.contextFocus === "issuer" && documentsOverview && general.has(chunk.id)) &&
      !(settings.contextFocus === "cost" ? /\b(?:biaya|pungutan|fee)\b/i : /\b(?:diterbitkan oleh|dikeluarkan oleh|permohonan.{0,100}kepada)\b/i)
      .test(chunk.cleaned_text ?? chunk.original_text)) return [];
    const ref = sources.get(version.source_reference_id);
    if (!ref || !storedVersions.has(version.id) || version.processing_status === "failed" ||
        (ref.source_id === "ditjen_pp" && version.processing_status !== "succeeded")) return [];
    if (settings.namespace === productionNamespace &&
        excludesProductionAnnex(chunk, version.omitted_annex, ref.source_id === "ditjen_pp")) return [];
    const urls = [...new Set([...officialUrl(ref.official_url), ...(exactUrls.get(version.id) ?? []), ...officialUrl(doc.official_url)])];
    if (!urls.length) return [];
    const identifier = [doc.regulation_type, doc.regulation_number, doc.regulation_year && `Tahun ${doc.regulation_year}`].filter(Boolean).join(" ");
    const exactLaw = !!query.law && instrumentKey(identifier) === query.law;
    const evidencedAmendment = query.intent === "regulatory_changes" && validity.related.some((edge) =>
      edge.from === doc.id && edge.kind === "amends" && instrumentKey(edge.identifier) === query.law &&
      edge.provisions.length > 0 && (!query.article || edge.provisions.some(change => change.article === query.article)) &&
      (chunk.article === "I" || edge.provisions.some((change) => change.article === chunk.article &&
        (!query.article || query.article === chunk.article))));
    // A relationship alone cannot satisfy an explicit citation. Amendment searches
    // may still retrieve the operative change with its verified provision edge.
    if (query.law && !exactLaw && !evidencedAmendment) return [];
    if (query.article && chunk.article?.toUpperCase() !== query.article && !evidencedAmendment) return [];
    const row = readProductEvidence(chunk.locator);
    if (query.paragraph && !matchesParagraph(chunk.paragraph, query.paragraph) &&
      (chunk.paragraph || !row || !query.article || !hasProvisionHeading(chunk.original_text, query.article, query.paragraph))) return [];
    const exactArticle = !!query.article && chunk.article?.toUpperCase() === query.article;
    const exactHs = !!requestedHs && chunk.hs_codes.includes(requestedHs) && !!chunk.hs_verified_on;
    const productEvidence = lookupHs && row?.productCodes.includes(lookupHs) &&
      (!requirements.length || requirements.includes(row.requirement) ||
        (requirements.includes("documents") && (row.requirement === "certification" ||
          (row.requirement === "inspection" && !!quarantineDocumentCodes(chunk.original_text))))) ? row : undefined;
    const generalEvidence = general.has(chunk.id);
    const comparisonGuide = query.invoiceComparison && doc.category !== "legislation" &&
      explainsPaperwork(chunk.original_text) && !validity.warnings.includes("guidance_cites_changed_law");
    const entityMatch = explain && query.requested.some(name => describesEntity(name, {
      text: chunk.original_text, identifier, article: chunk.article, binding: doc.category === "legislation",
    }));
    // Keep the exception clause and any checklist naming both papers as context.
    // Only a definition can supply a function in the comparison.
    const background = generalEvidence && (query.procedures.includes("PEB") && chunk.article === "5" ||
      query.invoiceComparison && chunk.article === "12" && /invoice[\s\S]*packing list/i.test(chunk.original_text));
    if (explain && !entityMatch && !background) return [];
    if (!explain && query.invoiceComparison && !comparisonGuide && (!generalEvidence || chunk.article !== "12")) return [];
    if (incompleteHs && !generalEvidence) return [];
    if (lookupHs && !productEvidence && !generalEvidence && (!exactHs || row)) return [];
    if (!explain && !query.law && !query.article && !lookupHs && !comparisonGuide && !(generalEvidence && (overview || documentsOverview || licensingOverview ||
        (query.supportingDocuments && chunk.article === "12" && /dokumen pelengkap pabean/i.test(chunk.original_text)))) &&
      !supportsQuery(query, chunk.cleaned_text ?? chunk.original_text)) return [];
    const title = doc.title.normalize("NFKC").toLowerCase();
    const titleMatch = query.terms.length > 0 && query.terms.length <= 5 && query.terms.every((term) => title.includes(term));
    const restrictionsTitle = query.intent === "export_restrictions" && /\b(?:larangan|dilarang|pembatasan)\b/.test(title);
    const binding = doc.category === "legislation";
    const clause = (chunk.cleaned_text ?? chunk.original_text).replace(/\s+/g, " ");
    const leadingClause = generalEvidence && chunk.article === "2" && (
      (overview || documentsOverview) && /wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor/i.test(clause) ||
      licensingOverview && /ekspor atas barang tertentu, eksportir wajib memiliki perizinan berusaha di bidang ekspor/i.test(clause));
    const score = (fused.get(chunk.id) ?? 0) + (Number(exactLaw) * 1.5 + Number(exactArticle) + Number(exactHs) * 1.5 +
      Number(titleMatch || restrictionsTitle) * 0.5 + Number(evidencedAmendment) * 3.8 +
      Number(generalEvidence && (generalProcedure || customsDocuments || licensingOverview)) * 2 +
      Number(generalEvidence && chunk.article === (customsDocuments ? "12" : "2")) * 2 +
      Number(Boolean(leadingClause)) * 2.5 +
      Number(validity.usableForCurrentLaw) * 0.5 + Number(binding && !!doc.issuing_authority) * 0.2 -
      Number(version.processing_status === "needs_review") * 0.12) / input.rrfK;
    return [{ id: chunk.id, text: chunk.original_text, title: doc.title, identifier: identifier || null, documentId: doc.id,
      category: doc.category, issuingAuthority: doc.issuing_authority, binding, article: chunk.article, paragraph: chunk.paragraph, annex: chunk.annex, section: chunk.section_heading,
      pageStart: chunk.page_start, pageEnd: chunk.page_end, sourceUrls: urls, effectiveDate: validity.dates.effectiveOn,
      legalStatus: validity.status, lastVerifiedOn: validity.lastVerifiedOn, lastCheckedAt: validity.lastCheckedAt,
      historical: options.mode === "historical", usableForCurrentLaw: validity.usableForCurrentLaw,
      hsCodes: chunk.hs_codes, hsEdition: chunk.hs_edition,
      ...(productEvidence && { productEvidence }),
      ...((lookupHs || generalEvidence) && { applicability: productEvidence ? (productEvidence.qualified || productEvidence.code.length > 6
        ? "national_tariff_line" : "exact_hs") : generalEvidence ? "general_export" : "exact_hs" }),
      warnings: version.omitted_annex ? [...validity.warnings, "pdf_annex_unavailable"] : validity.warnings,
      amendments: validity.related.slice(0, 50).flatMap((edge) => {
        if (edge.kind !== "amends" && edge.kind !== "revokes" && edge.kind !== "replaces") return [];
        const incoming = edge.to === doc.id;
        return [{ kind: incoming ? changesBy[edge.kind] : edge.kind,
          identifier: incoming ? corpus.identifierFor(edge.from) ?? edge.identifier : edge.identifier, scope: edge.scope,
          sourceUrl: officialUrl(edge.evidenceUrl)[0] ?? null, unresolved: !edge.from || !edge.to }];
      }).slice(0, 25),
      ranking: { score, exactLaw, exactArticle, exactHs, titleMatch, semantic: vectorScores.get(chunk.id), keyword: keywordScores.get(chunk.id) },
      key: chunk.normalized_sha256 ?? chunk.content_sha256 }];
  });
  const seen = new Set<string>();
  const ranked = candidates.sort((a, b) =>
    (query.intent === "regulation_lookup" ? Number(b.ranking.exactLaw) - Number(a.ranking.exactLaw) ||
      Number(b.usableForCurrentLaw) - Number(a.usableForCurrentLaw) : 0) ||
    Number(!!b.productEvidence) - Number(!!a.productEvidence) ||
    b.ranking.score - a.ranking.score || a.id.localeCompare(b.id)).filter((item) => {
    const key = `${item.documentId}:${item.article ?? item.section ?? ""}:${item.key}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Reserve one slot per requested concept before filling with other hits.
  if (explain) {
    const first = query.requested.flatMap(name => ranked.find(item => describesEntity(name, item)) ?? []);
    ranked.splice(0, ranked.length, ...new Set([...first, ...ranked]));
  }
  const firstGeneral = product && ranked.find((item) => item.applicability === "general_export");
  const slice = ranked.slice(0, input.limit);
  if (firstGeneral && input.limit > 1 && !slice.includes(firstGeneral)) slice[input.limit - 1] = firstGeneral;
  const selected = slice.map(({ key, ...item }) => { void key; return item; });
  const anchors = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const selectedChunks = selected.flatMap((item) => anchors.get(item.id) ?? []);
  const neighbors = selectedChunks.length && !lookupHs ? read(await db.from("regulation_chunks")
    .select("id,original_text,sequence_no,extraction_id,chunker_version,document_id,article,annex,section_heading,page_start,page_end,paragraph")
    .in("extraction_id", [...new Set(selectedChunks.map((chunk) => chunk.extraction_id))])
    .in("sequence_no", [...new Set(selectedChunks.flatMap((chunk) => [chunk.sequence_no - 1, chunk.sequence_no + 1]).filter((n) => n >= 0))])
    .order("sequence_no").limit(200)) ?? [] : [];
  const evidence = selected.map((item) => {
    const anchor = anchors.get(item.id)!;
    const context = neighbors.filter((nearby) => (!query.paragraph || matchesParagraph(nearby.paragraph, query.paragraph)) &&
      nearby.extraction_id === anchor.extraction_id &&
      nearby.chunker_version === anchor.chunker_version && Math.abs(nearby.sequence_no - anchor.sequence_no) === 1 &&
      (anchor.article ? nearby.article === anchor.article : !!anchor.section_heading && nearby.section_heading === anchor.section_heading) &&
      nearby.annex === anchor.annex && !corpus.applicability(nearby.document_id, nearby)?.excluded)
      .slice(0, 2).map((nearby) => ({ text: nearby.original_text, pageStart: nearby.page_start, pageEnd: nearby.page_end }));
    return { ...item, context };
  });
  const scoped = evidence.some((item) => !!item.productEvidence || item.applicability === "exact_hs");
  if (lookupHs && !scoped) warnings.push("product_specific_evidence_unavailable");
  if (evidence.some((item) => item.productEvidence?.qualified || item.applicability === "national_tariff_line")) {
    warnings.push("verify_national_tariff_line_and_conditions");
  }
  return {
    ...(lookupHs && { productCoverage: scoped ? "verified_evidence" : evidence.length ? "general_only" : "insufficient_evidence",
      product: product ?? null, jurisdiction: "ID" }),
    ...summary,
    retrieval: semanticResult.available ? "hybrid" : "keyword",
    status: evidence.length ? "evidence" : "insufficient_evidence", warnings, evidence,
  };
}
