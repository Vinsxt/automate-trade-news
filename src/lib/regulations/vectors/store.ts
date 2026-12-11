import { isDeepStrictEqual } from "node:util";
import type { PineconeRecord, RecordMetadata } from "@pinecone-database/pinecone";
import { digest, type CountTokens } from "../documents/chunk";
import { excludesProductionAnnex } from "../documents/registry-recovery";
import type { RegulationDatabase } from "../database.types";
import { createRegulationClient } from "../repository";
import { jakartaDate } from "../validity/dates";
import { loadRegulationValidity } from "../validity/retrieval";
import { developmentNamespace, productionNamespace, embeddingConfig, embeddingInput, indexingVersion, retryVector, validVector, vectorPrefix, VectorFailure, type VectorConfig, type VectorProvider } from "./pinecone";

type Tables = RegulationDatabase["public"]["Tables"];
type Chunk = Tables["regulation_chunks"]["Row"];
type Doc = Tables["regulation_documents"]["Row"];
type Publication = Tables["regulation_vector_publications"]["Row"];
type Db = ReturnType<typeof createRegulationClient>;
type Report = (event: Record<string, unknown>) => void;
type Limits = { limit: number; batch: number; tokens: number; documentIds?: string[]; audit?: boolean; repair?: boolean };

export function read<T>(result: { data: T; error: unknown }, code = "vector_database_failed"): T {
  if (result.error) throw new VectorFailure(code);
  return result.data;
}

export async function pages<T>(page: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const all: T[] = [];
  for (let offset = 0; ; offset += 200) {
    const batch = read(await page(offset)) ?? [];
    all.push(...batch);
    if (batch.length < 200) return all;
  }
}

function batches<T>(items: T[], size: number) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, offset) => items.slice(offset * size, (offset + 1) * size));
}

export const vectorId = (chunkId: string, model: string) => vectorPrefix + digest(`${chunkId}\n${model}\n${indexingVersion}\n${embeddingConfig}`);
export const revisionKey = (chunk: Chunk) => `${chunk.document_version_id}:${chunk.extraction_id}:${chunk.chunker_version}:${indexingVersion}`;

export function vectorMetadata(chunk: Chunk, doc: Doc, model: string, validity: { status: string; dates: { effectiveOn: string | null } } | null) {
  const effective = validity?.dates.effectiveOn;
  const values = {
    chunk_id: chunk.id, document_id: chunk.document_id, document_version_id: chunk.document_version_id,
    document_type: doc.category, issuing_authority: doc.issuing_authority, jurisdiction: doc.jurisdiction,
    regulation_type: doc.regulation_type, regulation_number: doc.regulation_number, regulation_year: doc.regulation_year,
    article_number: chunk.article, annex_identifier: chunk.annex, page_start: chunk.page_start, page_end: chunk.page_end,
    effective_date: effective ? Number(effective.replaceAll("-", "")) : undefined,
    legal_status: validity?.status === "UNKNOWN" ? undefined : validity?.status,
    hs_codes: chunk.hs_codes.length ? chunk.hs_codes : undefined,
    embedding_model: model, indexing_version: indexingVersion, revision_key: revisionKey(chunk),
  };
  const metadata = Object.fromEntries(Object.entries(values).filter(([, value]) => value != null)) as RecordMetadata;
  const hash = digest(JSON.stringify(metadata));
  if (Buffer.byteLength(JSON.stringify(metadata)) > 10_000) throw new VectorFailure("vector_metadata_too_large");
  return { ...metadata, metadata_hash: hash };
}

export function destination(config: VectorConfig, provider: Pick<VectorProvider, "indexKey">) {
  return { index_key: provider.indexKey, namespace: config.namespace, embedding_model: config.model };
}

export function usageMeter(db: Db, config: VectorConfig, tokenLimit: number) {
  const month = new Date().toISOString().slice(0, 7) + "-01";
  const totals = { estimatedTokens: 0, actualTokens: 0, embeddingRequests: 0, upsertRequests: 0, upsertVectors: 0, searchRequests: 0, readUnits: 0 };
  async function adjust({ tokens = 0, vectors = 0, searches = 0, actual = 0, reads = 0 } = {}) {
    if (totals.estimatedTokens + tokens > tokenLimit) throw new VectorFailure("pinecone_run_token_limit");
    const reserved = read(await db.rpc("reserve_regulation_vector_usage", {
      billing_month: month, model_key: config.model, tokens, vectors, searches, billed_tokens: actual, billed_reads: reads,
      token_cap: config.monthlyTokens, vector_cap: config.monthlyVectors, search_cap: config.monthlySearches,
    }), "pinecone_usage_write_failed");
    if (!reserved) throw new VectorFailure("pinecone_monthly_budget_reached");
    totals.estimatedTokens += tokens; totals.actualTokens += actual; totals.embeddingRequests += Number(tokens > 0);
    totals.upsertRequests += Number(vectors > 0); totals.upsertVectors += vectors; totals.searchRequests += searches; totals.readUnits += reads;
  }
  return { adjust, totals };
}

