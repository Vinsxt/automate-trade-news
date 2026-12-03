import { parseArgs } from "node:util";
import { z } from "zod";
import { developmentClient } from "../src/lib/regulations/development";
import { loadE5Counter } from "../src/lib/regulations/documents/chunk";
import { extractRegulationOriginals } from "../src/lib/regulations/documents/extract";

async function main() {
  const { values } = parseArgs({ options: {
    tokenizer: { type: "string", default: process.env.REGULATION_E5_TOKENIZER },
    limit: { type: "string", default: "20" },
    version: { type: "string" }, development: { type: "boolean" },
  } });
  const limit = z.coerce.number().int().min(1).max(100).parse(values.limit);
  const versionId = z.uuid().optional().parse(values.version);
  const path = z.string().min(1).parse(values.tokenizer);
  const count = await loadE5Counter(path);
  const report = (event: Record<string, unknown>) => console.log(JSON.stringify(event));
  const db = values.development ? developmentClient() : undefined;
  if (values.development && !versionId) throw new Error("registry_development_version_required");
  const result = await extractRegulationOriginals({ count, limit, versionId, development: values.development }, db, report);
  report({ event: "extraction_finished", ...result });
  if (result.failed) process.exitCode = 1;
}

main().catch((error) => {
  const code = error instanceof z.ZodError ? "invalid_extraction_options"
    : error instanceof Error && /^(registry_development_\w+|invalid_e5_tokenizer_checksum)$/.test(error.message) ? error.message
      : "extraction_worker_failed";
  console.error(JSON.stringify({ event: "extraction_worker_failed", code }));
  process.exitCode = 1;
});
