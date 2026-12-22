import { addSupplement } from "./supplement";
import { isolated } from "../expanded/local.mjs";
import { adapter, seed, tables } from "../expanded/adapter";
import { snapshot, reviewDate } from "../validation/review";
import { researchRegulation } from "../../../src/lib/regulations/answers/research";
import { hybridSearch } from "../../../src/lib/regulations/hybrid/engine";
import { askInput, understandQuery } from "../../../src/lib/regulations/hybrid/query";
import { PublicProviderBudget } from "../../../src/lib/ai/public-limits";

if (
  !process.connected ||
  process.env.NODE_ENV !== "development" ||
  process.env.TRADE_OWNER_OFFLINE !== "1" ||
  process.env.CI ||
  process.env.VERCEL ||
  process.env.VERCEL_ENV
)
  throw Error("Use dev:rag-offline.");
// Replace whole instrument snapshots. Never extend a reviewed clause's status to older passages.
const replaced = new Set(snapshot.regulation_documents.map((d) => d.id));
const source: typeof tables = {};
for (const [table, records] of Object.entries(snapshot)) {
  source[table] = [
    ...records,
    ...tables[table].filter((row) => !replaced.has(String(row.document_id ?? row.version_id ?? row.id))),
  ];
}
addSupplement(source);
const reviewed = new Set(snapshot.regulation_chunks.map((row) => row.original_text));
const meter = {
  rpc() {
    throw Error("Offline providers disabled");
  },
} as unknown as PublicProviderBudget["db"];
process.on("SIGINT", () => {}); // The parent closes IPC on shutdown.
process.on("SIGTERM", () => process.connected && process.disconnect());
isolated(async (pg: Parameters<typeof seed>[0]) => {
  await seed(pg, source);
  if (!process.connected) return;
  // The disposable cluster has a single client. Different tabs can search concurrently.
  let idle = Promise.resolve();
  const client: typeof pg = {
    query(sql, values) {
      const result = idle.then(() => pg.query(sql, values));
      idle = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
  const db = adapter(client, false, new Set(), false, source);
  process.on("message", async ({ id, input }: { id: number; input: unknown }) => {
    try {
      const parsed = askInput.safeParse(input);
      if (!parsed.success || parsed.data.query.length > 360) return process.send?.({ id, status: 400 });
      const signal = AbortSignal.timeout(15000);
      const { answer } = await researchRegulation(
        parsed.data,
        {
          db,
          denied: null,
          cacheScope: [],
          async search(request, _budget, controls) {
            const query = understandQuery(request.query);
            const historical = request.mode === "historical" || request.asOf || query.historical;
            const found = await hybridSearch(
              {
                ...request,
                mode: historical ? "historical" : "current",
                asOf: request.asOf ?? query.asOf ?? reviewDate,
              },
              db,
              { ...controls, index: "fixture", namespace: "fixture" },
            );
            // Lexical-only by design. Never recommend retrying a missing live provider.
            found.warnings = found.warnings.filter((w) => w !== "semantic_search_unavailable");
            return found;
          },
        },
        signal,
        {},
        new PublicProviderBudget(meter, signal, "production"),
      );
      process.send?.({
        id,
        status: 200,
        answer: {
          ...answer,
          citations: answer.citations.map((c) => ({ ...c, localReview: reviewed.has(c.text) ? "reviewed" : "ledger" })),
        },
      });
    } catch {
      if (process.connected) process.send?.({ id, status: 503 });
    }
  });
  process.send?.({ ready: true });
  await new Promise<void>((resolve) => process.once("disconnect", resolve));
}).catch(() => {
  console.error("Disposable PostgreSQL failed. Check the local prerequisites.");
  process.exit(1);
});
