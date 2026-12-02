import { z } from "zod";
import type { CountTokens } from "../documents/chunk";
import { createRegulationClient } from "../repository";
import { loadRegulationValidity, validityOptions } from "../validity/retrieval";
import { embeddingInput, indexingVersion, retryVector, VectorFailure, type VectorConfig, type VectorProvider } from "./pinecone";
import { hydrate, readPublications, revisionKey, usageMeter, vectorId } from "./store";

export async function searchRegulationVectors(query: string, config: VectorConfig, provider: VectorProvider, count: CountTokens,
  db = createRegulationClient(), freshnessDays?: number) {
  const text = z.string().trim().min(1).max(4000).parse(query);
  const options = validityOptions.parse({ freshnessDays });
  const active = (await readPublications(db, config, provider)).filter((row) => row.indexing_version === indexingVersion);
  const revisions = [...new Set(active.flatMap((row) => row.revisions))];
  const meter = usageMeter(db, config, 2000);
  if (!revisions.length) return { currentLaw: [], review: [], related: [], usage: meter.totals };

  if (revisions.length > 10_000) throw new VectorFailure("pinecone_publication_filter_limit");
  const input = embeddingInput(text, "query", count);
  const embedded = await retryVector(async () => {
    await meter.adjust({ tokens: input.tokens });
    return provider.embed([input.text], "query");
  });
  await meter.adjust({ actual: embedded.tokens ?? 0 });

  const result = await retryVector(async () => {
    await meter.adjust({ searches: 1 });
    return provider.query({ vector: embedded.vectors[0], topK: 40, includeMetadata: true,
      filter: { revision_key: { $in: revisions }, embedding_model: { $eq: config.model } } });
  });
  await meter.adjust({ reads: result.usage?.readUnits ?? 0 });

  const ids = (result.matches ?? []).flatMap((match) => z.uuid().safeParse(match.metadata?.chunk_id).data ?? []);
  const [hydrated, validity] = await Promise.all([hydrate(db, ids), loadRegulationValidity(options, db)]);
  const byId = new Map(hydrated.map((chunk) => [chunk.id, chunk]));
  const published = new Map(active.map((row) => [row.document_id, { ids: new Set(row.chunk_ids), revisions: new Set(row.revisions) }]));
  const evidence = (result.matches ?? []).flatMap((match) => {
    const chunk = byId.get(String(match.metadata?.chunk_id));
    if (!chunk || match.id !== vectorId(chunk.id, config.model)) return [];
    const release = published.get(chunk.document_id);
    if (!release?.ids.has(chunk.id) || !release.revisions.has(revisionKey(chunk)) ||
        match.metadata?.revision_key !== revisionKey(chunk)) return [];
    const status = validity.applicability(chunk.document_id, chunk);
    return status && !status.excluded ? [{ chunk, score: match.score, validity: status }] : [];
  });
  const relatedIds = [...new Set(evidence.flatMap(({ chunk }) => validity.relatedIds(chunk.document_id)))].slice(0, 40);
  return { currentLaw: evidence.filter((entry) => entry.validity.usableForCurrentLaw),
    review: evidence.filter((entry) => !entry.validity.usableForCurrentLaw),
    related: relatedIds.map((id) => ({ id, validity: validity.applicability(id) })), usage: meter.totals,
    coverage: validity.coverage, asOf: options.asOf };
}
