import { Readable } from "node:stream";
import {
  CheerioCrawler, Configuration, LogLevel, MemoryStorage, NonRetryableError, RequestQueue, RobotsTxtFile, log,
  type BaseHttpClient, type CheerioCrawlerOptions, type HttpRequest, type HttpResponse, type ResponseTypes,
} from "crawlee";
import { z } from "zod";
import { approvedUrl, isRelevant } from "./filters";
import { CrawlFailure, createTransport, userAgent, type CrawlLimits, type NetworkRequest } from "./transport";
import type { DiscoveredDocument, SourceAdapter } from "./types";

const requestKind = z.enum(["LISTING", "SEARCH_RESULTS", "REGULATION_DETAIL", "GUIDANCE_PAGE", "RELATED_REGULATION"]);
const jobSchema = z.object({ url: z.string().max(2048), kind: requestKind, depth: z.int().min(0).max(4) });
export const progressSchema = z.object({
  pending: z.array(jobSchema).max(400),
  seen: z.array(z.string().max(2048)).max(2000),
});
export type CrawlProgress = z.infer<typeof progressSchema>;
type CrawlJob = z.infer<typeof jobSchema>;

export type CrawlCandidate = {
  url: string;
  retrievedAt: string;
  document: DiscoveredDocument;
  pdfUrl?: string;
  pdfUrls: string[];
  annexUrls: string[];
  validatedOriginalSha256?: string;
  fetchPdf: ReturnType<typeof createTransport>["downloadPdf"];
  html?: { requestedUrl: string; finalUrl: URL; body: Buffer; status: number; headers: Record<string, string | string[] | undefined> };
};
export type CrawlEvent = (details: { url: string; code: string; kind: CrawlJob["kind"]; retries?: number }) => void;

class PolicyCrawler extends CheerioCrawler {
  constructor(options: CheerioCrawlerOptions, configuration: Configuration,
    private readonly loadRobots: (url: URL) => Promise<RobotsTxtFile>) {
    super(options, configuration);
  }

  protected override async getRobotsTxtFileForUrl(url: string) {
    try {
      return await this.loadRobots(new URL(url));
    } catch {
      // Crawlee's default robots loader fails open. This one denies retrieval if it cannot verify access.
      return RobotsTxtFile.from(url, "User-agent: *\nDisallow: /");
    }
  }
}

function requestKey(adapter: SourceAdapter, url: URL) {
  const id = adapter.id === "bpk" ? /^\/details\/(\d+)(?:\/|$)/i.exec(url.pathname)?.[1] : undefined;
  return id ? `bpk:detail:${id}` : url.href.replace(/\/(?=\?|$)/, "");
}

function normalizedJob(adapter: SourceAdapter, job: CrawlJob, base?: string) {
  const url = approvedUrl(adapter, job.url, base);
  if (!url) return undefined;
  const actual = adapter.classify(url)!;
  const kind = job.kind === "RELATED_REGULATION" && actual === "REGULATION_DETAIL" ? job.kind : actual;
  return { key: requestKey(adapter, url), job: { ...job, url: url.href, kind } };
}

export function initialProgress(adapter: SourceAdapter, topic?: string): CrawlProgress {
  const urls = topic && adapter.search ? [adapter.search(topic), ...adapter.seeds.filter((seed) =>
    adapter.classify(new URL(seed)) === "REGULATION_DETAIL")] : adapter.seeds;
  return {
    pending: urls.flatMap((seed) => {
      const url = approvedUrl(adapter, seed);
      return url ? [{ url: url.href, kind: adapter.classify(url)!, depth: 0 }] : [];
    }),
    seen: [],
  };
}

function failureCode(error: unknown) {
  return error instanceof CrawlFailure || error instanceof NonRetryableError ? error.message : "page_processing_failed";
}

