import { PRODUCTS } from "../../trade/cohort";
import { hasProduct, productMention, productTopics } from "../products";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { z } from "zod";
import { createRegulationClient, createRegulationRepository, guidanceIdentity, legislationIdentity } from "../repository";
import { jakartaDate } from "../validity/dates";
import { normalizeLegalStatus, reportsInapplicable } from "../validity/status";
import { relationshipScope } from "../validity/relationships";
import { validatePdf } from "../documents/pdf";
import { createDocumentDownloader } from "../documents/downloader";
import { bpk } from "./adapters/bpk";
import { beacukai } from "./adapters/beacukai";
import { ditjenPp } from "./adapters/ditjen-pp";
import { registrySnapshot, reviewedRegistryOriginal, verifyRegistryPdfHeading } from "./registry-review";
import { kemendag } from "./adapters/kemendag";
import { approvedUrl } from "./filters";
import { crawlSource, initialProgress, progressSchema, type CrawlCandidate, type CrawlProgress } from "./index";
import { compareObservations, observationFields, type LegalObservation } from "./observations";
import { CrawlFailure, type NetworkRequest } from "./transport";
import { sourceIds, type LegalRelationship, type SourceAdapter } from "./types";

const adapters = { bpk, djbc: beacukai, kemendag, ditjen_pp: ditjenPp };
const inverseRelationships: Partial<Record<LegalRelationship["type"], string>> = {
  amended_by: "amends", revoked_by: "revokes", replaced_by: "replaces",
};

