import { z } from "zod";
import type { CrawlCandidate } from "../crawler";
import { CrawlFailure, type DownloadPolicy, type NetworkResponse } from "../crawler/transport";
import { createRegulationClient, createRegulationRepository, originalObjectPath, RegulationStorageError, sha256 } from "../repository";
import type { RegulationDatabase } from "../database.types";
import { validatePdf } from "./pdf";

type Db = ReturnType<typeof createRegulationClient>;
type Table = RegulationDatabase["public"]["Tables"]["regulation_download_receipts"];
type DownloadKey = Pick<Table["Row"], "source_reference_id" | "source_url" | "document_id">;
export type DownloadLimits = DownloadPolicy & { maxDownloads: number; concurrency: number };

const receiptSchema = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.number().int().min(1).max(50_000_000),
  mimeType: z.enum(["application/pdf", "text/html"]),
  finalUrl: z.url({ protocol: /^https$/ }),
  filename: z.string().nullable(),
  institution: z.string().nullable(),
  retrievedAt: z.iso.datetime(),
  etag: z.string().nullable(),
  lastModified: z.string().nullable(),
  contentType: z.string().nullable(),
  status: z.literal(200),
});
type Receipt = z.infer<typeof receiptSchema>;
type Outcome = "downloaded" | "updated" | "unchanged";
type Original = NetworkResponse & { finalUrl: URL };

export function pendingOriginalPath(documentId: string, pending: unknown) {
  const parsed = receiptSchema.safeParse(pending);
  if (parsed.success) return originalObjectPath(documentId, parsed.data.sha256, parsed.data.mimeType);
}

function header(headers: NetworkResponse["headers"], label: string) {
  const value = headers[label];
  return typeof value === "string" && /^[\x20-\x7e]{1,1024}$/.test(value) ? value.trim() : null;
}

function filename(result: Original) {
  const disposition = header(result.headers, "content-disposition");
  const encoded = disposition && /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plain = disposition && /(?:^|;)\s*filename=(?:"([^"]+)"|([^;]+))/i.exec(disposition);
  const pathPart = result.finalUrl.pathname.split("/").at(-1);
  try {
    const name = (encoded ? decodeURIComponent(encoded) : plain?.[1] ?? plain?.[2] ??
      (pathPart && /\.(pdf|html?)$/i.test(pathPart) ? decodeURIComponent(pathPart) : "")).trim();
    return name && name.length <= 255 && !/[\\/\u0000-\u001f\u007f]/.test(name) ? name : null;
  } catch {
    return null;
  }
}

function receipt(result: Original, mime: Receipt["mimeType"], institution: string | undefined, retrievedAt: string): Receipt {
  const modified = header(result.headers, "last-modified");
  return {
    sha256: sha256(result.body), size: result.body.length, mimeType: mime, finalUrl: result.finalUrl.href,
    filename: filename(result), institution: institution ?? null, retrievedAt,
    etag: header(result.headers, "etag"), lastModified: modified && Number.isFinite(Date.parse(modified)) ? modified : null,
    contentType: header(result.headers, "content-type"), status: 200,
  };
}

function safeFailure(error: unknown) {
  if (error instanceof CrawlFailure) return error;
  if (error instanceof RegulationStorageError) return new CrawlFailure(error.code, error.retryable);
  return new CrawlFailure("download_persistence_failed", true);
}

function result<T>(payload: { data: T; error: unknown }): T {
  if (payload.error) throw new CrawlFailure("download_receipt_write_failed", true);
  return payload.data;
}

export function downloadRepository(db: Db) {
  const originals = createRegulationRepository(db);
  const table = () => db.from("regulation_download_receipts");
  async function patch(key: DownloadKey, row: Table["Update"], stage?: Receipt) {
    let query = table().update(row).eq("source_reference_id", key.source_reference_id).eq("source_url", key.source_url);
    if (stage) query = query.eq("pending_receipt->>sha256", stage.sha256);
    result(await query.select("source_url").single());
  }

  async function commit(key: DownloadKey, staged: Receipt, body: Buffer, runId?: string) {
    if (body.length !== staged.size || sha256(body) !== staged.sha256) throw new CrawlFailure("stored_object_mismatch");
    const version = await originals.storeOriginal({
      documentId: key.document_id, sourceReferenceId: key.source_reference_id, bytes: body,
      mimeType: staged.mimeType, downloadedAt: staged.retrievedAt,
      sourceUpdatedAt: staged.lastModified ? new Date(staged.lastModified).toISOString() : undefined,
    });
    if (await originals.inspectOriginal(version.storage_path, staged.size) !== "present") throw new CrawlFailure("stored_object_unconfirmed", true);
    await patch(key, { version_id: version.id, confirmed_run_id: runId ?? null, state: "stored", pending_receipt: null,
      stored_receipt: staged, checked_at: new Date().toISOString(), last_error: null }, staged);
    return version.id;
  }

  async function recover(key: DownloadKey, pending: unknown, runId?: string) {
    const staged = receiptSchema.safeParse(pending);
    if (!staged.success) return undefined;
    const info = staged.data;
    const path = originalObjectPath(key.document_id, info.sha256, info.mimeType);
    const body = await originals.readOriginalObject(path, info.size, info.sha256);
    if (!body) return undefined;
    return commit(key, info, body, runId);
  }

  return { table, patch, commit, recover, originals };
}

