import { parseRegulationArgs, runRegulations } from "../src/lib/regulations/crawler/operator";

async function main() {
  const options = parseRegulationArgs(process.argv.slice(2));
  if (options.help) {
    console.log("Usage: npm run ingest:regulations -- [--source=all|bpk|kemendag|djbc|ditjen_pp] [--dry-run] [--limit=20] [--requests=120] [--topic=Ekspor] [--resume=<run-id>] [--reviewed-batch=<json>] [--delay-ms=2000] [--timeout-ms=15000] [--retries=2]");
    console.log("Download options: [--max-file-mb=25] [--downloads=20] [--download-concurrency=1] [--download-timeout-ms=30000] [--download-retries=2] [--download-redirects=3]");
    return;
  }
  if (!await runRegulations(options, (event) => console.log(JSON.stringify(event)))) process.exitCode = 1;
}

main().catch(() => {
  console.error(JSON.stringify({ event: "worker_failed", code: "invalid_options_or_configuration", usage: "--help" }));
  process.exitCode = 1;
});
