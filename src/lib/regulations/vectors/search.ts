import { z } from "zod";
import type { CountTokens } from "../documents/chunk";
import { createRegulationClient } from "../repository";
import { loadRegulationValidity, validityOptions } from "../validity/retrieval";
import { embeddingInput, indexingVersion, retryVector, VectorFailure, type VectorConfig, type VectorProvider } from "./pinecone";
import { hydrate, readPublications, revisionKey, usageMeter, vectorId } from "./store";

type QueryUsage = Parameters<ReturnType<typeof usageMeter>["adjust"]>[0];

export async function queryPublishedVectors(query: string, config: VectorConfig, provider: Pick<VectorProvider, "indexKey" | "embed" | "query">, count: CountTokens,
  db = createRegulationClient(), topK = 30, reserve?: (usage: QueryUsage) => Promise<void>) {
  const text = z.string().trim().min(1).max(4000).parse(query);
  const active = (await readPublications(db, config, provider)).filter((row) => row.indexing_version === indexingVersion);
  const revisions = [...new Set(active.flatMap((row) => row.revisions))];
  const meter = usageMeter(db, config, 2000);
  const adjust = reserve ?? meter.adjust;
  if (!revisions.length) return { evidence: [], usage: meter.totals, queried: false };

  if (revisions.length > 10_000) throw new VectorFailure("pinecone_publication_filter_limit");
  const input = embeddingInput(text, "query", count);
  const embedded = await retryVector(async () => {
    await adjust({ tokens: input.tokens });
    return provider.embed([input.text], "query");
  });
  await adjust({ actual: embedded.tokens ?? 0 });

  const result = await retryVector(async () => {
    await adjust({ searches: 1 });
    return provider.query({ vector: embedded.vectors[0], topK, includeMetadata: true,
      filter: { revision_key: { $in: revisions }, embedding_model: { $eq: config.model } } });
  });
  await adjust({ reads: result.usage?.readUnits ?? 0 });

  const publicationIds = new Set(active.flatMap((row) => row.chunk_ids));
  const candidates = (result.matches ?? []).slice(0, topK).flatMap((match) => {
    const id = z.uuid().safeParse(match.metadata?.chunk_id).data;
    return id && publicationIds.has(id) && match.id === vectorId(id, config.model) ? [{ id, match }] : [];
  });
  const ids = candidates.map(({ id }) => id);
  const hydrated = await hydrate(db, ids);
  const byId = new Map(hydrated.map((chunk) => [chunk.id, chunk]));
  const published = new Map(active.map((row) => [row.document_id, { ids: new Set(row.chunk_ids), revisions: new Set(row.revisions) }]));
  const evidence = candidates.flatMap(({ id, match }) => {
    const chunk = byId.get(id);
    if (!chunk) return [];
    const release = published.get(chunk.document_id);
    if (!release?.ids.has(chunk.id) || !release.revisions.has(revisionKey(chunk)) ||
        match.metadata?.revision_key !== revisionKey(chunk)) return [];
    return [{ chunk, score: match.score }];
  });
  return { evidence, usage: meter.totals, queried: true };
}

export async function searchRegulationVectors(query: string, config: VectorConfig, provider: VectorProvider, count: CountTokens,
  db = createRegulationClient(), freshnessDays?: number) {
  const options = validityOptions.parse({ freshnessDays });
  const [{ evidence: candidates, usage }, validity] = await Promise.all([
    queryPublishedVectors(query, config, provider, count, db, 40), loadRegulationValidity(options, db),
  ]);
  const evidence = candidates.flatMap((entry) => {
    const status = validity.applicability(entry.chunk.document_id, entry.chunk);
    return status && !status.excluded ? [{ ...entry, validity: status }] : [];
  });
  const relatedIds = [...new Set(evidence.flatMap(({ chunk }) => validity.relatedIds(chunk.document_id)))].slice(0, 40);
  return { currentLaw: evidence.filter((entry) => entry.validity.usableForCurrentLaw),
    review: evidence.filter((entry) => !entry.validity.usableForCurrentLaw),
    related: relatedIds.map((id) => ({ id, validity: validity.applicability(id) })), usage,
    coverage: validity.coverage, asOf: options.asOf };
}
