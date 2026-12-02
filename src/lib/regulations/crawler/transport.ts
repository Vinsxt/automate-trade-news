import { lookup } from "node:dns";
import { get, type RequestOptions } from "node:https";
import { BlockList, isIP, type TcpNetConnectOpts } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { RobotsTxtFile } from "crawlee";
import { approvedUrl } from "./filters";
import type { SourceAdapter } from "./types";

export const userAgent = "TradeRegulationsCrawler/1.0 (+https://github.com/Vinsxt/automate-trade-news)";
const robotAgent = "TradeRegulationsCrawler";
const redirectCodes = new Set([301, 302, 303, 307, 308]);

const invalidIp = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) invalidIp.addSubnet(address, prefix);
for (const [address, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) invalidIp.addSubnet(address, prefix, "ipv6");
const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !invalidIp.check(address);
  return family === 6 && globalIpv6.check(address, "ipv6") && !invalidIp.check(address, "ipv6");
}

export class CrawlFailure extends Error {
  constructor(readonly code: string, readonly retryable = false) {
    super(code);
  }
}

export type NetworkResponse = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
};

export type ConditionalHeaders = { "if-none-match"?: string; "if-modified-since"?: string };
export type NetworkRequest = (url: URL, timeoutMs: number, maxBytes: number, conditional?: ConditionalHeaders) => Promise<NetworkResponse>;
export type DownloadPolicy = { maxBytes: number; timeoutMs: number; retries: number; redirects: number };
export const defaultDownloadPolicy: DownloadPolicy = { maxBytes: 25_000_000, timeoutMs: 30_000, retries: 2, redirects: 3 };
export type DownloadValidators = { finalUrl: string; etag: string | null; lastModified: string | null };

function requestNative(url: URL, timeoutMs: number, maxBytes: number, conditional?: ConditionalHeaders): Promise<NetworkResponse> {
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const options: RequestOptions & Pick<TcpNetConnectOpts, "autoSelectFamily"> = {
      agent: false,
      autoSelectFamily: false,
      signal,
      headers: { "user-agent": userAgent, "accept-encoding": "identity", accept: "*/*", ...conditional },
      lookup(host, _options, callback) {
        lookup(host, { all: true }, (error, addresses) => {
          if (error) return callback(error, "", 0);
          if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
            return callback(Object.assign(new Error("dns_address_denied"), { code: "DNS_ADDRESS_DENIED" }), "", 0);
          }
          const selected = addresses.find(({ family }) => family === 4) ?? addresses[0];
          callback(null, selected.address, selected.family);
        });
      },
    };
    const request = get(url, options, (response) => {
      const status = response.statusCode ?? 0;
      if (status !== 200) {
        response.destroy();
        resolve({ status, headers: response.headers, body: Buffer.alloc(0) });
        return;
      }
      if (Number(response.headers["content-length"]) > maxBytes) {
        response.destroy();
        reject(new CrawlFailure("body_too_large"));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          response.destroy();
          reject(new CrawlFailure("body_too_large"));
        } else {
          chunks.push(chunk);
        }
      });
      response.on("end", () => resolve({ status, headers: response.headers, body: Buffer.concat(chunks, size) }));
      response.on("error", () => reject(new CrawlFailure(signal.aborted ? "timeout" : "connection_failed", true)));
    });
    request.on("error", (error: NodeJS.ErrnoException) => {
      const denied = error.code === "DNS_ADDRESS_DENIED";
      reject(new CrawlFailure(denied ? "dns_address_denied" : signal.aborted ? "timeout" : "connection_failed", !denied));
    });
  });
}

export type CrawlLimits = { requestLimit: number; delayMs: number; timeoutMs: number; retries: number };

