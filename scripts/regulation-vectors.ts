import { parseArgs } from "node:util";
import { z } from "zod";
import { loadE5Counter } from "../src/lib/regulations/documents/chunk";
import { createRegulationClient } from "../src/lib/regulations/repository";
import { openPinecone, VectorFailure, vectorConfig } from "../src/lib/regulations/vectors/pinecone";
import { searchRegulationVectors } from "../src/lib/regulations/vectors/search";
import { indexRegulations } from "../src/lib/regulations/vectors/store";

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const mode = z.enum(["embed", "reindex", "reconcile", "search"]).parse(command);
  const { values } = parseArgs({ args, options: {
    limit: { type: "string", default: "100" }, batch: { type: "string", default: "32" },
    tokens: { type: "string", default: "50000" }, "document-id": { type: "string" },
    "create-index": { type: "boolean" }, repair: { type: "boolean" }, query: { type: "string" },
    tokenizer: { type: "string", default: process.env.REGULATION_E5_TOKENIZER },
  } });
  const documentId = z.uuid().optional().parse(values["document-id"]);
  if (mode === "reindex" && !documentId || values.repair && mode !== "reconcile" || values["create-index"] && mode !== "embed") {
    throw new VectorFailure("invalid_regulation_vector_options");
  }
  const config = vectorConfig();
  const count = await loadE5Counter(z.string().min(1).parse(values.tokenizer));
  const db = createRegulationClient();
  const limits = {
    limit: z.coerce.number().int().min(1).max(5000).parse(values.limit),
    batch: z.coerce.number().int().min(1).max(64).parse(values.batch),
    tokens: z.coerce.number().int().min(1).max(150_000).parse(values.tokens),
    documentId, audit: mode === "reconcile" || mode === "reindex", repair: mode === "reindex" || Boolean(values.repair),
  };
  const query = mode === "search" ? z.string().trim().min(1).max(4000).parse(values.query) : null;
  const provider = await openPinecone(config, values["create-index"]);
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
  const code = error instanceof VectorFailure ? error.code : error instanceof z.ZodError ? "invalid_regulation_vector_options" : "regulation_vector_operation_failed";
  console.error(JSON.stringify({ event: "regulation_vector_operation_failed", code }));
  process.exitCode = 1;
});
