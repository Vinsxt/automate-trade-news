import assert from "node:assert/strict";
import test from "node:test";
import { developmentNamespace, dimension, embeddingInput, embeddingModel, indexingVersion, productionNamespace, vectorConfig, type VectorProvider } from "./pinecone";
import { queryPublishedVectors } from "./search";
import { publishProductionVectors, revisionKey, vectorId } from "./store";

const id = "51d14681-c2a1-4c2e-8485-037baa78747a";
const privateId = "af2efde6-ff2b-48d6-8978-57a813c0ed4c";
const chunk = { id, document_id: "doc", document_version_id: "version", extraction_id: "extract", chunker_version: "v1",
  embedding_text: "passage: Evidence", page_start: 4, page_end: 5, annex: null as string | null, locator: null as unknown };
const revision = revisionKey(chunk as Parameters<typeof revisionKey>[0]);
const publication = { document_id: "doc", chunk_ids: [id], revisions: [revision], indexing_version: indexingVersion };
const config = vectorConfig({ PINECONE_PLAN: "starter", PINECONE_API_KEY: "fixture-key", PINECONE_INDEX_NAME: "fixture", PINECONE_NAMESPACE: productionNamespace });
const key = "fixture@fixture.pinecone.io";
const record = {
  id: vectorId(id, embeddingModel), values: Array<number>(dimension).fill(0.125), metadata: {
    metadata_hash: "approved-meta", chunk_id: id, vector_id: vectorId(id, embeddingModel),
    embedding_model: embeddingModel, indexing_version: indexingVersion, revision_key: revision,
  },
};
const checkpoint = { chunk_id: id, vector_id: record.id, revision_key: revision, status: "indexed",
  metadata_hash: record.metadata.metadata_hash, input_hash: embeddingInput(chunk.embedding_text, "passage", () => 4).hash };
type Db = Parameters<typeof publishProductionVectors>[0];

