import { parseArgs } from "node:util";
import { z } from "zod";
import { hybridSearch } from "../src/lib/regulations/hybrid/engine";
import { searchInput } from "../src/lib/regulations/hybrid/query";
import { loadE5Counter } from "../src/lib/regulations/documents/chunk";
import { createRegulationClient } from "../src/lib/regulations/repository";
import { developmentNamespace, productionNamespace, openPinecone, VectorFailure, vectorConfig } from "../src/lib/regulations/vectors/pinecone";
import { queryPublishedVectors, searchRegulationVectors } from "../src/lib/regulations/vectors/search";
import { indexRegulations, publishProductionVectors } from "../src/lib/regulations/vectors/store";

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const mode = z.enum(["embed", "reindex", "reconcile", "search", "hybrid", "publish"]).parse(command);
  const { values } = parseArgs({ args, options: {
    limit: { type: "string", default: "100" }, batch: { type: "string", default: "32" },
    tokens: { type: "string", default: "50000" }, "document-id": { type: "string", multiple: true },
    "create-index": { type: "boolean" }, repair: { type: "boolean" }, query: { type: "string" },
    development: { type: "boolean" }, check: { type: "boolean" },
    tokenizer: { type: "string", default: process.env.REGULATION_E5_TOKENIZER },
  } });
  const documentIds = [...new Set(z.array(z.uuid()).max(20).parse(values["document-id"] ?? []))];
  if (values.check && mode !== "publish" || mode === "reindex" && documentIds.length !== 1 || values.repair && mode !== "reconcile" || values["create-index"] && mode !== "embed" ||
      documentIds.length > 1 && mode !== "publish" && (mode !== "embed" || !values.development)) {
    throw new VectorFailure("invalid_regulation_vector_options");
  }
  if ((mode === "hybrid" && !values.development) ||
      (values.development && (values["create-index"] || (!["search", "hybrid"].includes(mode) && !documentIds.length)))) {
    throw new VectorFailure("invalid_regulation_development_vector_options");
  }
  const config = vectorConfig(mode === "publish" ? { ...process.env, PINECONE_NAMESPACE: productionNamespace } : process.env);
  if (mode === "publish" && (!documentIds.length || values.development || values.query) ||
      config.namespace === productionNamespace && !["publish", "search"].includes(mode)) {
    throw new VectorFailure("invalid_production_vector_options");
  }
  if (values.development && config.namespace !== developmentNamespace) {
    throw new VectorFailure("invalid_regulation_development_namespace");
  }
  const count = await loadE5Counter(z.string().min(1).parse(values.tokenizer));
  const db = createRegulationClient();
  if (values.development && documentIds.length && !["search", "hybrid"].includes(mode)) {
    const versions = await db.from("regulation_document_versions").select("document_id,processing_status").in("document_id", documentIds);
    if (versions.error || new Set(versions.data?.map((version) => version.document_id)).size !== documentIds.length ||
      versions.data?.some((version) => version.processing_status !== "succeeded")) {
      throw new VectorFailure("registry_development_extraction_review_required");
    }
  }
  const limits = {
    limit: z.coerce.number().int().min(1).max(5000).parse(values.limit),
    batch: z.coerce.number().int().min(1).max(64).parse(values.batch),
    tokens: z.coerce.number().int().min(1).max(150_000).parse(values.tokens),
    documentIds, audit: mode === "reconcile" || mode === "reindex", repair: mode === "reindex" || Boolean(values.repair),
  };
  const query = ["search", "hybrid"].includes(mode) ? z.string().trim().min(1).max(4000).parse(values.query) : null;
  const provider = await openPinecone(config, values["create-index"]);
  if (mode === "publish") {
    const development = await openPinecone({ ...config, namespace: developmentNamespace });
    console.log(JSON.stringify(await publishProductionVectors(db, development, provider, config, count, documentIds, limits.batch, values.check)));
    return;
  }
  if (query && mode === "hybrid") {
    console.log(JSON.stringify(await hybridSearch(searchInput.parse({ query }), db, {
      index: config.index, namespace: config.namespace,
      semantic: async (text, topK) => {
        const result = await queryPublishedVectors(text, config, provider, count, db, topK);
        if (!result.queried) throw new VectorFailure("registry_development_publication_unavailable");
        return result.evidence.map(({ chunk, score }) => ({ id: chunk.id, score }));
      },
    })));
    return;
  }
  if (query) {
    const freshness = process.env.REGULATION_STATUS_FRESHNESS_DAYS;
    console.log(JSON.stringify(await searchRegulationVectors(query, config, provider, count, db,
      freshness ? z.coerce.number().int().min(1).max(365).parse(freshness) : undefined)));
    return;
  }
  const result = await indexRegulations(db, provider, config, count, limits, (event) => console.log(JSON.stringify(event)));
  console.log(JSON.stringify({ event: "regulation_vectors_finished", ...result }));
  if (result.failed) process.exitCode = 1;
}
main().catch((error: unknown) => {
  const code = error instanceof VectorFailure ? error.code : error instanceof z.ZodError ? "invalid_regulation_vector_options" : error instanceof Error && /^registry_development_\w+$/.test(error.message) ? error.message : "regulation_vector_operation_failed";
  console.error(JSON.stringify({ event: "regulation_vector_operation_failed", code }));
  process.exitCode = 1;
});
