# Regulatory database and storage

Supabase stores the source observations, immutable originals, extracted text
and citation locators. Pinecone stores derived vectors. Index deletion leaves
every input needed for re-embedding in Supabase.

## Relationships

```mermaid
erDiagram
    SOURCE ||--o{ INGESTION_RUN : tracks
    SOURCE ||--o{ SOURCE_REFERENCE : supplies
    DOCUMENT ||--o{ SOURCE_REFERENCE : identifies
    DOCUMENT ||--o{ DOCUMENT_VERSION : has
    SOURCE_REFERENCE ||--o{ DOCUMENT_VERSION : observed_first_at
    DOCUMENT ||--o{ RELATIONSHIP : source
    DOCUMENT o|--o{ RELATIONSHIP : resolved_target
    DOCUMENT_VERSION ||--o{ EXTRACTION : parsed_as
    EXTRACTION ||--o{ CHUNK : contains
    CHUNK ||--o{ CHUNK_EMBEDDING : indexed_as
    INGESTION_RUN o|--o{ PROCESSING_FAILURE : records
    DOCUMENT_VERSION o|--o{ PROCESSING_FAILURE : concerns
```

| Record | Identity and lifecycle |
| --- | --- |
| `regulation_sources`, `regulation_ingestion_runs` | Seed the three [approved sources](source-research.md). BPK is enabled. Kemendag awaits clearance and DJBC starts disabled until the intended use and permissions are confirmed. Runs record counters, safe error summaries and completion. An operator can resume a run using its UUID. |
| `regulation_documents`, `regulation_source_references` | Give each instrument one canonical identity. Use `legislationIdentity` with canonical issuer, instrument type, number and year. For example, normalize the type to the same canonical string for BPK and Kemendag observations. Use `guidanceIdentity` with a vetted stable URL for procedure, FAQ, guidance and article records. The database also enforces uniqueness over the normalized legislative fields when present. Each official source URL is unique within a source and binds to one document. Store source-specific metadata on its reference. Distinct source URLs can map to the same document ID. |
| `regulation_document_versions`, `regulation_extractions` | Versions are unique by document ID and original SHA-256. Each records its first observed source reference, which must belong to that document. Changing source bytes adds a new version. Reprocessing adds a separate immutable extraction keyed by document version, method, parser version and text hash. Extraction can use inline text or a private artifact. Workflow state lives in mutable version-status columns. |
| `regulation_relationships` | Keep one directed entry per relation and official evidence locator. Record `amends`, `revokes`, `replaces`, `implements`, and `references`. Read the first three in the opposite direction for *amended by*, *revoked by* and *replaced by*. An unresolved target keeps its source identifier and a null target ID. Resolve the target by setting its ID and canonical identity in one row update. The composite foreign key checks the pair. Store affected provisions, an explicit effective date if available, source URL, locator and verification state. A legal amendment has its own document record. |
| `regulation_chunks`, `regulation_chunk_embeddings` | A chunk is unique by extraction, chunker version and sequence. Its composite foreign key pins the exact document and version. Keep the original excerpt, structural locators, physical PDF page range, hash and optional verified legal and HS metadata. Each embedding entry maps a chunk and model to a derived index and namespace with a unique vector ID there. |
| `regulation_processing_failures` | Keep retry and manual-review state per failure key, with optional run and document/version references. Reuse a stable key on retries of the same failure record. Use short sanitized summaries. The open-stage index supports retry and review queues. |

Operational times use `timestamptz` and are absolute instants. Workers should
write ISO 8601 UTC values when supplying them explicitly. Legal dates use
`date`, and unknown dates or legal status stay null. Crawl time, an HTTP
timestamp and the effective date have separate meanings.

## Operator access and storage

The `regulations` bucket is private. The migration allows PDF, HTML and
plain-text objects up to 50,000,000 bytes. The bucket-relative paths are
`originals/<document-id>/<sha256>.pdf` or `.html` and
`extracted/<version-id>/<sha256>.txt`. The document is used in the original
path so a second source of identical bytes does not require another object.

Use [the Node repository](../../src/lib/regulations/repository.ts) from an
authorized worker. It reuses the existing server-only service credential and
typed Supabase client. It hashes bytes before generating paths, uploads with
`upsert: false`, and accepts an existing object on retry only after verifying
its byte size and hash. The bucket takes the bytes first, followed by the
version or extraction row. Supabase Storage and the Data API do not share a
transaction. If the database write fails after a successful upload, retry the
same input to reuse the verified object. Keep unreferenced paths available for
operator reconciliation.

Repository inserts use database uniqueness and return the original row on a
retry. Use the typed client for explicit metadata refreshes, relationship
resolution, run counters, status transitions and vector checkpoints. Preserve
identities, original text and locators. Increment the parser or chunker version
when changing its behavior. Advance workflow status after the relevant write
succeeds, and keep the source-level run status open until required writes and
checks have finished. The database limits the operator's updates to mutable
columns on references, versions, extractions and chunks as applicable.

The regulation tables have RLS enabled and no grants to anonymous or
authenticated browser roles. The storage policy restricts those roles for this
bucket even if another Storage policy is permissive. The existing operator
credential can bypass Storage RLS and belongs in the worker environment.
Keep production credentials off browser bundles. No signed-URL endpoint is
provided. A future authorized download can issue a short-lived signed URL if
needed. [Supabase Storage access controls](https://supabase.com/docs/guides/storage/security/access-control)

## Search and index recovery

The local PostgreSQL catalog includes `simple` and `indonesian`. The tables
use explicit `pg_catalog.simple` full-text search to preserve surface forms
and acronyms such as PEB and SKA. GIN indexes support document text, chunk
text, exact keyword arrays and verified HS codes. Use normalized identifiers
and the article/paragraph index for exact citation lookups. Keep HS codes as
text to preserve leading zeroes. The repository exposes plain text and exact
keyword lookups for operators. Ranking and public release filtering belong to
the retrieval layer. [PostgreSQL text-search dictionaries](https://www.postgresql.org/docs/current/textsearch-dictionaries.html)

To rebuild a derived index, page through the chosen extraction/chunker versions
in Supabase, embed their original chunk text again, and upsert to the target
Pinecone namespace. Track the destination, vector ID, model and confirmed
state per chunk in `regulation_chunk_embeddings`. Use a fresh destination
or reconcile existing checkpoints against Pinecone after a loss. A stored
`indexed` row describes a past write and cannot verify Pinecone availability.
PostgreSQL retains chunk IDs, text, source hashes, applicability and the
metadata needed to render citations.

## Local verification

Apply the [corpus migration](../../supabase/migrations/20261202102323_regulation_corpus.sql)
and [extraction migration](../../supabase/migrations/20261202102710_regulation_extraction.sql)
alongside the other migrations in a disposable local Supabase project. Run
the [corpus](../../supabase/tests/regulation_corpus.sql) and
[extraction](../../supabase/tests/regulation_extraction.sql) SQL checks with
`psql -v ON_ERROR_STOP=1`. Both roll back their fixtures. The existing
migrations and tests use the same database and roles.

[Database types](../../src/lib/regulations/database.types.ts) are the
regulation-table subset of `supabase gen types --schema public` run against
the applied local database. Refresh the subset when changing the regulation
schema.

The [crawler runbook](crawler.md) describes the separate migration that adds
durable request progress and resume support to ingestion runs.
