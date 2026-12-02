# Regulatory originals

The Node ingestion worker downloads approved PDF attachments and stores the
original HTML captured by permitted guidance adapters. Dry runs report
candidate URLs without fetching attachments or writing database or Storage
records. Source approval and robots rules also apply to PDF downloads.
[Source access and coverage](source-research.md)

## Download and version lifecycle

The worker resolves the document and official source reference before looking
up the download URL in `regulation_download_receipts`. The receipt maintains
the last confirmed version and response metadata for that exact reference and
URL. It records the final validated URL, upstream filename when available,
source institution, retrieval time, MIME type, response content type, ETag,
Last-Modified, byte size and SHA-256. The source reference retains the official
detail page and its issuer metadata. Cookies and authentication headers are
excluded. [Database relationships](database.md)

Conditional PDF requests use ETag and Last-Modified when available. Headers
apply only at the final URL that supplied them. A 304 reuses the confirmed
version when its private object is present. A missing object triggers an
unconditional request within the run's HTTP budget. A full 200 response uses
the SHA-256 hash to detect duplicates even when the server ignores validators
or changes ETag. A redirect must pass the same source and robots checks.
[HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html#name-conditional-requests)

The downloader accepts a 200 PDF with an approved content type, PDF signature,
end marker and a document that PDF.js can open. The parser resolves the first
and last page objects. This checks structural compatibility. Page-level text
extraction and OCR happen later. A limit violation records a manual-review item
and leaves the file untruncated and unstored. [PDF.js API](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html)

New validated bytes stage the receipt before upload. The private bucket uses
the existing document-and-hash path, `originals/<document-id>/<sha256>.pdf`
or `.html`. This deduplicates identical bytes across official sources while
preserving their source references and receipts. The worker creates or reuses
the immutable version, verifies the object, and then confirms the receipt.
The operator-only `regulation_extraction_queue` exposes each pending version
once when it has a confirmed receipt. This stage generates no vectors.
Normalized chunk deduplication belongs at extraction and embedding time,
where the comparison can account for the embedding model and input format.

## Configurable limits

| Flag | Default |
| --- | --- |
| `--max-file-mb` | 25 decimal MB. The existing private bucket allows up to 50 MB. |
| `--downloads` | 20 original acquisitions per source per invocation, including PDF revalidations and stored HTML snapshots. |
| `--download-concurrency` | 1, with a maximum of 2. |
| `--download-timeout-ms` | 30,000 ms per PDF HTTP request and PDF validation. |
| `--download-retries` | 2 retries for transient PDF HTTP failures. |
| `--download-redirects` | 3 redirects at most per PDF HTTP attempt. |

The general crawl request limit still counts robots, redirects and retries.
Resuming the same run skips acquisitions already confirmed for that run.
For a reviewed file above 25 MB, raise the limit up to the bucket maximum
and start a new crawl. Files over the bucket limit require separate handling.
The current worker uses bounded buffers and the Storage SDK upload path.
[Supabase upload guidance](https://supabase.com/docs/guides/storage/uploads/standard-uploads)

## Reconciliation and recovery

Run `npm run reconcile:regulations` with the operator credentials when no
ingestion worker is writing the bucket. It can finish a staged receipt if
the uploaded object matches the expected hash and size. It flags missing or
size-mismatched version objects and removes their receipts from extraction
eligibility. It reports untracked originals for review and leaves them in
Storage. Confirmed objects are checked by presence and size during this scan.
A staged recovery reads the full object and verifies its hash.

Resume the crawl to retry incomplete acquisitions whose bytes are unavailable.
An upload that committed just before a database failure can be reused from
the staged receipt. If a receipt lost its object, the next crawl requests
bytes again and uses the same version when the hash matches. Failed uploads,
quota errors and interrupted downloads retain safe error codes for diagnosis.
Historical files are never deleted by ingestion or reconciliation.

The [extraction worker](extraction.md) consumes confirmed versions and prepares
searchable, cited chunks for embedding.
