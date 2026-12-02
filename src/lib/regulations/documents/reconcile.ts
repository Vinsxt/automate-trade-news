import { createRegulationClient, RegulationStorageError } from "../repository";
import { downloadRepository, pendingOriginalPath } from "./downloader";

const pageSize = 100;

async function collect<T>(page: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const response = await page(offset);
    if (response.error || !response.data) throw new Error("reconciliation_listing_failed");
    rows.push(...response.data);
    if (response.data.length < pageSize) return rows;
  }
}

export async function reconcileRegulationOriginals(
  db = createRegulationClient(),
  report: (event: Record<string, unknown>) => void = () => {},
) {
  const repo = downloadRepository(db);
  const counts = { recovered: 0, awaitingDownload: 0, missing: 0, mismatched: 0, orphaned: 0, failed: 0 };
  const receipts = await collect((offset) => repo.table().select().order("source_reference_id").order("source_url")
    .range(offset, offset + pageSize - 1));
  const knownPaths = new Set<string>();

  for (const row of receipts) {
    const staged = pendingOriginalPath(row.document_id, row.pending_receipt);
    if (staged) knownPaths.add(staged);
    if (row.state === "stored") continue;
    try {
      const version = await repo.recover(row, row.pending_receipt);
      if (version) {
        counts.recovered++;
        report({ event: "original_recovered", versionId: version, sourceReferenceId: row.source_reference_id });
      } else {
        counts.awaitingDownload++;
        report({ event: "original_awaiting_download", sourceReferenceId: row.source_reference_id,
          sourceUrl: row.source_url, code: row.last_error });
      }
    } catch (error) {
      counts.failed++;
      report({ event: "original_recovery_failed", sourceReferenceId: row.source_reference_id, sourceUrl: row.source_url,
        code: error instanceof RegulationStorageError ? error.code : "original_recovery_failed" });
    }
  }

  const versions = await collect((offset) => db.from("regulation_document_versions")
    .select("id,storage_path,byte_size").order("id").range(offset, offset + pageSize - 1));
  for (const version of versions) {
    knownPaths.add(version.storage_path);
    try {
      const state = await repo.originals.inspectOriginal(version.storage_path, version.byte_size);
      if (state === "present") continue;
      const code = state === "missing" ? "stored_object_missing" : "stored_object_mismatch";
      const { error } = await repo.table().update({ state: "failed", last_error: code, checked_at: new Date().toISOString() })
        .eq("version_id", version.id).eq("state", "stored");
      if (error) throw new Error("receipt_reconciliation_failed");
      if (state === "missing") counts.missing++;
      else counts.mismatched++;
      report({ event: code, versionId: version.id, path: version.storage_path });
    } catch {
      counts.failed++;
      report({ event: "original_inspection_failed", versionId: version.id });
    }
  }

  const bucket = db.storage.from("regulations");
  const list = (prefix: string) => collect((offset) => bucket.list(prefix,
    { offset, limit: pageSize, sortBy: { column: "name", order: "asc" } }));
  const directories = await list("originals");
  for (const directory of directories) {
    if (directory.id !== null || !/^[0-9a-f-]{36}$/i.test(directory.name)) continue;
    const prefix = `originals/${directory.name}`;
    for (const object of await list(prefix)) {
      if (!object.id || !/^[0-9a-f]{64}\.(pdf|html)$/.test(object.name)) continue;
      const path = `${prefix}/${object.name}`;
      if (knownPaths.has(path)) continue;
      counts.orphaned++;
      report({ event: "untracked_original_retained", path });
    }
  }

  return counts;
}
