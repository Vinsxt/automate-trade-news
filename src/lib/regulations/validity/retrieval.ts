import { z } from "zod";
import { legislation } from "../crawler/adapters/common";
import { createRegulationClient } from "../repository";
import { jakartaDate } from "./dates";
import { seedEvidence } from "./seed-evidence";
import { resolveRegulationCorpus, type ExtractedEvidence, type StatusEvidence } from "./resolve";

const provisionSchema = z.object({
  operation: z.enum(["amend", "remove", "insert", "replace", "expire", "transition"]),
  article: z.string().optional(), paragraph: z.string().optional(), annex: z.string().optional(), qualifier: z.string().optional(),
  effectiveOn: z.iso.date().optional(), expiresOn: z.iso.date().optional(),
});
const relationshipSchema = z.object({
  type: z.enum(["amends", "amended_by", "revokes", "revoked_by", "replaces", "replaced_by", "implements", "references"]),
  href: z.string().optional(), identifier: z.string(), locator: z.string(),
  scope: z.enum(["document", "partial", "unknown"]).optional(),
  evidence: z.string().optional(), provisions: z.array(provisionSchema).optional(),
});
const qualitySchema = z.object({
  legalEvidence: z.object({
    starts: z.array(z.object({ effectiveOn: z.iso.date(), page: z.number().optional(), wording: z.string() })),
    otherDates: z.array(z.object({ field: z.enum(["enactedOn", "promulgatedOn", "expiresOn"]),
      value: z.iso.date(), page: z.number().optional(), wording: z.string() })).optional(),
    relationships: z.array(relationshipSchema), review: z.array(provisionSchema),
  }),
});
const rawSchema = z.object({ related: z.array(relationshipSchema).optional() });
const receiptUrl = z.object({ finalUrl: z.url({ protocol: /^https$/ }) });

async function collect<T>(page: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await page(offset);
    if (result.error || !result.data) throw new Error("regulation_validity_lookup_failed");
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}

export const validityOptions = z.object({
  mode: z.enum(["current", "historical"]).default("current"),
  asOf: z.iso.date().default(() => jakartaDate(new Date())),
  freshnessDays: z.coerce.number().int().min(1).max(365).default(30),
  limit: z.coerce.number().int().min(1).max(40).default(15),
});