const checkpointSchema = z.object({ frontier: progressSchema, topic: z.string().nullable(), development: z.boolean().optional(), productHs: z.string().optional(), since: z.iso.date().optional() });
const cliSchema = z.object({
  source: z.enum(["all", ...sourceIds]).default("all"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  requests: z.coerce.number().int().min(1).max(200).default(120),
  "delay-ms": z.coerce.number().int().min(2000).max(30_000).default(2200),
  "timeout-ms": z.coerce.number().int().min(1000).max(30_000).default(15_000),
  retries: z.coerce.number().int().min(0).max(3).default(2),
  "max-file-mb": z.coerce.number().int().min(1).max(50).default(25),
  downloads: z.coerce.number().int().min(1).max(200).default(20),
  "download-concurrency": z.coerce.number().int().min(1).max(2).default(1),
  "download-timeout-ms": z.coerce.number().int().min(1000).max(60_000).default(30_000),
  "download-retries": z.coerce.number().int().min(0).max(3).default(2),
  "download-redirects": z.coerce.number().int().min(0).max(5).default(3),
  "dry-run": z.boolean().default(false),
  development: z.boolean().default(false),
  manifest: z.string().min(1).optional(),
  topic: z.string().trim().min(2).max(100).regex(/^[\p{L}\p{N} .()/-]+$/u).optional(),
  "registry-permendag": z.string().regex(/^[1-9]\d{0,2}\/20\d{2}$/).optional(),
  resume: z.uuid().optional(),
  "product-hs": z.string().refine((code) => code === "all" || hasProduct(code)).optional(),
  help: z.boolean().default(false),
}).refine((options) => !options.resume || (!options["dry-run"] && options.source !== "all" && !options.topic && !options["product-hs"]),
  "Resume requires one source and uses the saved topic")
  .refine((options) => options.limit <= 20 || (options.source === "ditjen_pp" && options["dry-run"]),
    "Only Ditjen PP discovery supports more than 20 candidates")
  .refine((options) => !options["product-hs"] || (options.source === "ditjen_pp" && !options.topic &&
    (options["product-hs"] !== "all" || options["dry-run"])), "Product discovery requires Ditjen PP and its own search topics")
  .refine((options) => !options["registry-permendag"] || (options.source === "ditjen_pp" &&
    (options.development || options["dry-run"]) && !options.topic && !options["product-hs"] && !options.resume),
    "A registry instrument requires an explicit Ditjen PP development or dry run")
  .refine((options) => !options.development || (options.source === "ditjen_pp" && !options["dry-run"] &&
    options["delay-ms"] >= 2200 && options["download-concurrency"] === 1),
    "Development writes require Ditjen PP, one download at a time and at least 2200 ms between requests");

type WorkerOptions = z.infer<typeof cliSchema>;
type WorkerEvent = (event: Record<string, unknown>) => void;
type RegulationClient = ReturnType<typeof createRegulationClient>;
type Run = Awaited<ReturnType<typeof openRun>>;
type RunCounters = Pick<Run, "documents_discovered" | "documents_downloaded" | "documents_updated" | "documents_skipped" | "documents_failed">;

export function parseRegulationArgs(args: string[]) {
  const { values } = parseArgs({ args, options: {
    source: { type: "string" }, limit: { type: "string" }, requests: { type: "string" },
    "delay-ms": { type: "string" }, "timeout-ms": { type: "string" }, retries: { type: "string" },
    "dry-run": { type: "boolean" }, development: { type: "boolean" }, manifest: { type: "string" }, topic: { type: "string" }, "product-hs": { type: "string" }, resume: { type: "string" }, help: { type: "boolean" },
    "max-file-mb": { type: "string" }, downloads: { type: "string" }, "download-concurrency": { type: "string" },
    "registry-permendag": { type: "string" },
    "download-timeout-ms": { type: "string" }, "download-retries": { type: "string" }, "download-redirects": { type: "string" },
  } });
  return cliSchema.parse(values);
}

function initialFrontier(adapter: SourceAdapter, options: WorkerOptions) {
  const instrument = options["registry-permendag"];
  if (!instrument) return initialProgress(adapter, options.topic);
  const [number, year] = instrument.split("/");
  // Exact known instruments can be absent from the public search form results.
  const url = `https://peraturan.go.id/id/permendag-no-${number}-tahun-${year}`;
  return { pending: [{ url, kind: "REGULATION_DETAIL" as const, depth: 0 }], seen: [] };
}

function unwrap<T>(response: { data: T; error: unknown }, code: string): NonNullable<T> {
  if (response.error || response.data == null) throw new CrawlFailure(code);
  return response.data;
}

async function openRun(db: RegulationClient, adapter: SourceAdapter, options: WorkerOptions, discovery?: { frontier: CrawlProgress; since?: string }) {
  if (options.resume) {
    const run = unwrap(await db.from("regulation_ingestion_runs").select().eq("id", options.resume)
      .eq("source_id", adapter.id).maybeSingle(), "resume_run_missing");
    if (run.status === "succeeded" || !run.crawl_checkpoint) throw new CrawlFailure("resume_not_available");
    return run;
  }
  return unwrap(await db.from("regulation_ingestion_runs").insert({
    source_id: adapter.id,
    crawl_checkpoint: { frontier: discovery?.frontier ?? initialFrontier(adapter, options), since: discovery?.since, topic: options.topic ?? null, development: options.development, productHs: options["product-hs"] },
  }).select().single(), "run_creation_failed");
}

function digest(value: string | Buffer) {
  return createHash("sha256").update(value).digest("hex");
}

async function storeCandidate(db: RegulationClient, adapter: SourceAdapter, candidate: CrawlCandidate,
  download: ReturnType<typeof createDocumentDownloader>, development: boolean) {
  const repo = createRegulationRepository(db);
  const { document, url, pdfUrl } = candidate;
  let identity: string;
  if (document.category === "legislation") {
    if (!document.authority || !document.type || !document.number || !document.year) {
      throw new CrawlFailure("document_identity_missing");
    }
    identity = legislationIdentity(document.authority, document.type, document.number, document.year);
  } else {
    identity = guidanceIdentity(url);
  }

  const current = unwrap(await db.from("regulation_sources").select("enabled").eq("id", adapter.id).single(),
    "source_lookup_failed");
  if (!current.enabled && !development) throw new CrawlFailure("source_disabled");
  const observedAt = candidate.retrievedAt;
  const normalized = normalizeLegalStatus(document.legalStatus);
  const verification = normalized !== "UNKNOWN" || reportsInapplicable(document.legalStatus) ? jakartaDate(observedAt) : null;
  const observation: LegalObservation = {
    identityKey: identity, legalStatus: document.legalStatus ?? null, effectiveOn: document.effectiveOn ?? null,
  };
  const raw = {
    ...document.raw,
    observation, observed_at: observedAt, source_institution: document.sourceInstitution ?? null,
    related: document.relationships, attachment_urls: candidate.pdfUrls,
    annex_urls: candidate.annexUrls,
    guidance_content: document.guidanceContent ?? null,
  };
  const bound = await db.from("regulation_source_references").select("id,document_id,raw_metadata")
    .eq("source_id", adapter.id).eq("official_url", url).maybeSingle();
  if (bound.error) throw new CrawlFailure("reference_lookup_failed", true);
  const prior = z.record(z.string(), z.json()).parse(bound.data?.raw_metadata ?? {});
  if (bound.data) {
    if (adapter.id === "ditjen_pp" && compareObservations(observation, observationFields(prior, identity))
      .some(({ field }) => field === "legalStatus" || field === "effectiveOn")) {
      throw new CrawlFailure("registry_legal_metadata_conflict");
    }
    const existing = unwrap(await db.from("regulation_documents").select("identity_key")
      .eq("id", bound.data.document_id).single(), "document_lookup_failed");
    if (existing.identity_key !== identity) {
      unwrap(await db.from("regulation_source_references").update({ last_checked_at: observedAt, raw_metadata: {
        ...prior, conflicting_observation: raw,
        identity_conflicts: compareObservations(observation, { ...observation, identityKey: existing.identity_key }),
      } }).eq("id", bound.data.id).select("id").single(), "reference_conflict_write_failed");
      throw new CrawlFailure("document_identity_conflict");
    }
  }
  if (adapter.id === "ditjen_pp") {
    const canonical = await db.from("regulation_documents").select("official_legal_status,effective_on,enacted_on,promulgated_on")
      .eq("identity_key", identity).maybeSingle();
    if (canonical.error) throw new CrawlFailure("document_lookup_failed", true);
    const known = canonical.data;
    if (known && (compareObservations(observation, { identityKey: identity, legalStatus: known.official_legal_status,
      effectiveOn: known.effective_on }).length ||
      (known.enacted_on && document.enactedOn && known.enacted_on !== document.enactedOn) ||
      (known.promulgated_on && document.promulgatedOn && known.promulgated_on !== document.promulgatedOn))) {
      throw new CrawlFailure("registry_legal_metadata_conflict");
    }
  }
  const instrument = await repo.registerDocument({
    identity_key: identity, title: document.title, category: document.category, regulation_type: document.type,
    regulation_number: document.number, regulation_year: document.year, issuing_authority: document.authority,
    subject: document.subject, official_url: url, official_pdf_url: pdfUrl,
    enacted_on: document.enactedOn, promulgated_on: document.promulgatedOn, effective_on: document.effectiveOn,
    expires_on: document.expiresOn, status_verified_on: verification,
    official_legal_status: document.legalStatus, raw_metadata: document.raw,
  });
  const externalId = adapter.id === "bpk" ? /^\/details\/(\d+)(?:\/|$)/i.exec(new URL(url).pathname)?.[1] : undefined;
  const reference = await repo.attachSource({
    document_id: instrument.id, source_id: adapter.id, official_url: url,
    official_pdf_url: pdfUrl, external_id: externalId, raw_metadata: raw,
  });
  const facts = await db.from("regulation_status_observations").upsert({
    document_id: instrument.id, source_reference_id: reference.id, observed_at: observedAt,
    reported_status: document.legalStatus ?? null, normalized_status: normalized, verified_on: verification,
    enacted_on: document.enactedOn, promulgated_on: document.promulgatedOn, effective_on: document.effectiveOn,
    expires_on: document.expiresOn, published_on: document.publishedOn, updated_on: document.updatedOn,
    raw_fields: document.raw,
    relationships: document.relationships.map((related) => ({
      ...related, scope: relationshipScope(related),
      href: related.href && approvedUrl(adapter, related.href, url)?.href,
    })),
  }, { onConflict: "source_reference_id,observed_at", ignoreDuplicates: true });
  if (facts.error) throw new CrawlFailure("status_observation_write_failed", true);
  const peers = unwrap(await db.from("regulation_source_references").select("source_id,official_url,raw_metadata")
    .eq("document_id", instrument.id).neq("source_id", adapter.id), "reference_comparison_failed");
  const conflicts = peers.flatMap((peer) => compareObservations(observation, observationFields(peer.raw_metadata, identity))
    .map((conflict) => ({ ...conflict, source: peer.source_id, url: peer.official_url })));
  const possibleIdentityConflicts = [];
  if (document.category === "legislation") {
    const similar = unwrap(await db.from("regulation_documents").select("identity_key,official_url")
      .eq("category", "legislation").eq("title", document.title).neq("id", instrument.id).limit(20),
    "document_comparison_failed");
    possibleIdentityConflicts.push(...similar);
  }
  unwrap(await db.from("regulation_source_references").update({
    last_checked_at: observedAt, official_pdf_url: pdfUrl ?? null,
    raw_metadata: {
      ...raw, observation_conflicts: conflicts, possible_identity_conflicts: possibleIdentityConflicts,
      conflicting_observation: prior.conflicting_observation, identity_conflicts: prior.identity_conflicts,
    },
  }).eq("id", reference.id).select("id").single(), "reference_refresh_failed");
  // Fill legacy identity fields on the first recognized source observation.
  const missingInstrumentFields = instrument.category === "legislation" && !instrument.regulation_type && !instrument.regulation_number;
  if (missingInstrumentFields) {
    unwrap(await db.from("regulation_documents").update({
      title: document.title, regulation_type: document.type, regulation_number: document.number, regulation_year: document.year,
      issuing_authority: document.authority, official_url: document.category === "legislation" ? url : undefined,
    }).eq("id", instrument.id).is("regulation_type", null).is("regulation_number", null).select("id"), "document_identity_refresh_failed");
  }
  const refresh = () => db.from("regulation_documents").update({ last_checked_at: observedAt })
    .eq("id", instrument.id).lte("last_checked_at", observedAt).select("id");
  const refreshed = await refresh();
  unwrap(refreshed.error && (refreshed.status === 0 || refreshed.status >= 500) ? await refresh() : refreshed,
    "document_refresh_failed");

  if (verification) {
    unwrap(await db.from("regulation_documents").update({ status_verified_on: verification })
      .eq("id", instrument.id).or(`status_verified_on.is.null,status_verified_on.lt.${verification}`).select("id"),
    "document_verification_refresh_failed");
  }

  for (const related of document.relationships) {
    const relatedUrl = related.href && approvedUrl(adapter, related.href, url)?.href;
    if (relatedUrl === url) continue;
    let target: { id: string; identity_key: string } | null = null;
    if (relatedUrl) {
      const found = await db.from("regulation_source_references").select("document_id")
        .eq("source_id", adapter.id).eq("official_url", relatedUrl).maybeSingle();
      if (found.error) throw new CrawlFailure("related_document_lookup_failed");
      if (found.data) {
        target = unwrap(await db.from("regulation_documents").select("id,identity_key")
          .eq("id", found.data.document_id).single(), "related_document_lookup_failed");
      }
    }
    if (target?.id === instrument.id) continue;
    const forward = inverseRelationships[related.type];
    if (forward && !target) continue;
    const observedRelationshipOnly = adapter.id === "ditjen_pp" && (!target || related.locator === "Judul");
    await repo.attachRelationship({
      source_document_id: forward ? target!.id : instrument.id,
      target_document_id: forward ? instrument.id : target?.id,
      target_identifier: forward ? identity : target?.identity_key ?? relatedUrl ?? related.identifier,
      relationship_type: forward ?? related.type,
      evidence_url: url, evidence_locator: `${related.locator} — ${related.identifier}`,
      affected_provisions: related.provisions?.length ? JSON.stringify(related.provisions)
        : relationshipScope(related) === "partial" ? "Scope requires provision verification" : null,
      effective_on: forward ? null : document.effectiveOn,
      verification_status: observedRelationshipOnly ? "unverified" : "verified",
      verified_on: observedRelationshipOnly ? null : jakartaDate(observedAt),
    });
  }

  return { documentId: instrument.id, outcome: await download(candidate, instrument.id, reference.id) };
}

export function outsideDiscoveryWindow(document: Pick<CrawlCandidate["document"],
  "updatedOn" | "publishedOn" | "promulgatedOn" | "enactedOn" | "relationships">, since: string) {
  const dates = [document.updatedOn, document.publishedOn, document.promulgatedOn, document.enactedOn];
  return dates.some(Boolean) && !dates.some((date) => date && date >= since) &&
    !document.relationships.some(({ type }) => /amend|revok|replac/.test(type));
}

export async function runRegulations(options: WorkerOptions, report: WorkerEvent, dependencies: {
  db?: RegulationClient;
  network?: NetworkRequest;
  approvedSources?: string;
  discovery?: { frontier: CrawlProgress; since?: string };
} = {}) {
  const approved = new Set(z.array(z.enum(sourceIds)).parse(
    (dependencies.approvedSources ?? process.env.REGULATIONS_APPROVED_SOURCES ?? "").split(",").map((source) => source.trim()).filter(Boolean),
  ));
  const dryRun = options["dry-run"];
  if (!dryRun && !options.development && (options.source === "ditjen_pp" || (options.source === "all" && approved.has("ditjen_pp")))) {
    report({ event: "source_rejected", source: "ditjen_pp", code: "registry_production_disabled" });
    return false;
  }
  const dev = options.development;
  if (dev) approved.add("ditjen_pp");
  if (options.source !== "all" && !approved.has(options.source)) {
    report({ event: "source_rejected", source: options.source, code: "source_not_enabled_or_approved" });
    return false;
  }
  const db = dryRun || !approved.size ? undefined : dependencies.db ?? createRegulationClient();
  const selected = db?.from("regulation_sources").select("id");
  const enabled = selected ? new Set(unwrap(await (dev ? selected.eq("id", "ditjen_pp") : selected.eq("enabled", true)),
    "enabled_sources_unavailable").map(({ id }) => id)) : approved;
  const sources = (options.source === "all" ? sourceIds : [options.source]).filter((id) => approved.has(id) && enabled.has(id));
  if (!sources.length) {
    report(dev ? { event: "source_rejected", source: "ditjen_pp", code: "registry_source_missing" }
      : { event: "source_rejected", code: "no_enabled_sources" });
    return false;
  }

  let successful = true;
  for (const id of sources) {
    let productHs = options["product-hs"];
    const originalAdapter = adapters[id];
    const codes = () => productHs === "all" ? Object.keys(PRODUCTS) : productHs ? [productHs] : [];
    const adapter = productHs
      ? { ...ditjenPp, seeds: productTopics(codes()).slice(0, productHs === "all" ? 48 : undefined).map(ditjenPp.search!) }
      : originalAdapter;
    let download: ReturnType<typeof createDocumentDownloader> | undefined;
    let run: Run | undefined;
    let revision = 0;
    let frontier = initialFrontier(adapter, options);
    let topic = options.topic;
    const counters: RunCounters = {
      documents_discovered: 0, documents_downloaded: 0, documents_updated: 0, documents_skipped: 0, documents_failed: 0,
    };
    const errors: { code: string; url: string }[] = [];
    let attemptedDownloads = 0;
    let quarantined = 0;
    let since = dependencies.discovery?.since;
    const usedTopics = new Set<string>();

    async function checkpoint(status: "running" | "succeeded" | "failed" | "partial" = "running") {
      if (!db || !run) return;
      unwrap(await db.from("regulation_ingestion_runs").update({
        ...counters, checkpoint_revision: revision + 1, status,
        completed_at: status === "running" ? null : new Date().toISOString(),
        crawl_checkpoint: { frontier, topic: topic ?? null, development: options.development, productHs, since }, error_summaries: errors.slice(-20),
      }).eq("id", run.id).eq("checkpoint_revision", revision).select("id").maybeSingle(), "checkpoint_write_failed");
      revision++;
    }

    async function saveProgress(progress: CrawlProgress) {
      frontier = progress;
      await checkpoint();
    }

    try {
      if (db) {
        run = await openRun(db, adapter, options, dependencies.discovery);
        download = createDocumentDownloader(db, {
          maxBytes: options["max-file-mb"] * 1_000_000, maxDownloads: options.downloads, concurrency: options["download-concurrency"],
          timeoutMs: options["download-timeout-ms"], retries: options["download-retries"], redirects: options["download-redirects"],
        }, run.id);
        revision = run.checkpoint_revision;
        const saved = checkpointSchema.parse(run.crawl_checkpoint);
        if (Boolean(saved.development) !== options.development) {
          run = undefined;
          throw new CrawlFailure("registry_development_resume_mismatch");
        }
        frontier = saved.frontier;
        topic = saved.topic ?? undefined;
        since = saved.since;
        productHs = saved.productHs;
        for (const key of Object.keys(counters) as (keyof RunCounters)[]) counters[key] = run[key];
        const previousErrors = z.array(z.object({ code: z.string(), url: z.string() })).safeParse(run.error_summaries);
        if (previousErrors.success) errors.push(...previousErrors.data);
        await checkpoint();
        unwrap(await db.from("regulation_sources").update({ last_attempted_crawl_at: new Date().toISOString() })
          .eq("id", id).select("id").single(), "source_refresh_failed");
      }
      report({ event: "crawl_started", source: id, runId: run?.id, dryRun });

      const result = await crawlSource(adapter, {
        requestLimit: options.requests, documentLimit: options.limit, delayMs: options["delay-ms"],
        timeoutMs: options["timeout-ms"], retries: options.retries, topic, progress: frontier, network: dependencies.network,
        onProgress: saveProgress,
        report: (event) => report({ event: event.code, source: id, ...event }),
        onDocument: async (candidate, kind) => {
          let acceptedTopic: string | undefined;
          if (id === "ditjen_pp") {
            const { document, url, pdfUrls, retrievedAt } = candidate;
            const discoveryHs = codes().filter((code) => productMention([document.title, document.subject, document.description].join(" "), code));
            if (productHs && !discoveryHs.length) return false;
            if (since && kind === "REGULATION_DETAIL" && outsideDiscoveryWindow(document, since)) {
              const known = await db?.from("regulation_source_references").select("id")
                .eq("source_id", id).eq("official_url", url).maybeSingle();
              if (known?.error) throw new CrawlFailure("reference_lookup_failed", true);
              if (!known?.data) return false;
            }
            const snapshot = registrySnapshot(document, pdfUrls);
            report({ event: "candidate", source: id, url, retrievedAt, ...snapshot, ...(productHs && { discoveryHs }),
              mode: dev ? "development" : "discovery",
              sourceOwnerPermission: "unconfirmed", productionAuthorization: "disabled" });
            if (dev) {
              const reviewed = reviewedRegistryOriginal(url, snapshot);
              if (snapshot.status === "quarantined" && !reviewed) throw new CrawlFailure("registry_quarantined");
              if (!topic && !productHs && !options["registry-permendag"] && options.limit <= 5 && !options.resume && !dependencies.discovery) {
                acceptedTopic = snapshot.topics.find((category) => !usedTopics.has(category));
                if (!acceptedTopic) {
                  report({ event: "registry_candidate_skipped", url, code: "registry_topic_coverage" });
                  return false;
                }
              }
              if (attemptedDownloads >= options.downloads) throw new CrawlFailure("download_limit", true);
              attemptedDownloads++;
              const timeoutMs = options["download-timeout-ms"];
              const original = await candidate.fetchPdf(pdfUrls[0], url, {
                maxBytes: options["max-file-mb"] * 1_000_000, timeoutMs, retries: options["download-retries"], redirects: 0,
              });
              if (original.finalUrl.href !== pdfUrls[0]) throw new CrawlFailure("registry_pdf_url_changed");
              const sha256 = digest(original.body);
              if (reviewed && sha256 !== reviewed.sha256) throw new CrawlFailure("registry_quarantined");
              await validatePdf(original.body, timeoutMs, (text) => verifyRegistryPdfHeading(text, document));
              candidate = {
                ...candidate, fetchPdf: async () => original, validatedOriginalSha256: sha256,
                document: { ...document, title: reviewed?.title ?? document.title, raw: { ...document.raw,
                  ingestion_mode: "development", validated_pdf_sha256: sha256,
                  validated_metadata_sha256: snapshot.metadataSha256,
                  ...(reviewed && { registry_reported_title: document.title, registry_review_issuer: reviewed.issuerUrl }),
                } },
              };
              report({ event: "registry_pdf_validated", url, pdfUrl: pdfUrls[0], sha256, bytes: original.body.length });
            }
          } else report({ event: "candidate", source: id, url: candidate.url, title: candidate.document.title.slice(0, 240),
            category: candidate.document.category, pdfUrls: candidate.pdfUrls, annexUrls: candidate.annexUrls, related: candidate.document.relationships.length });
          if (db && download) {
            const { outcome, documentId } = await storeCandidate(db, adapter, candidate, download, dev).catch((error: unknown) => {
              if (error instanceof CrawlFailure) throw error;
              throw new CrawlFailure("document_persistence_failed", true);
            });
            if (dev) report({ event: "registry_document_stored", url: candidate.url, documentId, outcome });
            if (outcome === "skipped" || outcome === "unchanged") counters.documents_skipped++;
            else {
              counters.documents_downloaded++;
              if (outcome === "updated") counters.documents_updated++;
            }
          }
          if (acceptedTopic) usedTopics.add(acceptedTopic);
          counters.documents_discovered++;
        },
        onFailure: async ({ url, code, kind }) => {
          if (kind === "REGULATION_DETAIL" || kind === "RELATED_REGULATION" || kind === "GUIDANCE_PAGE") counters.documents_failed++;
          errors.push({ code, url });
          const needsRegistryReview = Boolean(dev) && /^(registry_|invalid_pdf_|pdf_parser_|unexpected_pdf_|body_too_large)/.test(code);
          if (needsRegistryReview) {
            quarantined++;
            report({ event: "registry_quarantined", url, code });
          }
          if (db && run) {
            if (/^(?:http_\d+|request_timeout|network_error|layout_unrecognized)$/.test(code)) {
              const latest = await db.from("regulation_source_references").update({ last_checked_at: new Date().toISOString() })
                .eq("source_id", id).eq("official_url", url);
              if (latest.error) throw new CrawlFailure("source_check_timestamp_write_failed");
            }
            const recorded = await db.from("regulation_processing_failures").upsert({
              failure_key: digest(`${run.id}\n${url}\n${code}`), run_id: run.id, error_code: code,
              stage: /^(storage_|stored_object_)/.test(code) ? "storage" : /pdf|download|body_too_large/.test(code) ? "download" : "discovery", summary: code,
              needs_manual_review: needsRegistryReview || /identity_missing|layout_unrecognized|body_too_large|quota|stored_object_mismatch|pdf_parser_rejected/.test(code),
            }, { onConflict: "failure_key", ignoreDuplicates: true });
            if (recorded.error) throw new CrawlFailure("failure_record_write_failed");
          }
        },
      });
      frontier = result.progress;
      const bounded = ["request_limit", "document_limit", "download_limit"].includes(result.stopReason ?? "");
      const ok = result.failed === quarantined && (!dev || dependencies.discovery || counters.documents_discovered > 0) &&
        (!result.stopReason || bounded);
      if (!ok && result.stopReason) errors.push({ code: result.stopReason, url: adapter.seeds[0] });
      if (!ok) successful = false;
      await checkpoint(ok && frontier.pending.length === 0 ? "succeeded" : "partial");
      if (db) {
        unwrap(await db.from("regulation_sources").update({
          health: ok ? "healthy" : result.stopReason === "source_access_denied" ? "blocked" : "degraded",
          ...(ok ? { last_successful_crawl_at: new Date().toISOString() } : {}),
        }).eq("id", id).select("id").single(), "source_refresh_failed");
      }
      report({ event: "crawl_finished", source: id, runId: run?.id, dryRun, candidates: result.candidates,
        requests: result.requests, failed: result.failed, ...(dev && { quarantined }), pending: frontier.pending.length, stopReason: result.stopReason, ...counters });
    } catch (error) {
      successful = false;
      const code = error instanceof CrawlFailure ? error.code : "source_run_failed";
      errors.push({ code, url: adapter.seeds[0] });
      try {
        await checkpoint("failed");
      } catch {
        report({ event: "checkpoint_failed", source: id, runId: run?.id });
      }
      report({ event: "crawl_failed", source: id, runId: run?.id, code });
    }
  }
  return successful;
}