function retryAfter(value: string | string[] | undefined) {
  const input = Array.isArray(value) ? value[0] : value;
  if (!input) return undefined;
  if (/^\d+$/.test(input)) return Number(input) * 1000;
  const date = Date.parse(input);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

export function createTransport(adapter: SourceAdapter, limits: CrawlLimits, network: NetworkRequest = requestNative) {
  const robotsCache = new Map<string, Promise<RobotsTxtFile>>();
  let attempts = 0;
  let resumeAt = 0;
  let lastStarted = 0;
  let delayMs = limits.delayMs;
  let stopReason: string | undefined;
  let requestStarts = Promise.resolve();

  function stop(code: string): never {
    stopReason = code;
    throw new CrawlFailure(code);
  }

  async function request(url: URL, maxBytes: number, timeoutMs: number, conditional?: ConditionalHeaders) {
    const ready = requestStarts.then(async () => {
      while (!stopReason) {
        const delay = Math.max(lastStarted + delayMs, resumeAt) - Date.now();
        if (delay <= 0) break;
        await sleep(delay);
      }
      if (stopReason) throw new CrawlFailure(stopReason);
      if (attempts >= limits.requestLimit) stop("request_limit");
      attempts++;
      lastStarted = Date.now();
    });
    requestStarts = ready.catch(() => {});
    await ready;
    const result = await network(url, timeoutMs, maxBytes, conditional);
    if (result.body.length > maxBytes) throw new CrawlFailure("body_too_large");

    if (result.status === 401 || result.status === 403 || result.headers["cf-mitigated"] === "challenge") {
      stop("source_access_denied");
    }
    if (result.status === 429 || result.status === 503) {
      const wait = retryAfter(result.headers["retry-after"]) ?? (result.status === 429 ? 2000 : 0);
      if (wait > 30_000) stop("retry_after_suspend");
      resumeAt = Math.max(resumeAt, Date.now() + wait);
    }
    if (result.status === 429 || result.status >= 500) throw new CrawlFailure(`http_${result.status}`, true);

    return result;
  }

  async function withRetry<T>(work: () => Promise<T>, retries = limits.retries) {
    for (let retry = 0; ; retry++) {
      try { return await work(); } catch (error) {
        if (!(error instanceof CrawlFailure) || !error.retryable || retry >= retries) throw error;
      }
    }
  }

  async function follow(url: URL, purpose: "page" | "pdf" | "robots", maxBytes: number,
    policy?: DownloadPolicy, validators?: DownloadValidators) {
    let current = url;
    const maximumRedirects = policy?.redirects ?? 3;
    for (let redirects = 0; redirects <= maximumRedirects; redirects++) {
      if (purpose !== "robots" && !(await robots(current)).isAllowed(current.href, robotAgent)) {
        throw new CrawlFailure("robots_disallowed");
      }
      const conditional: ConditionalHeaders = {};
      if (validators?.finalUrl === current.href) {
        if (validators.etag && /^(?:W\/)?"[^"\r\n]{0,512}"$/.test(validators.etag)) conditional["if-none-match"] = validators.etag;
        if (validators.lastModified && Number.isFinite(Date.parse(validators.lastModified))) {
          conditional["if-modified-since"] = new Date(validators.lastModified).toUTCString();
        }
      }
      const result = await request(current, maxBytes, policy?.timeoutMs ?? limits.timeoutMs, conditional);
      if (!redirectCodes.has(result.status)) return { ...result, finalUrl: current, conditional: Object.keys(conditional).length > 0 };
      const location = result.headers.location;
      const next = typeof location === "string" && approvedUrl(adapter, location, current.href, purpose);
      if (!next || current.href === next.href || redirects === maximumRedirects) throw new CrawlFailure("redirect_rejected");
      current = next;
    }
    throw new CrawlFailure("redirect_rejected");
  }

  function robots(url: URL) {
    const cached = robotsCache.get(url.origin);
    if (cached) return cached;
    const loading = (async () => {
      const endpoint = new URL("/robots.txt", url);
      try {
        const result = await withRetry(() => follow(endpoint, "robots", 512_000));
        if (result.status === 404 || result.status === 410) return RobotsTxtFile.from(endpoint.href, "");
        const content = result.body.toString("utf8");
        const mime = String(result.headers["content-type"] ?? "").toLowerCase();
        if (result.status !== 200 || mime.includes("html") || /^\s*</.test(content)) stop("robots_unavailable");
        for (const match of content.matchAll(/^\s*crawl-delay:\s*(\d+(?:\.\d+)?)/gim)) {
          const interval = Number(match[1]) * 1000;
          if (interval > 30_000) stop("robots_delay_suspend");
          delayMs = Math.max(delayMs, interval);
        }
        return RobotsTxtFile.from(endpoint.href, content);
      } catch (error) {
        if (stopReason) throw error;
        stop("robots_unavailable");
      }
    })();
    robotsCache.set(url.origin, loading);
    return loading;
  }

  function checkHtmlBlock(response: NetworkResponse) {
    const title = /<title[^>]*>([^<]{1,160})<\/title>/i.exec(response.body.subarray(0, 8192).toString("utf8"))?.[1];
    if (title && /request rejected|access denied|attention required|just a moment|captcha/i.test(title)) {
      stop("source_access_denied");
    }
  }

  async function page(input: string | URL) {
    const url = approvedUrl(adapter, String(input));
    if (!url) throw new CrawlFailure("url_rejected");
    const result = await follow(url, "page", 8_000_000);
    if (result.status !== 200) throw new CrawlFailure(`http_${result.status}`);
    checkHtmlBlock(result);
    if (!/^(?:text\/html|application\/xhtml\+xml)\b/i.test(String(result.headers["content-type"]))) {
      throw new CrawlFailure("unexpected_page_type");
    }
    return result;
  }

  async function downloadPdf(input: string, base: string, policy = defaultDownloadPolicy, validators?: DownloadValidators) {
    const url = approvedUrl(adapter, input, base, "pdf");
    if (!url) throw new CrawlFailure("download_url_rejected");
    const result = await withRetry(() => follow(url, "pdf", policy.maxBytes, policy, validators), policy.retries);
    if (result.status === 304 && result.conditional) return result;
    if (result.status !== 200) throw new CrawlFailure(`http_${result.status}`);
    checkHtmlBlock(result);
    const mime = String(result.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (!["application/pdf", "application/octet-stream"].includes(mime) ||
        result.body.subarray(0, 5).toString("latin1") !== "%PDF-") throw new CrawlFailure("unexpected_pdf_type");
    return result;
  }

  return { robots, page, downloadPdf, attempts: () => attempts, stopped: () => stopReason };
}