export async function readPublications(db: Db, config: VectorConfig, provider: Pick<VectorProvider, "indexKey">) {
  return pages((offset) => db.from("regulation_vector_publications").select().match(destination(config, provider)).order("document_id").range(offset, offset + 199));
}

export async function hydrate(db: Db, ids: string[]) {
  const shared = batches([...new Set(ids)], 100);
  const all: Chunk[] = [];
  for (const group of shared) all.push(...read(await db.from("regulation_chunks").select().in("id", group)) ?? []);
  return all;
}

async function visibility(provider: VectorProvider, records: PineconeRecord[], meter: ReturnType<typeof usageMeter>) {
  const required = new Map(records.map((record) => [record.id, record.metadata?.metadata_hash]));
  if (Buffer.byteLength(JSON.stringify(records)) > 1_900_000) throw new VectorFailure("pinecone_upsert_payload_too_large");
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await retryVector(async () => {
      await meter.adjust({ searches: 1 });
      return provider.query({ vector: records[0].values!, topK: records.length, includeMetadata: true,
        filter: { vector_id: { $in: records.map((record) => record.id) } } });
    });
    await meter.adjust({ reads: response.usage?.readUnits ?? 0 });
    const visible = new Map(response.matches?.map((match) => [match.id, match.metadata?.metadata_hash]));
    if ([...required].every(([id, hash]) => visible.get(id) === hash)) return;
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
  throw new VectorFailure("pinecone_vectors_not_yet_visible");
}

