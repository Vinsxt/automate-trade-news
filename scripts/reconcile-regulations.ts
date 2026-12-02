import { reconcileRegulationOriginals } from "../src/lib/regulations/documents/reconcile";

async function main() {
  const report = (event: Record<string, unknown>) => console.log(JSON.stringify(event));
  const counts = await reconcileRegulationOriginals(undefined, report);
  report({ event: "reconciliation_finished", ...counts });
  if (counts.failed || counts.missing || counts.mismatched) process.exitCode = 1;
}

main().catch(() => {
  console.error(JSON.stringify({ event: "reconciliation_failed" }));
  process.exitCode = 1;
});