test("operator publication blocks private provenance and copies verified values without embedding", async () => {
  let processing = "needs_review";
  let sourceId = "bpk";
  let reviewedExtraction: string | null = null;
  let omitted: { from: number; through: number } | null = { from: 5, through: 8 };
  let verified = false;
  let stored = false;
  let failVisibility = true;
  let upserts = 0;
  let commits = 0;
  let providerReads = 0;
  let target: unknown[] = [];
  const builder = (table: string) => {
    let namespace = "";
    const chain = {
      select: () => chain, eq: () => chain, in: () => chain, order: () => chain,
      match: (filter: { namespace: string }) => { namespace = filter.namespace; return chain; },
      maybeSingle: async () => ({ data: table === "regulation_documents" ? { category: "legislation" } : publication, error: null }),
      range: async () => ({ data: [chunk], error: null }),
      then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => resolve({ error: null, data:
        table === "regulation_document_versions" ? [{ id: "version", source_reference_id: "src", processing_status: processing, extraction_status: "succeeded",
          active_extraction_id: chunk.extraction_id, mime_type: "application/pdf", omitted_annex: omitted }]
          : table === "regulation_source_references" ? [{ id: "src", source_id: sourceId, production_reviewed_extraction_id: reviewedExtraction }]
          : namespace === developmentNamespace ? [checkpoint] : target,
      }),
    };
    return chain;
  };
  const db = {
    from: builder,
    async rpc(fn: string, args: { entries?: unknown[]; space?: string; expected?: string[] }) {
      if (fn === "reserve_regulation_vector_usage") return { data: true, error: null };
      if (fn === "save_regulation_vector_checkpoints") {
        assert.ok(verified);
        target = args.entries!;
        return { data: target, error: null };
      }
      assert.equal(fn, "publish_regulation_vectors");
      assert.equal(args.space, productionNamespace);
      assert.deepEqual(args.expected, [id]);
      assert.ok(verified && target.length);
      commits++;
      return { data: true, error: null };
    },
  } as unknown as Db;
  const development = { indexKey: key, async fetch() { providerReads++; return { records: { [record.id]: record } }; } } as unknown as VectorProvider;
  const production = {
    indexKey: key,
    async fetch() { providerReads++; return { records: stored ? { [record.id]: record } : {} }; },
    async upsert(records: unknown[]) { assert.deepEqual(records, [record]); upserts++; stored = true; },
    async query() {
      if (failVisibility) return assert.fail("simulated visibility failure");
      verified = true;
      return { matches: [{ id: record.id, metadata: record.metadata }] };
    },
  } as unknown as VectorProvider;
  const publish = () => publishProductionVectors(db, development, production, config, () => 4, ["doc"], 8);
  await assert.rejects(publish, /production_requires_validated_public_source/);
  assert.equal(upserts, 0);
  processing = "succeeded";
  await assert.rejects(publish, /production_requires_validated_public_source/);
  assert.equal(upserts, 0);
  omitted = null;
  sourceId = "ditjen_pp";
  await assert.rejects(publish, /production_requires_validated_public_source/);
  assert.deepEqual({ providerReads, upserts, commits }, { providerReads: 0, upserts: 0, commits: 0 });
  reviewedExtraction = "older-extraction";
  await assert.rejects(publish, /production_requires_validated_public_source/);
  reviewedExtraction = chunk.extraction_id;
  omitted = { from: 4, through: 8 };
  await assert.rejects(publish, /production_requires_validated_public_source/);
  chunk.page_end = 4;
  chunk.annex = "Lampiran";
  chunk.locator = { productEvidence: {
    productCodes: ["151110"], original: "1511.10.00", code: "15111000", edition: "BTKI 2022",
    description: "Crude palm oil", requirement: "duties", row: "6", conditions: "Apply the effective price bracket.", qualified: false,
  } };
  assert.deepEqual(await publishProductionVectors(db, development, production, config, () => 4, ["doc"], 8, true),
    { eligibleDocuments: 1, eligibleChunks: 1 });
  assert.deepEqual({ providerReads, upserts, commits }, { providerReads: 0, upserts: 0, commits: 0 });
  await assert.rejects(publish, /pinecone_request_rejected/);
  assert.equal(commits, 0);
  failVisibility = false;
  assert.deepEqual(await publish(), { copied: 0, verified: 1 });
  assert.deepEqual(await publish(), { copied: 0, verified: 1 });
  assert.equal(upserts, 1);
  assert.equal(commits, 2);
});

test("semantic search requires approved publications and still checks scoped hydration", async () => {
  let publications: unknown[] = [];
  let allowed: unknown[] = [];
  let providerCalls = 0;
  const db = { from: (table: string) => ({
    select: () => ({
      match: (scope: { namespace: string }) => {
        assert.equal(scope.namespace, productionNamespace);
        return { order: () => ({ range: async () => ({ data: publications, error: null }) }) };
      },
      in: async (_column: string, ids: string[]) => {
        assert.deepEqual(ids, [id]);
        assert.equal(table, "regulation_chunks");
        return { data: allowed, error: null };
      },
    }),
  }) } as unknown as Db;
  const provider = {
    indexKey: key,
    async embed() { providerCalls++; return { vectors: [record.values] }; },
    async query(request: { filter: unknown }) {
      providerCalls++;
      assert.deepEqual(request.filter, { revision_key: { $in: [revision] }, embedding_model: { $eq: embeddingModel } });
      return { matches: [
        { id: vectorId(privateId, embeddingModel), score: 1, metadata: { chunk_id: privateId, revision_key: revision } },
        { ...record, score: 0.9 },
        { ...record, score: 0.8, metadata: { ...record.metadata, revision_key: "unpublished" } },
      ] };
    },
  } as unknown as VectorProvider;
  const search = () => queryPublishedVectors("Export", config, provider, () => 4, db, 8, async () => {});
  assert.equal((await search()).queried, false);
  assert.equal(providerCalls, 0);
  publications = [publication];
  assert.deepEqual((await search()).evidence, []);
  allowed = [chunk];
  assert.deepEqual((await search()).evidence, [{ chunk, score: 0.9 }]);
  publications = [];
  assert.equal((await search()).queried, false);
});
