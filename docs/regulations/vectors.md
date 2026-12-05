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
