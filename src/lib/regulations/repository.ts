import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { RegulationDatabase } from "./database.types";

const bucketName = "regulations";
const maxArtifactBytes = 50_000_000;
const mimeTypeSchema = z.enum(["application/pdf", "text/html"]);

type Tables = RegulationDatabase["public"]["Tables"];
type Insert<Table extends keyof Tables> = Tables[Table]["Insert"];
type SourceReference = Insert<"regulation_source_references">;
type Relationship = Insert<"regulation_relationships">;
type Chunk = Omit<Insert<"regulation_chunks">, "id" | "content_sha256" | "search_vector">;

export function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function originalObjectPath(documentId: string, hash: string, mimeType: z.infer<typeof mimeTypeSchema>) {
  return `originals/${documentId}/${hash}${mimeType === "application/pdf" ? ".pdf" : ".html"}`;
}

export class RegulationStorageError extends Error {
  constructor(readonly code: string, readonly retryable = true) { super(code); }
}

function normalizeIdentifier(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

function officialUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Expected a public HTTPS regulation URL");
  }
  url.hash = "";
  return url.href;
}

export function legislationIdentity(authority: string, type: string, number: string, year: number) {
  const components = [authority, type, number].map(normalizeIdentifier);
  if (components.some((component) => !component)) throw new Error("Incomplete legislation identity");
  const regulationYear = z.number().int().min(1).max(9999).parse(year);
  return `law:${JSON.stringify([...components, regulationYear])}`;
}

export function guidanceIdentity(url: string) {
  return `guidance:${officialUrl(url)}`;
}

export function createRegulationClient(): SupabaseClient<RegulationDatabase> {
  return createSupabaseAdminClient();
}

function read<T>(result: { data: T; error: unknown }, failure: string): T {
  if (result.error) throw new Error(failure);
  return result.data;
}

function required<T>(row: T, failure: string): NonNullable<T> {
  if (row == null) throw new Error(failure);
  return row;
}

function readRow<T>(result: { data: T; error: unknown }, failure: string): NonNullable<T> {
  return required(read(result, failure), failure);
}