export async function indexRegulations(db: Db, provider: VectorProvider, config: VectorConfig, count: CountTokens, limits: Limits, report: Report) {
  const scope = destination(config, provider);
  const meter = usageMeter(db, config, limits.tokens);
  const documents = limits.documentIds?.length ? new Set(limits.documentIds) : undefined;
  const asOf = jakartaDate(new Date());
  const [eligible, checkpointRows, publications, docs, validity] = await Promise.all([
    pages((offset) => {
      const query = db.from("regulation_embedding_queue").select();
      if (documents) query.in("document_id", [...documents]);
      return query.order("id").range(offset, offset + 199);
    }),
    pages((offset) => db.from("regulation_chunk_embeddings").select().match(scope).order("vector_id").range(offset, offset + 199)),
    readPublications(db, config, provider),
    pages((offset) => db.from("regulation_documents").select().order("id").range(offset, offset + 199)),
    loadRegulationValidity({ mode: "current", asOf, freshnessDays: 30 }, db),
  ]);
  const byDoc = new Map(docs.map((doc) => [doc.id, doc]));
  const checkpoints = new Map(checkpointRows.filter((row) => row.indexing_version === indexingVersion).map((row) => [row.chunk_id, row]));
  const eligibleIds = new Set(eligible.map((chunk) => chunk.id));
  const publishedIds = new Set(publications.filter((row) => row.indexing_version === indexingVersion).flatMap((row) => row.chunk_ids));
  const auditChunks = limits.audit ? await hydrate(db, [...publishedIds].filter((id) => !eligibleIds.has(id))) : [];
  const chunks = [...eligible, ...auditChunks].filter((chunk) => !documents || documents.has(chunk.document_id));
  let failed = 0;
  const plans = chunks.flatMap((chunk) => {
    try {
      const doc = byDoc.get(chunk.document_id);
      if (!doc) throw new VectorFailure("vector_document_missing");
      const input = embeddingInput(chunk.embedding_text ?? "", "passage", count);
      const id = vectorId(chunk.id, config.model);
      const metadata = { ...vectorMetadata(chunk, doc, config.model, validity.applicability(chunk.document_id, chunk)), vector_id: id };
      return [{ chunk, input, id, metadata }];
    } catch (error) {
      failed++;
      report({ event: "vector_chunk_rejected", chunkId: chunk.id, code: error instanceof VectorFailure ? error.code : "vector_chunk_invalid" });
      return [];
    }
  });
  const problems = new Set<string>();
  let inventoryFindings = 0;
  if (limits.audit) {
    const lookup = new Map(plans.map((plan) => [plan.id, plan]));
    for (const group of batches(plans.slice(0, limits.limit), limits.batch)) {
      const response = await retryVector(() => provider.fetch(group.map((plan) => plan.id)));
      await meter.adjust({ reads: response.usage?.readUnits ?? 0 });
      for (const plan of group) {
        const found = response.records[plan.id];
        const code = !found ? "missing_vector" : !validVector(found.values) || found.metadata?.embedding_model !== config.model
          ? "incompatible_vector" : found.metadata?.metadata_hash !== plan.metadata.metadata_hash ? "outdated_vector_metadata" : null;
        if (code) { problems.add(plan.id); report({ event: code, chunkId: plan.chunk.id }); }
      }
    }
    const known = new Map(checkpointRows.map((row) => [row.vector_id, row]));
    let token: string | undefined;
    for (let scanned = 0; scanned < limits.limit; scanned += 100) {
      const page = await retryVector(() => provider.list(token));
      await meter.adjust({ reads: page.usage?.readUnits ?? 0 });
      for (const item of page.vectors ?? []) {
        if (!item.id) continue;
        const row = known.get(item.id);
        if (!row && !lookup.has(item.id)) {
          inventoryFindings++;
          report({ event: "untracked_vector", vectorId: item.id });
        } else if (row && !publishedIds.has(row.chunk_id) &&
          (row.indexing_version !== indexingVersion || !eligibleIds.has(row.chunk_id))) {
          inventoryFindings++;
          report({ event: "inactive_vector", vectorId: item.id });
        }
      }
      token = page.pagination?.next;
      if (!token) break;
    }
    for (const row of checkpointRows.filter((row) => row.status === "failed").slice(0, limits.limit)) {
      report({ event: "failed_checkpoint", chunkId: row.chunk_id, code: row.last_error });
    }
  }

  let processed = 0;
  const work = plans.filter((plan) => {
    if (limits.audit && !limits.repair) return false;
    const prior = checkpoints.get(plan.chunk.id);
    return problems.has(plan.id) || prior?.status !== "indexed" || prior.input_hash !== plan.input.hash ||
      prior.metadata_hash !== plan.metadata.metadata_hash || prior.vector_id !== plan.id;
  });
  function checkpoint(group: typeof plans, state: string, code: string | null = null) {
    const time = new Date().toISOString();
    return db.rpc("save_regulation_vector_checkpoints", { entries: group.map((plan) => ({
      ...scope, chunk_id: plan.chunk.id, vector_id: plan.id, indexing_version: indexingVersion,
      input_hash: plan.input.hash, metadata_hash: String(plan.metadata.metadata_hash), revision_key: revisionKey(plan.chunk),
      status: state, indexed_at: state === "indexed" ? time : null, updated_at: time, last_error: code,
    })) });
  }

  for (const group of batches(work.slice(0, limits.limit), limits.batch)) {
    try {
      const staged = read(await checkpoint(group, "embedding"));
      if (staged?.length !== group.length) throw new VectorFailure("vector_checkpoint_identity_conflict");
      const inputs = new Map(group.map((plan) => [plan.input.hash, plan.input]));
      const existing = read(await db.from("regulation_vector_cache").select().in("input_hash", [...inputs.keys()])) ?? [];
      const cache = new Map(existing.filter((row) => row.embedding_model === config.model && row.embedding_config === embeddingConfig &&
        validVector(row.vector_values)).map((row) => [row.input_hash, row.vector_values]));
      const missing = [...inputs.values()].filter((input) => !cache.has(input.hash));
      if (missing.length) {
        const result = await retryVector(async () => {
          await meter.adjust({ tokens: missing.reduce((sum, input) => sum + input.tokens, 0) });
          return provider.embed(missing.map((input) => input.text), "passage");
        });
        await meter.adjust({ actual: result.tokens ?? 0 });
        const created = missing.map((input, i) => ({ input_hash: input.hash, embedding_model: config.model,
          embedding_config: embeddingConfig, vector_values: result.vectors[i] }));
        read(await db.from("regulation_vector_cache").upsert(created, { onConflict: "input_hash", ignoreDuplicates: true }));
        for (const row of created) cache.set(row.input_hash, row.vector_values);
      }
      const records = group.map((plan) => ({ id: plan.id, metadata: plan.metadata, values: cache.get(plan.input.hash)! }));
      if (Buffer.byteLength(JSON.stringify(records)) > 1_900_000) throw new VectorFailure("pinecone_upsert_payload_too_large");
      read(await checkpoint(group, "indexing"));
      await retryVector(async () => { await meter.adjust({ vectors: records.length }); await provider.upsert(records); });
      await visibility(provider, records, meter);
      const confirmed = read(await checkpoint(group, "indexed"));
      if (confirmed?.length !== group.length) throw new VectorFailure("vector_checkpoint_identity_conflict");
      for (const row of confirmed) checkpoints.set(row.chunk_id, row);
      processed += group.length;
    } catch (error) {
      const code = error instanceof VectorFailure ? error.code : "vector_batch_failed";
      read(await checkpoint(group, "failed", code));
      failed += group.length;
      report({ event: "vector_batch_failed", code, count: group.length });
      if (code.includes("limit") || code.includes("budget") || code.includes("auth")) break;
    }
  }
  let promoted = 0;
  if (!limits.audit || limits.repair) {
    const grouped = new Map<string, string[]>();
    for (const chunk of eligible) {
      const ids = grouped.get(chunk.document_id) ?? [];
      ids.push(chunk.id);
      grouped.set(chunk.document_id, ids);
    }
    const existing = new Map<string, Publication>(publications.map((row) => [row.document_id, row]));
    for (const [doc, ids] of grouped) {
      ids.sort();
      const old = existing.get(doc);
      if (old?.indexing_version === indexingVersion && JSON.stringify(old.chunk_ids) === JSON.stringify(ids)) continue;
      if (ids.some((id) => checkpoints.get(id)?.status !== "indexed" || work.some((plan) =>
        plan.chunk.id === id && checkpoints.get(id)?.metadata_hash !== plan.metadata.metadata_hash))) continue;
      if (read(await db.rpc("publish_regulation_vectors", {
        doc, destination: scope.index_key, space: config.namespace, model_key: config.model, config_key: indexingVersion, expected: ids,
      }))) promoted++;
    }
  }
  const stats = await retryVector(() => provider.stats());
  return { processed, failed, promoted, pending: work.length - processed, auditFindings: problems.size + inventoryFindings, usage: meter.totals, dimension: stats.dimension,
    indexVectors: stats.totalRecordCount, namespaceVectors: stats.namespaces?.[config.namespace]?.recordCount,
    indexFullness: stats.indexFullness };
}

