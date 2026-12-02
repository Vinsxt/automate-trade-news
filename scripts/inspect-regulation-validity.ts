import { parseArgs } from "node:util";
import { z } from "zod";
import { loadRegulationValidity, searchRegulationEvidence, validityOptions } from "../src/lib/regulations/validity/retrieval";

async function main() {
  const { values } = parseArgs({ options: {
    document: { type: "string" }, query: { type: "string" }, "as-of": { type: "string" },
    "freshness-days": { type: "string" }, historical: { type: "boolean" },
  } });
  const options = validityOptions.parse({
    mode: values.historical ? "historical" : "current", asOf: values["as-of"],
    freshnessDays: values["freshness-days"] ?? process.env.REGULATION_STATUS_FRESHNESS_DAYS,
  });
  if (values.query && !values.document) {
    console.log(JSON.stringify(await searchRegulationEvidence(values.query, options)));
    return;
  }
  const id = z.uuid().parse(values.query ? undefined : values.document);
  const corpus = await loadRegulationValidity(options);
  console.log(JSON.stringify({ coverage: corpus.coverage, asOf: corpus.asOf, validity: corpus.applicability(id) }));
}

main().catch(() => {
  console.error(JSON.stringify({ event: "regulation_validity_inspection_failed" }));
  process.exitCode = 1;
});
