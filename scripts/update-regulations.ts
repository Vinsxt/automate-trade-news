import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { z } from "zod";
import { PRODUCTS } from "../src/lib/trade/cohort";
import { ditjenPp } from "../src/lib/regulations/crawler/adapters/ditjen-pp";
import { initialProgress } from "../src/lib/regulations/crawler";
import { parseRegulationArgs, runRegulations } from "../src/lib/regulations/crawler/operator";
import { loadE5Counter } from "../src/lib/regulations/documents/chunk";
import { reviewedRegistryRevision } from "../src/lib/regulations/documents/registry-recovery";
import { extractRegulationOriginals } from "../src/lib/regulations/documents/extract";
import { productTopics } from "../src/lib/regulations/products";
import { createRegulationClient } from "../src/lib/regulations/repository";
import { developmentNamespace, openPinecone, vectorConfig } from "../src/lib/regulations/vectors/pinecone";
import { indexRegulations, pages, read, readPublications } from "../src/lib/regulations/vectors/store";

const limits = {
  requests: [120, 200], downloads: [12, 20], extracts: [12, 50],
  vectors: [500, 5000], batch: [16, 32], tokens: [75000, 150000],
  "window-days": [90, 730], "max-file-mb": [50, 50], recheck: [8, 30],
} as const;
const lockPath = "operator/incremental-update.lock";