export async function loadRegulationValidity(
  options: Pick<z.output<typeof validityOptions>, "mode" | "asOf" | "freshnessDays">,
  db = createRegulationClient(),
) {
  const historical = options.mode === "historical";
  const [docs, references, snapshots, versions, receipts] = await Promise.all([
    collect((offset) => db.from("regulation_documents").select("id,title,category,regulation_type,regulation_number,regulation_year,first_discovered_at,last_checked_at").order("id").range(offset, offset + 499)),
    collect((offset) => db.from("regulation_source_references").select("id,document_id,official_url,official_pdf_url,raw_metadata,last_checked_at").order("id").range(offset, offset + 499)),
    collect((offset) => db.from("regulation_status_observations").select().order("source_reference_id").order("observed_at").range(offset, offset + 499)),
    collect((offset) => db.from("regulation_document_versions").select("id,document_id,source_reference_id,extraction_quality").not("extraction_quality", "is", null).order("id").range(offset, offset + 499)),
    collect((offset) => db.from("regulation_download_receipts").select("version_id,stored_receipt").eq("state", "stored").order("source_reference_id").order("source_url").range(offset, offset + 499)),
  ]);
  const refById = new Map(references.map((row) => [row.id, row]));
  const storedByVersion = new Map(receipts.flatMap((row) => row.version_id ? [[row.version_id, row.stored_receipt] as const] : []));
  const refreshed = new Set(snapshots.map((row) => row.source_reference_id));
  const observations: StatusEvidence[] = snapshots.flatMap((row) => {
    const reference = refById.get(row.source_reference_id);
    if (!reference) return [];
    return [{
      documentId: row.document_id, sourceUrl: reference.official_url, observedAt: row.observed_at, verifiedOn: row.verified_on,
      reportedStatus: row.reported_status, enactedOn: row.enacted_on, promulgatedOn: row.promulgated_on,
      effectiveOn: row.effective_on, expiresOn: row.expires_on, publishedOn: row.published_on, updatedOn: row.updated_on,
      relationships: z.array(relationshipSchema).parse(row.relationships),
    }];
  });
  for (const reference of references) {
    if (refreshed.has(reference.id)) continue;
    const fields = reference.raw_metadata;
    const labels = Object.fromEntries(Object.entries(fields ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
    const parsed = legislation(labels, [], []);
    observations.push({
      documentId: reference.document_id, sourceUrl: reference.official_url,
      observedAt: z.iso.datetime({ offset: true }).safeParse(labels.observed_at).data ?? reference.last_checked_at,
      verifiedOn: null, reportedStatus: null, enactedOn: parsed?.enactedOn ?? null, promulgatedOn: parsed?.promulgatedOn ?? null,
      effectiveOn: parsed?.effectiveOn ?? null, expiresOn: parsed?.expiresOn ?? null,
      publishedOn: parsed?.publishedOn ?? null, updatedOn: parsed?.updatedOn ?? null,
      relationships: rawSchema.safeParse(fields).data?.related ?? [],
    });
  }
  const extracted: ExtractedEvidence[] = versions.flatMap((version) => {
    if (!historical && !storedByVersion.has(version.id)) return [];
    const evidence = qualitySchema.safeParse(version.extraction_quality).data?.legalEvidence;
    const reference = refById.get(version.source_reference_id);
    if (!evidence || !reference) return [];
    const url = receiptUrl.safeParse(storedByVersion.get(version.id)).data?.finalUrl ?? reference.official_pdf_url ?? reference.official_url;
    return [{ documentId: version.document_id, url, relationships: evidence.relationships, review: evidence.review,
      starts: evidence.starts.map((entry) => ({ effectiveOn: entry.effectiveOn, url, locator: `PDF ${entry.page ?? "page unknown"} — ${entry.wording}` })),
      otherDates: evidence.otherDates?.map(({ field, value, page, wording }) =>
        ({ field, value, url, locator: `PDF ${page ?? "page unknown"} — ${wording}` })) }];
  });
  const documents = docs.map((row) => ({
      id: row.id, title: row.title, category: row.category, type: row.regulation_type, number: row.regulation_number, year: row.regulation_year,
      firstDiscoveredAt: row.first_discovered_at,
      lastCheckedAt: [row.last_checked_at, ...references.filter((ref) => ref.document_id === row.id).map((ref) => ref.last_checked_at)].sort().at(-1)!,
    }));
  const corpus = resolveRegulationCorpus({
    documents, observations, extracted: [...extracted, ...seedEvidence(documents, observations)], asOf: options.asOf, freshnessDays: options.freshnessDays, historical,
  });
  return { ...corpus, coverage: "official_sources_in_corpus_only" as const, asOf: options.asOf, historical };
}

export async function searchRegulationEvidence(
  query: string,
  input: z.input<typeof validityOptions> = {},
  db = createRegulationClient(),
) {
  const term = z.string().trim().min(1).max(256).parse(query);
  const options = validityOptions.parse(input);
  const corpus = await loadRegulationValidity(options, db);
  const chunks = () => corpus.historical ? db.from("regulation_chunks").select() : db.from("regulation_embedding_queue").select();
  const search = () => chunks().textSearch("search_vector", term, { config: "simple", type: "websearch" });
  const first = await search().order("id").limit(options.limit * 4);
  if (first.error) throw new Error("regulation_evidence_search_failed");
  const relatedIds = [...new Set(first.data.flatMap((row) => corpus.relatedIds(row.document_id)))].slice(0, 40);
  const related = relatedIds.length ? await search().in("document_id", relatedIds).order("id").limit(options.limit * 4) : null;
  if (related?.error) throw new Error("regulation_related_search_failed");
  const provisions = new Set<string>();
  for (const row of first.data) {
    if (!row.article) continue;
    const validity = corpus.applicability(row.document_id, row);
    for (const edge of validity?.related ?? []) {
      if (!edge.from || !edge.to || !edge.provisions.some((change) => change.article === row.article)) continue;
      provisions.add(`${edge.from === row.document_id ? edge.to : edge.from}:${row.article}`);
    }
  }
  const linked = [...provisions].slice(0, options.limit).map((pair) => pair.split(":"));
  const byProvision = linked.length ? await chunks()
    .in("document_id", [...new Set(linked.map(([id]) => id))])
    .in("article", [...new Set(linked.map(([, article]) => article))]).order("id").limit(options.limit * 4) : null;
  if (byProvision?.error) throw new Error("regulation_provision_search_failed");
  const linkedChunks = byProvision?.data?.filter((row) => provisions.has(`${row.document_id}:${row.article}`)) ?? [];
  const rows = [...new Map([...first.data, ...(related?.data ?? []), ...linkedChunks].map((row) => [row.id, row])).values()];
  const matched = rows.flatMap((chunk) => {
    const validity = corpus.applicability(chunk.document_id, chunk);
    return validity ? [{ chunk, validity }] : [];
  });
  return {
    asOf: options.asOf, coverage: corpus.coverage,
    currentLaw: matched.filter((entry) => entry.validity.usableForCurrentLaw).slice(0, options.limit),
    review: corpus.historical ? [] : matched.filter((entry) => !entry.validity.excluded && !entry.validity.usableForCurrentLaw).slice(0, options.limit),
    historical: corpus.historical ? matched.slice(0, options.limit) : [],
    related: relatedIds.map((id) => ({ id, validity: corpus.applicability(id) })),
  };
}
