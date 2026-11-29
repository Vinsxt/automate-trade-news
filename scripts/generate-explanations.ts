import { runCoffeeAnalysis } from "../src/lib/ai/run-coffee-analysis";

async function main() {
  const [mode, cap, ...extra] = process.argv.slice(2);
  if ((mode !== undefined && mode !== "--coffee-outlook") || extra.length ||
      (cap !== undefined && (!/^\d+$/.test(cap) || Number(cap) < 1 || Number(cap) > 20))) {
    throw new Error("Usage: npm run generate:explanations -- [--coffee-outlook [daily cap]]");
  }
  const analysis = await runCoffeeAnalysis(undefined, cap === undefined ? undefined : Number(cap));
  if ("status" in analysis || analysis.result.state !== "current") {
    throw new Error("A new green coffee AI analysis could not be published");
  }
  console.log({ generatedAt: analysis.result.generatedAt, coverage: analysis.result.coverage });
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Green coffee analysis failed");
  process.exitCode = 1;
});
