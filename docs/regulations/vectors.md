# Pinecone indexing for export regulations

Put the Pinecone project key in the repository-root `.env.local`. The
operator commands load that file. Use a secret store for a deployed worker.
The tracked `.env.example` shows the configuration names.

```dotenv
PINECONE_API_KEY=<your Pinecone project API key>
PINECONE_INDEX_NAME=export-regulations
PINECONE_NAMESPACE=indonesia-export-regulations-dev
PINECONE_EMBEDDING_MODEL=multilingual-e5-large
PINECONE_PLAN=starter
REGULATION_E5_TOKENIZER=/absolute/path/to/e5-tokenizer.json
```

Set `PINECONE_PLAN=starter` after checking the organization in the
[Pinecone console](https://app.pinecone.io). A project key cannot confirm the
organization’s billing tier. The worker checks the Starter-compatible index
deployment, model, dimensions, metric, and ready state. Keep development
and production in distinct namespaces, such as `indonesia-export-regulations-dev`
and `indonesia-export-regulations-prod`. Production worker secrets belong
in the worker environment. See the [tokenizer setup](extraction.md).

## Commands

Apply the Supabase vector migration and extract some confirmed documents
before indexing. Run one indexing writer per destination.

For a bounded development batch, repeat `--document-id` on a single
`regulations:embed -- --development` invocation. All selected documents
must pass extraction review. One invocation shares its `--tokens` budget
across those documents and checks the existing development namespace.

```sh
npm run regulations:embed -- --create-index
npm run regulations:embed -- --limit=100 --batch=32 --tokens=50000
npm run regulations:search -- --query "Apa syarat pengajuan persetujuan ekspor?"
npm run regulations:reconcile -- --limit=5000
npm run regulations:reconcile -- --limit=5000 --repair
npm run regulations:reindex -- --document-id=<document-uuid>
```

`--create-index` creates the configured index if absent. The worker uses
AWS `us-east-1`, on-demand serverless capacity, and deletion protection.
Pinecone creates a namespace when it receives its first upsert.
Reconciliation identifies missing, mismatched, untracked, and inactive
vectors and failed checkpoints. A repair reuses cached vectors when the
embedding inputs still match. Reindex checks one document and repairs
missing or outdated vectors. Increase the run limit to inspect a larger
corpus. The commands retain old and untracked vectors for operator review.

## Model and published revisions

The pinned [Pinecone TypeScript SDK 9.2.0](https://github.com/pinecone-io/pinecone-ts-client/releases/tag/v9.2.0)
uses API version 2026-07 and Node 22 or later. The worker calls standalone
Inference with `inputType: "passage"` for chunks and `inputType: "query"`
for queries, both with `truncate: "NONE"`. It validates length using the
pinned tokenizer and includes the prefix in its count. Vectors use 1,024
dimensions and cosine similarity. [Model limitations](https://docs.pinecone.io/models/multilingual-e5-large)

Supabase stores the authoritative text, sources, vector checkpoints, cache,
and publication pointers. Pinecone stores vectors with small scalar or
list metadata. Cache keys include normalized input, model, and embedding
configuration. Metadata changes reuse the cached vector and replace the
metadata on upsert. Each chunk version has a separate stable vector ID.

The worker confirms query visibility before publishing a complete document
revision in one Supabase transaction. One namespace per environment suffices
because documents publish independently. A failed refresh keeps its previous
publication. Semantic queries filter by published revision and validate each
candidate against the Supabase publication and validity rules. Historical
material remains available through [historical retrieval](validity.md).

## Free-tier limits and protections

Starter supports one project, five serverless indexes, 100 namespaces per
index, and 2 GB of index storage. Its published monthly allowances are 1M
read units, 2M write units, and 5M embedding tokens per model. The temporary
10M-token allowance ends 31 December 2026. The worker budgets against 5M.
E5 accepts 507 tokens per input and 96 inputs per request. Its Starter
throughput limits are 250,000 passage and 50,000 query tokens per minute.
Other Starter embedding models include Llama, OpenAI text embedding models,
and Pinecone sparse English. [Pricing](https://www.pinecone.io/pricing/) ·
[Object limits](https://docs.pinecone.io/reference/api/database-limits/object-limits) ·
[Rate limits](https://docs.pinecone.io/reference/api/database-limits/rate-limits)

The vectors API accepts 1,000 records or 2 MB per upsert, 1,000 IDs per fetch,
40 KB of filterable metadata per record, and up to 20,000 dense dimensions.
The worker uses sequential batches with a default of 32 and a cap of 64.
[Operation limits](https://docs.pinecone.io/reference/api/database-limits/operation-limits)

The monthly Supabase ledger reserves estimated tokens, upsert vectors, and
search requests before each attempt. It tracks actual token and read-unit
usage where returned. Index stats include total and namespace vector counts
and capacity fullness when available. Use the console for billed storage and
organization-wide traffic. Local defaults are 4M estimated or actual tokens,
50,000 upsert vectors, and 25,000 search requests per month. Lower them with
`PINECONE_MONTHLY_TOKEN_LIMIT`, `PINECONE_MONTHLY_VECTOR_LIMIT`, and
`PINECONE_MONTHLY_SEARCH_LIMIT`.

The [hybrid retrieval endpoint](hybrid.md) combines published vector
matches with PostgreSQL text and exact identifier search.

## Publish approved vectors

After operator review, record the approved document UUIDs and validate the
current source, legal validity, product applicability and reviewed annex
coverage. Confirm each release is indexed and has a current development
publication. Specify each approved document UUID explicitly.
The command reads the active development publication and copies its
compatible vector values into the fixed production namespace in the
same index.

```sh
npm run regulations:publish -- --check --document-id=<approved-document-uuid>
npm run regulations:publish -- --document-id=<approved-document-uuid>
```

Current chunks must match the full development publication, have a
successful validated extraction, and come from an eligible source.
Ditjen PP requires a reviewed enacted PDF and an approval tied to the exact active
extraction. Omitted annexes stay excluded except for individually validated rows
within that review. The `--check` preflight reports eligible document and chunk
counts without copying or regenerating vectors.
See the [eligibility review](production-eligibility.md) for the exact gates and
options for reusing reviewed originals. The command confirms
production visibility before committing the document’s production
publication through the existing Supabase RPC. Pinecone upserts use
stable vector IDs. Repeating the command skips matching values and
does not regenerate embeddings. Partial copies are invisible until
publication commits. Run operator publication serially. Compare the
production Supabase publication's index key, model, namespace, chunk IDs and
revisions with its indexed checkpoints. Use the existing search operator
command with `PINECONE_NAMESPACE=indonesia-export-regulations-prod` to verify
the copied approved records and their citations before HTTP activation.
A missing or incompatible development vector requires operator repair
before publishing. An interrupted publication can be retried with the same
UUIDs.

To withdraw a release, the database operator removes its exact
production publication row using the document ID, index key, namespace,
and embedding model. Do this before any Pinecone cleanup. Supabase
denies the removed evidence even if vectors remain. A replacement
publication supersedes the previous revision, and the reader only
admits active validated chunks.

## Credential and vector recovery

1. Set `PUBLIC_AI_ENABLED=false` in the production runtime to stop research.
   Revoke the compromised key in Pinecone and create a new project key.
2. Replace the corresponding server-side secret. Use
   `REGULATION_PRODUCTION_PINECONE_KEY` for production and
   `PINECONE_API_KEY` for the operator. Update any affected development
   search key as well. Keep deletion protection enabled on the index.
3. Restore missing development vectors with
   `npm run regulations:reindex -- --development --document-id=<document-uuid>`.
   This reconstructs vectors from validated Supabase chunks, using the
   existing embedding cache when compatible. For confirmed corrupt vectors
   that still match the metadata audit, remove only the affected IDs before
   reindexing. Copy approved releases again
   with the publication command. It checks existing production values and
   replaces missing or mismatched records.
4. Verify the restored production publication IDs and live retrieval
   results against approved evidence. Confirm withdrawn records remain
   excluded, then restore research only after the deployment checks pass.
