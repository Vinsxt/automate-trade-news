import { parseArgs } from "node:util";
import { z } from "zod";
import { loadE5Counter } from "../src/lib/regulations/documents/chunk";
import { extractRegulationOriginals } from "../src/lib/regulations/documents/extract";

async function main() {
  const { values } = parseArgs({ options: {
    tokenizer: { type: "string", default: process.env.REGULATION_E5_TOKENIZER },
    limit: { type: "string", default: "20" },
    version: { type: "string" },
  } });
  const limit = z.coerce.number().int().min(1).max(100).parse(values.limit);
  const versionId = z.uuid().optional().parse(values.version);
  const path = z.string().min(1).parse(values.tokenizer);
  const count = await loadE5Counter(path);
  const report = (event: Record<string, unknown>) => console.log(JSON.stringify(event));
  const result = await extractRegulationOriginals({ count, limit, versionId }, undefined, report);
  report({ event: "extraction_finished", ...result });
  if (result.failed) process.exitCode = 1;
}

main().catch((error) => {
  const code = error instanceof z.ZodError ? "invalid_extraction_options"
    : error instanceof Error && error.message === "invalid_e5_tokenizer_checksum" ? "invalid_e5_tokenizer_checksum"
      : "extraction_worker_failed";
  console.error(JSON.stringify({ event: "extraction_worker_failed", code }));
  process.exitCode = 1;
});