export function createRegulationRepository(db = createRegulationClient()) {
  const bucket = db.storage.from(bucketName);

  async function inspectOriginal(path: string, size: number) {
    const result = await bucket.info(path);
    if (result.error) {
      if (result.error.statusCode === "NoSuchKey" || result.error.statusCode === "NotFound" ||
          result.error.statusCode === "404" || (result.error.status === 404 && !result.error.statusCode)) return "missing" as const;
      throw new RegulationStorageError("storage_inspection_failed");
    }
    return result.data.size === size ? "present" as const : "mismatch" as const;
  }

  async function putArtifact(path: string, bytes: Buffer, hash: string, contentType: string) {
    if (bytes.byteLength < 1 || bytes.byteLength > maxArtifactBytes) {
      throw new Error("Regulation artifact size is outside the bucket limit");
    }
    const { error } = await bucket.upload(path, bytes, { contentType, upsert: false });
    if (!error) return;

    // An interrupted attempt may already have written these bytes.
    const stored = await bucket.download(path);
    if (stored.error || !stored.data || stored.data.size !== bytes.byteLength ||
        sha256(Buffer.from(await stored.data.arrayBuffer())) !== hash) {
      const quota = error.status === 413 || error.status === 507 || /quota|sizelimit|entitytoolarge/i.test(error.statusCode ?? "");
      throw new RegulationStorageError(quota ? "storage_quota_or_size_limit" : "storage_upload_failed");
    }
  }

  return {
    inspectOriginal,
    async readOriginalObject(path: string, size: number, hash: string) {
      const state = await inspectOriginal(path, size);
      if (state === "missing") return undefined;
      if (state === "mismatch") throw new RegulationStorageError("stored_object_mismatch", false);
      const fetched = await bucket.download(path);
      if (fetched.error) throw new RegulationStorageError("storage_read_failed");
      const bytes = Buffer.from(await fetched.data.arrayBuffer());
      if (bytes.length !== size || sha256(bytes) !== hash) throw new RegulationStorageError("stored_object_mismatch", false);
      return bytes;
    },
    async registerDocument(document: Insert<"regulation_documents">) {
      const inserted = await db.from("regulation_documents").insert(document).select().single();
      if (inserted.error?.code === "23505") {
        // Concurrent registrations can hit either unique index for the same instrument.
        return readRow(await db.from("regulation_documents").select()
          .eq("identity_key", document.identity_key).maybeSingle(), "Regulation identity conflicts with an existing document");
      }
      return readRow(inserted, "Could not register regulation document");
    },

    async attachSource(reference: SourceReference) {
      const url = officialUrl(reference.official_url);
      const input = { ...reference, official_url: url };
      const row = read(await db.from("regulation_source_references")
        .upsert(input, { onConflict: "source_id,official_url", ignoreDuplicates: true })
        .select().maybeSingle(), "Could not attach regulation source");
      const stored = row ?? readRow(await db.from("regulation_source_references").select()
        .eq("source_id", reference.source_id).eq("official_url", url).single(), "Could not load regulation source");
      if (stored.document_id !== reference.document_id) {
        throw new Error("Official URL is already attached to another regulation");
      }
      return stored;
    },

    async storeOriginal(input: {
      documentId: string;
      sourceReferenceId: string;
      bytes: Uint8Array;
      mimeType: z.infer<typeof mimeTypeSchema>;
      sourceUpdatedAt?: string;
      downloadedAt?: string;
    }) {
      const documentId = z.uuid().parse(input.documentId);
      const referenceId = z.uuid().parse(input.sourceReferenceId);
      const mimeType = mimeTypeSchema.parse(input.mimeType);
      const bytes = Buffer.from(input.bytes);
      const hash = sha256(bytes);

      const hasPdfSignature = bytes.subarray(0, 5).toString("latin1") === "%PDF-";
      if ((mimeType === "application/pdf") !== hasPdfSignature) {
        throw new Error("Regulation artifact does not match its declared MIME type");
      }

      required(read(await db.from("regulation_source_references").select("id")
        .eq("id", referenceId).eq("document_id", documentId).maybeSingle(), "Could not read artifact source"),
      "Artifact source does not belong to this regulation");

      const path = originalObjectPath(documentId, hash, mimeType);
      const existing = read(await db.from("regulation_document_versions").select()
        .eq("document_id", documentId).eq("content_sha256", hash).maybeSingle(), "Could not check regulation version");
      if (existing && existing.mime_type !== mimeType) throw new Error("Regulation MIME type conflicts with this version");
      if (existing) {
        const state = await inspectOriginal(path, bytes.byteLength);
        if (state === "present") return existing;
        if (state === "mismatch") throw new RegulationStorageError("stored_object_mismatch", false);
      }
      await putArtifact(path, bytes, hash, mimeType);
      if (existing) return existing;

      const inserted = read(await db.from("regulation_document_versions").upsert({
        document_id: documentId,
        source_reference_id: referenceId,
        content_sha256: hash,
        mime_type: mimeType,
        byte_size: bytes.byteLength,
        source_updated_at: input.sourceUpdatedAt,
        downloaded_at: input.downloadedAt,
      }, { onConflict: "document_id,content_sha256", ignoreDuplicates: true })
        .select().maybeSingle(), "Could not store regulation version");
      const stored = inserted ?? readRow(await db.from("regulation_document_versions").select()
        .eq("document_id", documentId).eq("content_sha256", hash).single(), "Could not load regulation version");
      if (stored.storage_path !== path) throw new Error("Stored regulation artifact path conflicts with this version");
      return stored;
    },

    async storeExtraction(input: {
      documentId: string;
      versionId: string;
      text: string;
      method: string;
      parserVersion: string;
      storeInStorage?: boolean;
    }) {
      const documentId = z.uuid().parse(input.documentId);
      const versionId = z.uuid().parse(input.versionId);
      if (!input.text.trim()) throw new Error("Expected nonempty extracted regulation text");
      const bytes = Buffer.from(input.text, "utf8");
      const hash = sha256(bytes);
      const existing = read(await db.from("regulation_extractions").select()
        .eq("document_id", documentId).eq("document_version_id", versionId)
        .eq("extraction_method", input.method).eq("parser_version", input.parserVersion)
        .eq("content_sha256", hash).maybeSingle(), "Could not check regulation extraction");
      if (existing?.extracted_text) return existing;

      if (existing?.storage_path || input.storeInStorage) {
        required(read(await db.from("regulation_document_versions").select("id")
          .eq("id", versionId).eq("document_id", documentId).maybeSingle(), "Could not read extraction source"),
        "Extraction source does not belong to this regulation");
        await putArtifact(`extracted/${versionId}/${hash}.txt`, bytes, hash, "text/plain");
      }
      if (existing) return existing;

      const row = read(await db.from("regulation_extractions").upsert({
        document_id: documentId,
        document_version_id: versionId,
        extraction_method: input.method,
        parser_version: input.parserVersion,
        content_sha256: hash,
        extracted_text: input.storeInStorage ? null : input.text,
      }, {
        onConflict: "document_version_id,extraction_method,parser_version,content_sha256",
        ignoreDuplicates: true,
      }).select().maybeSingle(), "Could not store regulation extraction");
      return row ?? readRow(await db.from("regulation_extractions").select()
        .eq("document_id", documentId).eq("document_version_id", versionId)
        .eq("extraction_method", input.method).eq("parser_version", input.parserVersion)
        .eq("content_sha256", hash).single(), "Could not load regulation extraction");
    },

    async storeChunk(chunk: Chunk) {
      const hash = sha256(Buffer.from(chunk.original_text, "utf8"));
      const keywords = [...new Set((chunk.keywords ?? []).map(normalizeIdentifier).filter(Boolean))];
      const row = read(await db.from("regulation_chunks")
        .upsert({ ...chunk, content_sha256: hash, keywords }, {
          onConflict: "extraction_id,chunker_version,sequence_no",
          ignoreDuplicates: true,
        }).select().maybeSingle(), "Could not store regulation chunk");
      const stored = row ?? readRow(await db.from("regulation_chunks").select()
        .eq("extraction_id", chunk.extraction_id).eq("chunker_version", chunk.chunker_version)
        .eq("sequence_no", chunk.sequence_no).single(), "Could not load regulation chunk");

      if (stored.document_id !== chunk.document_id || stored.document_version_id !== chunk.document_version_id ||
          stored.content_sha256 !== hash || stored.chapter !== (chunk.chapter ?? null) ||
          stored.article !== (chunk.article ?? null) || stored.paragraph !== (chunk.paragraph ?? null) ||
          stored.page_start !== (chunk.page_start ?? null) || stored.page_end !== (chunk.page_end ?? null) ||
          stored.annex !== (chunk.annex ?? null) || stored.section_heading !== (chunk.section_heading ?? null) ||
          stored.token_count !== (chunk.token_count ?? null)) {
        throw new Error("Chunk identity conflicts with stored text or citation");
      }
      return stored;
    },

    async attachRelationship(relationship: Relationship) {
      const evidenceUrl = officialUrl(relationship.evidence_url);
      const row = read(await db.from("regulation_relationships")
        .upsert({ ...relationship, evidence_url: evidenceUrl }, {
          onConflict: "source_document_id,relationship_type,target_identifier,evidence_url,evidence_locator",
          ignoreDuplicates: true,
        }).select().maybeSingle(), "Could not attach regulation relationship");
      return row ?? readRow(await db.from("regulation_relationships").select()
        .eq("source_document_id", relationship.source_document_id).eq("relationship_type", relationship.relationship_type)
        .eq("target_identifier", relationship.target_identifier).eq("evidence_url", evidenceUrl)
        .eq("evidence_locator", relationship.evidence_locator).single(), "Could not load regulation relationship");
    },

    async findChunks(mode: "text" | "keyword", query: string, limit = 20) {
      const maximum = z.number().int().min(1).max(100).parse(limit);
      const term = z.string().trim().min(1).max(256).parse(query);
      const rows = db.from("regulation_chunks").select("*").order("id").limit(maximum);
      return read(await (mode === "text"
        ? rows.textSearch("search_vector", term, { config: "simple", type: "plain" })
        : rows.contains("keywords", [normalizeIdentifier(term)])), "Could not search regulation chunks");
    },
  };
}