function matchesTopic(document: DiscoveredDocument, topic?: string) {
  if (!topic) return true;
  const text = [document.title, document.subject, document.description, document.guidance, document.number]
    .filter(Boolean).join(" ").toLowerCase();
  return topic.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export async function crawlSource(adapter: SourceAdapter, options: CrawlLimits & {
  documentLimit: number;
  topic?: string;
  progress?: CrawlProgress;
  network?: NetworkRequest;
  onDocument(candidate: CrawlCandidate, kind: CrawlJob["kind"]): Promise<void | false>;
  onFailure?(event: Parameters<CrawlEvent>[0]): Promise<void>;
  onProgress?(progress: CrawlProgress): Promise<void>;
  report?: CrawlEvent;
}) {
  const transport = createTransport(adapter, options, options.network);
  const initial = options.progress ?? initialProgress(adapter, options.topic);
  const pending = new Map<string, CrawlJob>();
  const seen = new Set(initial.seen);
  const candidates = new Set<string>();
  let failed = 0;
  let stopReason: string | undefined;
  let rawPage: Awaited<ReturnType<typeof transport.page>> | undefined;

  const configuration = new Configuration({
    storageClient: new MemoryStorage({ persistStorage: false, writeMetadata: false }),
    persistStorage: false,
    logLevel: LogLevel.OFF,
    systemInfoV2: false,
  });
  const queue = await RequestQueue.open(`regulations-${adapter.id}`, { config: configuration });

  async function enqueue(job: CrawlJob, base?: string) {
    if (job.depth > 4 || pending.size >= 400 || pending.size + seen.size >= 2000) return;
    const next = normalizedJob(adapter, job, base);
    if (!next || pending.has(next.key) || seen.has(next.key)) return;
    await queue.addRequest({ url: next.job.url, uniqueKey: next.key, userData: next.job });
    pending.set(next.key, next.job);
  }

  function progress(): CrawlProgress {
    return { pending: [...pending.values()], seen: [...seen] };
  }

  async function finish(job: CrawlJob) {
    const normalized = normalizedJob(adapter, job);
    if (normalized) {
      pending.delete(normalized.key);
      seen.add(normalized.key);
    }
    await options.onProgress?.(progress());
  }

  async function fetchPage<T extends keyof ResponseTypes>(request: HttpRequest<T>) {
    try {
      rawPage = await transport.page(request.url);
      return {
        url: rawPage.finalUrl.href, headers: rawPage.headers, statusCode: rawPage.status,
        complete: true, redirectUrls: [], trailers: {}, request,
      };
    } catch (error) {
      if (error instanceof CrawlFailure && !error.retryable) throw new NonRetryableError(error.code);
      throw error;
    }
  }

  const httpClient: BaseHttpClient = {
    async sendRequest<T extends keyof ResponseTypes>(request: HttpRequest<T>): Promise<HttpResponse<T>> {
      const response = await fetchPage(request);
      const buffer = rawPage!.body;
      const text = buffer.toString("utf8");
      const parsed = request.responseType === "buffer" ? buffer : request.responseType === "json" ? JSON.parse(text) : text;
      return { ...response, body: parsed };
    },
    async stream(request) {
      const response = await fetchPage(request);
      const body = rawPage!.body;
      return {
        ...response,
        stream: Readable.from([body]),
        downloadProgress: { percent: 1, transferred: body.length, total: body.length },
        uploadProgress: { percent: 1, transferred: 0 },
      };
    },
  };

  async function fail(job: CrawlJob, code: string, retries?: number, preserve = false) {
    const suspended = transport.stopped() ?? (code === "download_limit" ? code : undefined);
    const event = { url: job.url, code: suspended ?? code, kind: job.kind, retries };
    options.report?.(event);
    if (suspended) {
      stopReason = suspended;
      crawler.stop();
      return;
    }
    await options.onFailure?.(event);
    failed++;
    if (preserve) await options.onProgress?.(progress());
    else await finish(job);
  }

  const crawler = new PolicyCrawler({
    requestQueue: queue,
    log: log.child({ level: LogLevel.OFF }),
    httpClient,
    ignoreSslErrors: false,
    respectRobotsTxtFile: { userAgent: userAgent.split("/")[0] },
    useSessionPool: false,
    retryOnBlocked: false,
    maxConcurrency: 1,
    maxRequestRetries: options.retries,
    maxRequestsPerCrawl: options.requestLimit,
    navigationTimeoutSecs: (options.timeoutMs + 31_000) / 1000 * 4,
    requestHandlerTimeoutSecs: options.requestLimit * 63 + 180,
    onSkippedRequest: async ({ url, reason }) => {
      const approved = approvedUrl(adapter, url);
      const job = approved && pending.get(requestKey(adapter, approved));
      if (job) await fail(job, reason === "robotsTxt" ? "robots_disallowed" : "page_skipped");
    },
    errorHandler: async ({ request }, error) => {
      const job = jobSchema.parse(request.userData);
      options.report?.({ url: job.url, kind: job.kind, code: failureCode(error), retries: request.retryCount + 1 });
    },
    failedRequestHandler: async ({ request }, error) => {
      await fail(jobSchema.parse(request.userData), failureCode(error), request.retryCount,
        error instanceof CrawlFailure && error.retryable);
    },
    requestHandler: async ({ request, $ }) => {
      const job = jobSchema.parse(request.userData);
      const response = rawPage!;
      rawPage = undefined;
      const landed = normalizedJob(adapter, { ...job, url: response.finalUrl.href });
      if (!landed || (landed.key !== request.uniqueKey && seen.has(landed.key))) {
        await finish(job);
        return;
      }
      const { links, document } = adapter.inspect($, response.finalUrl, landed.job.kind);
      options.report?.({ url: landed.job.url, kind: landed.job.kind, code: "page_read" });
      const related = landed.job.kind === "RELATED_REGULATION";
      const relevant = document && adapter.categories.includes(document.category) &&
        isRelevant(document, related) && (related || matchesTopic(document, options.topic));

      const listingYear = (title?: string) => Number(/\btahun\s+(\d{4})\b/i.exec(title ?? "")?.[1] ?? 0);
      const discovered = links.filter((link) => link.kind === "REGULATION_DETAIL")
        .sort((a, b) => listingYear(b.title) - listingYear(a.title));
      for (const link of [...links.filter((item) => item.kind !== "REGULATION_DETAIL"), ...discovered]) {
        if (link.kind === "RELATED_REGULATION" && !relevant) continue;
        await enqueue({ url: link.href, kind: link.kind, depth: job.depth + 1 }, landed.job.url);
      }

      const identity = document && adapter.candidateKey?.(document) || landed.key;
      if (document && relevant && !candidates.has(identity)) {
        const pdfUrls = [...new Set(document.pdfLinks.flatMap((href) => approvedUrl(adapter, href, landed.job.url, "pdf")?.href ?? []))];
        const [pdfUrl] = pdfUrls;
        const annexUrls = [...new Set((document.annexLinks ?? []).flatMap((href) =>
          approvedUrl(adapter, href, landed.job.url, "pdf")?.href ?? []))];
        const candidate: CrawlCandidate = {
          url: landed.job.url, retrievedAt: new Date().toISOString(), document, pdfUrl, pdfUrls, annexUrls,
          fetchPdf: transport.downloadPdf,
          html: document.category === "legislation" ? undefined : { ...response, requestedUrl: job.url },
        };
        try {
          if (await options.onDocument(candidate, job.kind) === false) {
            await finish(job);
            return;
          }
        } catch (error) {
          if (!(error instanceof CrawlFailure)) throw error;
          await fail(job, error.code, undefined, error.retryable);
          return;
        }
        candidates.add(identity);
      } else if (!document && ["REGULATION_DETAIL", "RELATED_REGULATION", "GUIDANCE_PAGE"].includes(landed.job.kind)) {
        await fail(job, "document_layout_unrecognized");
        return;
      }
      if (landed.key !== request.uniqueKey && (pending.has(landed.key) || pending.size + seen.size < 2000)) {
        seen.add(landed.key);
        pending.delete(landed.key);
      }
      await finish(job);
      if (candidates.size >= options.documentLimit) {
        stopReason = "document_limit";
        crawler.stop();
      }
    },
  }, configuration, transport.robots);

  for (const job of initial.pending) await enqueue(job);
  await options.onProgress?.(progress());
  await crawler.run();
  return { progress: progress(), candidates: candidates.size, requests: transport.attempts(), failed, stopReason: stopReason ?? transport.stopped() };
}