async function main() {
  const { values } = parseArgs({ options: {
    ...Object.fromEntries(Object.keys(limits).map((key) => [key, { type: "string" as const }])),
    instrument: { type: "string", multiple: true }, topic: { type: "string" },
    resume: { type: "string" }, "reviewed-version": { type: "string", multiple: true }, "process-only": { type: "boolean" }, help: { type: "boolean" },
  } });
  if (values.help) {
    console.log("npm run regulations:update -- [--instrument=23/2023 ... | --topic=Ekspor | --resume=<crawl-id> | --process-only] [--reviewed-version=<uuid>] [--window-days=90] [--recheck=8] [--requests=120] [--downloads=12] [--extracts=12] [--vectors=500] [--tokens=75000] [--batch=16] [--max-file-mb=50]");
    return;
  }
  if ([values.instrument, values.topic, values.resume, values["process-only"]].filter(Boolean).length > 1) {
    throw new Error("invalid_update_options");
  }
  const budget = (name: keyof typeof limits) => z.coerce.number().int().min(1).max(limits[name][1])
    .parse((values as Record<string, unknown>)[name] ?? limits[name][0]);
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) budget(key);
  const reviewedIds = new Set(z.array(z.uuid()).max(12).parse(values["reviewed-version"] ?? []));
  const instruments = z.array(z.string().regex(/^[1-9]\d{0,2}\/20\d{2}$/)).max(12).parse(values.instrument ?? []);
  const crawlOptions = parseRegulationArgs(["--source=ditjen_pp", "--development",
    "--delay-ms=2300", "--retries=1", "--download-retries=1",
    "--requests=" + budget("requests"), "--downloads=" + budget("downloads"),
    "--limit=" + budget("downloads"), "--max-file-mb=" + budget("max-file-mb"),
    ...(values.resume ? ["--resume=" + values.resume] : []),
    ...(values.topic ? ["--topic=" + values.topic] : []),
  ]);
  const config = vectorConfig();
  if (config.namespace !== developmentNamespace) throw new Error("invalid_update_namespace");
  config.monthlyTokens = Math.min(config.monthlyTokens, 1_000_000);
  const count = await loadE5Counter(z.string().min(1).parse(process.env.REGULATION_E5_TOKENIZER));
  const db = createRegulationClient();
  const bucket = db.storage.from("regulations");
  const started = Date.now();
  const runId = randomUUID();
  const locked = await bucket.upload(lockPath, JSON.stringify({ runId, startedAt: new Date(started).toISOString() }), {
    contentType: "text/plain", upsert: false,
  });
  if (locked.error) throw new Error("update_lock_unavailable");
  let interrupted = false;
  const stop = () => { interrupted = true; };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  const report = (event: Record<string, unknown>) => console.log(JSON.stringify(event));
  const versions = () => pages((offset) => db.from("regulation_document_versions")
    .select("id,document_id,source_reference_id,storage_path,byte_size,processing_status,content_sha256,extraction_quality")
    .order("id").range(offset, offset + 199));
  const relationships = async () => {
    const result = await db.from("regulation_relationships").select("id", { count: "exact", head: true })
      .eq("verification_status", "verified");
    read(result);
    return result.count ?? 0;
  };
  const usage = () => db.from("regulation_vector_usage").select("estimated_tokens,actual_tokens,upsert_vectors,search_requests")
    .eq("month", new Date().toISOString().slice(0, 7) + "-01").eq("model", config.model).maybeSingle();
  const references = () => pages((offset) => db.from("regulation_source_references").select("id,official_url")
    .eq("source_id", "ditjen_pp").order("last_checked_at").order("id").range(offset, offset + 199));
  const failures = new Set<string>();
  const candidates = new Set<string>();
  const unchanged = new Set<string>();
  const quarantined = new Set<string>();
  let crawlId: string | undefined;
  let crawlRequests: unknown;
  let crawlPending: unknown;
  let crawlStopReason: unknown;
  try {
    report({ event: "regulation_update_started", runId });
    const [before, verifiedBefore, knownRefs] = await Promise.all([versions(), relationships(), references()]);
    if ([...reviewedIds].some((id) => !before.some((row) => row.id === id && reviewedRegistryRevision(row.content_sha256)))) {
      throw new Error("invalid_reviewed_version");
    }
    const provider = await openPinecone(config);
    const published = () => readPublications(db, config, provider);
    const beforePublished = new Set((await published()).map(({ document_id }) => document_id));
    if (!values["process-only"]) {
      const frontier = initialProgress(ditjenPp, values.topic as string | undefined);
      if (instruments.length) {
        frontier.pending = [...new Set(instruments)].map((instrument) => {
          const [number, year] = instrument.split("/");
          return { url: `https://peraturan.go.id/id/permendag-no-${number}-tahun-${year}`, kind: "RELATED_REGULATION", depth: 0 };
        });
      } else if (!values.topic && !values.resume) {
        const stale = knownRefs.slice(0, budget("recheck")).map(({ official_url }) =>
          ({ url: official_url, kind: "RELATED_REGULATION" as const, depth: 0 }));
        const aliases = productTopics(Object.keys(PRODUCTS)).slice(0, 48).map(ditjenPp.search!);
        frontier.pending = [...stale, ...frontier.pending,
          ...initialProgress({ ...ditjenPp, seeds: aliases }).pending];
      }
      const since = instruments.length || values.topic ? undefined
        : new Date(started - budget("window-days") * 86400000).toISOString().slice(0, 10);
      const ok = await runRegulations(crawlOptions, (event) => {
        const url = String(event.url);
        if (event.event === "candidate") candidates.add(url);
        if (event.event === "registry_document_stored" && event.outcome === "unchanged") unchanged.add(url);
        if (event.event === "registry_quarantined") quarantined.add(url);
        if (typeof event.runId === "string") crawlId = event.runId;
        if (event.event === "crawl_finished") {
          crawlRequests = event.requests;
          crawlPending = event.pending;
          crawlStopReason = event.stopReason;
        }
        report(event);
      }, { db, discovery: { frontier, since } });
      if (!ok) failures.add("crawl_incomplete");
    }
    const refIds = new Set((await references()).map(({ id }) => id));
    const pending = () => pages((offset) => db.from("regulation_extraction_queue").select("id,source_reference_id")
      .order("downloaded_at").order("id").range(offset, offset + 199));
    const queue = (await pending()).filter(({ source_reference_id }) => source_reference_id && refIds.has(source_reference_id))
      .map(({ id }) => ({ id: id!, pendingOnly: true }));
    for (const version of before.filter(({ id }) => reviewedIds.has(id))) {
      const prior = z.object({ recovery: z.object({ revision: z.number().default(1) }).optional() })
        .safeParse(version.extraction_quality).data?.recovery?.revision ?? 0;
      const reviewed = reviewedRegistryRevision(version.content_sha256);
      if (refIds.has(version.source_reference_id) && version.processing_status === "needs_review" && reviewed && reviewed > prior) {
        queue.unshift({ id: version.id, pendingOnly: false });
      }
    }
    let extracted = 0;
    let extractionHolds = 0;
    let annexEntries = 0;
    for (const row of queue.slice(0, budget("extracts"))) {
      if (interrupted) break;
      const result = await extractRegulationOriginals({ count, limit: 1, versionId: row.id,
        development: true, pendingOnly: row.pendingOnly }, db, (event) => {
        if (event.event === "regulation_extracted" && Array.isArray(event.warnings) && !event.warnings.length) {
          annexEntries += Number(event.reviewedProductRows ?? 0);
        }
        report(event);
      });
      extracted += result.processed;
      extractionHolds += result.review;
      if (result.failed) failures.add("extraction_failed:" + row.id);
    }
    const after = await versions();
    const eligible = [...new Set(after.filter((row) => refIds.has(row.source_reference_id) &&
      row.processing_status === "succeeded").map(({ document_id }) => document_id))];
    const indexed = !interrupted && eligible.length ? await indexRegulations(db, provider, config, count, {
      documentIds: eligible, limit: budget("vectors"), batch: budget("batch"), tokens: budget("tokens"),
    }, (event) => {
      if (event.event === "vector_batch_failed" || event.event === "vector_chunk_rejected") failures.add(String(event.code));
      report(event);
    }) : undefined;
    const [afterPublished, verifiedAfter, monthlyResult, remainingQueue] = await Promise.all([
      published(), relationships(), usage(), pending(),
    ]);
    const monthly = read(monthlyResult);
    const oldVersions = new Set(before.map(({ id }) => id));
    const oldDocs = new Set(before.map(({ document_id }) => document_id));
    const originals = new Map(after.map(({ storage_path, byte_size }) => [storage_path, byte_size]));
    const additions = after.filter(({ id }) => !oldVersions.has(id));
    const publishedChunks = afterPublished.reduce((total, row) => total + row.chunk_ids.length, 0);
    report({
      event: "regulation_update_finished", runId, durationMs: Date.now() - started, interrupted,
      sources: values["process-only"] ? [] : ["ditjen_pp"], crawlId, crawlRequests, crawlPending, crawlStopReason,
      candidates: candidates.size, unchangedDocuments: unchanged.size, quarantined: quarantined.size,
      newOriginals: additions.filter(({ document_id }) => !oldDocs.has(document_id)).length,
      changedVersions: additions.filter(({ document_id }) => oldDocs.has(document_id)).length,
      extracted, extractionHolds, annexEntries, verifiedRelationships: verifiedAfter - verifiedBefore,
      newlyIndexedDocuments: afterPublished.filter(({ document_id }) => !beforePublished.has(document_id)).length,
      updatedVectors: indexed?.processed ?? 0, publishedChunks, physicalVectors: indexed?.namespaceVectors,
      pendingVectors: indexed?.pending, pendingExtractions: remainingQueue.filter(({ source_reference_id }) =>
        source_reference_id && refIds.has(source_reference_id)).length,
      remainingFailures: [...failures], storageBytes: [...originals.values()].reduce((total, bytes) => total + bytes, 0),
      usage: indexed?.usage ?? { actualTokens: 0, embeddingRequests: 0 },
      monthly, remainingMonthlyTokens: Math.max(0, config.monthlyTokens -
        Math.max(monthly?.estimated_tokens ?? 0, monthly?.actual_tokens ?? 0)),
    });
    if (interrupted || failures.size || indexed?.failed) process.exitCode = 1;
  } finally {
    const released = await bucket.remove([lockPath]);
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    if (released.error) throw new Error("update_lock_release_failed");
  }
}

main().catch((error: unknown) => {
  const publicCodes = ["invalid_update_options", "invalid_update_namespace", "update_lock_unavailable", "update_lock_release_failed", "invalid_reviewed_version"];
  console.error(JSON.stringify({ event: "regulation_update_failed",
    code: error instanceof Error && publicCodes.includes(error.message) ? error.message : "update_configuration_or_service_failed" }));
  process.exitCode = 1;
});