export function createDocumentDownloader(db: Db, limits: DownloadLimits, runId: string) {
  const repo = downloadRepository(db);
  let reserved = 0;

  async function store(key: DownloadKey, mimeType: Receipt["mimeType"], fetch: (previous?: Receipt) => Promise<Original>,
    institution?: string, htmlRetrievedAt?: string, validatedSha256?: string): Promise<Outcome> {
    result(await repo.table().upsert(key, { onConflict: "source_reference_id,source_url", ignoreDuplicates: true }));
    const existing = result(await repo.table().select().eq("source_reference_id", key.source_reference_id).eq("source_url", key.source_url).single());
    if (!existing || existing.document_id !== key.document_id) throw new CrawlFailure("download_identity_conflict");
    try {
      const pending = receiptSchema.safeParse(existing.pending_receipt);
      if (pending.success && (!validatedSha256 || pending.data.sha256 === validatedSha256)) {
        const recovered = await repo.recover(key, pending.data, runId);
        if (recovered) return existing.version_id && existing.version_id !== recovered ? "updated" : "downloaded";
      }
      const last = receiptSchema.safeParse(existing.stored_receipt);
      const previous = last.success && (!validatedSha256 || last.data.sha256 === validatedSha256) ? last.data : undefined;
      if (previous && existing.state === "stored" && existing.confirmed_run_id === runId &&
          await repo.originals.inspectOriginal(originalObjectPath(key.document_id, previous.sha256, previous.mimeType),
            previous.size) === "present") return "unchanged";
      if (reserved >= limits.maxDownloads) throw new CrawlFailure("download_limit", true);
      reserved++;
      let response = await fetch(existing.state === "stored" ? previous : undefined);
      if (response.status === 304) {
        if (previous && existing.version_id && await repo.originals.inspectOriginal(
          originalObjectPath(key.document_id, previous.sha256, previous.mimeType), previous.size) === "present") {
          await repo.patch(key, { confirmed_run_id: runId, checked_at: new Date().toISOString() });
          return "unchanged";
        }
        response = await fetch();
      }
      if (response.status !== 200) throw new CrawlFailure(`download_http_${response.status}`);
      if (response.body.length === 0) throw new CrawlFailure("empty_download");
      if (response.body.length > limits.maxBytes) throw new CrawlFailure("body_too_large");
      if (mimeType === "application/pdf") await validatePdf(response.body, limits.timeoutMs);

      const checked = receipt(response, mimeType, institution, htmlRetrievedAt ?? new Date().toISOString());
      if (validatedSha256 && checked.sha256 !== validatedSha256) throw new CrawlFailure("registry_pdf_changed");
      await repo.patch(key, { state: "pending", pending_receipt: checked, last_error: null, checked_at: new Date().toISOString() });
      const storedVersion = await repo.commit(key, checked, response.body, runId);
      return existing.version_id === storedVersion ? "unchanged" : existing.version_id ? "updated" : "downloaded";
    } catch (error) {
      const failure = safeFailure(error);
      if (failure.code === "download_limit") throw failure;
      await repo.patch(key, { state: "failed", last_error: failure.code, checked_at: new Date().toISOString() }).catch(() => {});
      throw failure;
    }
  }

  return async (candidate: CrawlCandidate, documentId: string, referenceId: string) => {
    const key = (url: string): DownloadKey =>
      ({ document_id: documentId, source_reference_id: referenceId, source_url: url });
    const institution = candidate.document.sourceInstitution;
    const html = candidate.html;
    const jobs = [...new Set([...candidate.pdfUrls, ...candidate.annexUrls])].map((url) => () =>
      store(key(url), "application/pdf", (previous) => candidate.fetchPdf(url, candidate.url, limits, previous), institution, undefined, candidate.validatedOriginalSha256));
    if (html) jobs.push(() => store(key(html.requestedUrl), "text/html", async () => html, institution, candidate.retrievedAt));

    const outcomes: Outcome[] = [];
    for (let start = 0; start < jobs.length; start += limits.concurrency) {
      const batch = await Promise.allSettled(jobs.slice(start, start + limits.concurrency).map((job) => job()));
      for (const job of batch) {
        if (job.status === "rejected") throw job.reason;
        outcomes.push(job.value);
      }
    }
    return outcomes.includes("updated") ? "updated" : outcomes.includes("downloaded") ? "downloaded" :
      outcomes.length ? "unchanged" : "skipped";
  };
}