export async function publishProductionVectors(
  db: Db, development: VectorProvider, production: VectorProvider, config: VectorConfig,
  count: CountTokens, documentIds: string[], batch: number, checkOnly = false,
) {
  if (config.namespace !== productionNamespace || development.indexKey !== production.indexKey || !documentIds.length) {
    throw new VectorFailure("invalid_production_vector_destination");
  }
  const scope = destination(config, production);
  const developmentScope = { ...scope, namespace: developmentNamespace };
  const meter = usageMeter(db, config, 0);
  let copied = 0;
  let eligibleChunks = 0;
  for (const doc of documentIds) {
    const source = read(await db.from("regulation_vector_publications").select().match(developmentScope).eq("document_id", doc).maybeSingle());
    const chunks = await pages((offset) => db.from("regulation_embedding_queue").select().eq("document_id", doc).order("id").range(offset, offset + 199));
    const ids = chunks.map((chunk) => chunk.id);
    const revisions = [...new Set(chunks.map(revisionKey))].sort();
    if (!source || source.indexing_version !== indexingVersion || !ids.length ||
        !isDeepStrictEqual([...source.chunk_ids].sort(), ids) ||
        !isDeepStrictEqual([...source.revisions].sort(), revisions)) {
      throw new VectorFailure("production_requires_current_development_publication");
    }

    const versions = read(await db.from("regulation_document_versions")
      .select("id,source_reference_id,processing_status,extraction_status,active_extraction_id,mime_type,omitted_annex:extraction_quality->recovery->omittedAnnex")
      .in("id", [...new Set(chunks.map((chunk) => chunk.document_version_id))]));
    const references = read(await db.from("regulation_source_references")
      .select("id,source_id,production_reviewed_extraction_id").in("id", [...new Set(versions?.map((version) => version.source_reference_id))]));
    const referenceById = new Map(references?.map((reference) => [reference.id, reference]));
    const versionsById = new Map(versions?.map((version) => [version.id, version]));
    const hasDitjen = references?.some((reference) => reference.source_id === "ditjen_pp") === true;
    const legislation = hasDitjen && read(await db.from("regulation_documents")
      .select("category").eq("id", doc).maybeSingle())?.category === "legislation";
    if (chunks.some((chunk) => {
      const version = versionsById.get(chunk.document_version_id);
      const ref = version && referenceById.get(version.source_reference_id);
      if (!version || !ref || version.processing_status !== "succeeded") return true;
      const reviewed = ref.source_id === "ditjen_pp" && legislation && version.mime_type === "application/pdf" &&
        version.extraction_status === "succeeded" && version.active_extraction_id === chunk.extraction_id &&
        ref.production_reviewed_extraction_id === chunk.extraction_id;
      return (ref.source_id === "ditjen_pp" && !reviewed) ||
        excludesProductionAnnex(chunk, version.omitted_annex, reviewed);
    })) {
      throw new VectorFailure("production_requires_validated_public_source");
    }
    eligibleChunks += ids.length;
    if (checkOnly) continue;

    for (const group of batches(chunks, batch)) {
      const chunkIds = group.map((chunk) => chunk.id);
      const records = group.map((chunk) => vectorId(chunk.id, config.model));
      const [sourceRows, targetRows, vectors, existing] = await Promise.all([
        db.from("regulation_chunk_embeddings").select().match(developmentScope).eq("indexing_version", indexingVersion).in("chunk_id", chunkIds),
        db.from("regulation_chunk_embeddings").select().match(scope).eq("indexing_version", indexingVersion).in("chunk_id", chunkIds),
        retryVector(() => development.fetch(records)),
        retryVector(() => production.fetch(records)),
      ]);
      await meter.adjust({ reads: (vectors.usage?.readUnits ?? 0) + (existing.usage?.readUnits ?? 0) });
      const sourceByChunk = new Map(read(sourceRows)?.map((row) => [row.chunk_id, row]));
      const targetByChunk = new Map(read(targetRows)?.map((row) => [row.chunk_id, row]));
      const entries = group.map((chunk, i) => {
        const id = records[i];
        const checkpoint = sourceByChunk.get(chunk.id);
        const record = vectors.records[id];
        const revision = revisionKey(chunk);
        const input = embeddingInput(chunk.embedding_text ?? "", "passage", count);
        const meta = record?.metadata;
        if (!checkpoint || checkpoint.status !== "indexed" || checkpoint.input_hash !== input.hash ||
            checkpoint.vector_id !== id || checkpoint.revision_key !== revision || !checkpoint.metadata_hash ||
            !record || record.id !== id || !validVector(record.values) || meta?.metadata_hash !== checkpoint.metadata_hash ||
            meta.embedding_model !== config.model || meta.indexing_version !== indexingVersion ||
            meta.chunk_id !== chunk.id || meta.revision_key !== revision || meta.vector_id !== id) {
          throw new VectorFailure("production_requires_compatible_development_vector");
        }
        return { record, checkpoint, alreadyIndexed: targetByChunk.get(chunk.id) };
      });
      const missing = entries.filter(({ record }) => !isDeepStrictEqual(existing.records[record.id], record)).map(({ record }) => record);
      if (missing.length) {
        if (Buffer.byteLength(JSON.stringify(missing)) > 1_900_000) throw new VectorFailure("pinecone_upsert_payload_too_large");
        await retryVector(async () => { await meter.adjust({ vectors: missing.length }); await production.upsert(missing); });
        copied += missing.length;
      }
      const time = new Date().toISOString();
      const updates = entries.filter(({ checkpoint, alreadyIndexed }) => !alreadyIndexed || alreadyIndexed.status !== "indexed" ||
        alreadyIndexed.vector_id !== checkpoint.vector_id || alreadyIndexed.input_hash !== checkpoint.input_hash ||
        alreadyIndexed.metadata_hash !== checkpoint.metadata_hash || alreadyIndexed.revision_key !== checkpoint.revision_key)
        .map(({ checkpoint }) => ({ ...checkpoint, ...scope, status: "indexed", updated_at: time, indexed_at: time, last_error: null }));
      const needsVisibility = new Set([...missing.map(({ id }) => id), ...updates.map(({ vector_id }) => vector_id)]);
      if (needsVisibility.size) await visibility(production, entries.map(({ record }) => record).filter(({ id }) => needsVisibility.has(id)), meter);
      if (updates.length && read(await db.rpc("save_regulation_vector_checkpoints", { entries: updates }))?.length !== updates.length) {
        throw new VectorFailure("vector_checkpoint_identity_conflict");
      }
    }
    if (!read(await db.rpc("publish_regulation_vectors", {
      doc, destination: scope.index_key, space: scope.namespace, model_key: scope.embedding_model, config_key: indexingVersion, expected: ids,
    }))) throw new VectorFailure("production_publication_changed");
  }
  return checkOnly ? { eligibleDocuments: documentIds.length, eligibleChunks } : { copied, verified: documentIds.length };
}
