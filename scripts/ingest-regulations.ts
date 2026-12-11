import { open } from "node:fs/promises";
import { parseRegulationArgs, runRegulations } from "../src/lib/regulations/crawler/operator";

async function main() {
  const options = parseRegulationArgs(process.argv.slice(2));
  if (options.help) {
    console.log("Usage: npm run ingest:regulations -- [--source=all|bpk|kemendag|djbc|ditjen_pp] [--dry-run] [--development] [--manifest=<json>] [--limit=20] [--requests=120] [--topic=Ekspor] [--product-hs=090111|all] [--resume=<run-id>] [--delay-ms=2200] [--timeout-ms=15000] [--retries=2]");
    console.log("Download options: [--max-file-mb=25] [--downloads=20] [--download-concurrency=1] [--download-timeout-ms=30000] [--download-retries=2] [--download-redirects=3]");
    console.log("Exact Ditjen PP instrument: [--registry-permendag=63/2020] with --development or --dry-run");
    return;
  }
  const manifest = options.manifest ? await open(options.manifest, "wx", 0o600) : undefined;
  const events: Record<string, unknown>[] = [];
  try {
    if (!await runRegulations(options, (event) => {
      if (manifest) events.push(event);
      console.log(JSON.stringify(event));
    })) process.exitCode = 1;
  } finally {
    if (manifest) {
      try { await manifest.writeFile(JSON.stringify({ generatedAt: new Date().toISOString(), events }, null, 2) + "\n"); }
      finally { await manifest.close(); }
    }
  }
}

main().catch(() => {
  console.error(JSON.stringify({ event: "worker_failed", code: "invalid_options_or_configuration", usage: "--help" }));
  process.exitCode = 1;
});
