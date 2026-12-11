# Task 09.2 live verification

Verified on 2 December 2026, Asia/Jakarta, against the hosted `automate-trade-news`
Supabase project and the `export-regulations` Pinecone index.

## Indexing status

The publisher wrote chunk checkpoints and the active vector publication without
updating the parent version. The publication RPC now marks participating versions
`indexed` in the same transaction, after it verifies the complete active
chunk set and corresponding indexed checkpoints. Failed or incomplete
replacements leave the previous publication in place and the new extraction
pending. Publication retries preserve the timestamp for an unchanged chunk set.
A new active extraction resets the version to `pending`.

The SQL regression failed against the old function and passed with the fix.
The existing version `c93e3100-8e8c-4162-9b45-12184b4405dc` had 30 matching
active chunks, 30 indexed checkpoints, and 30 Pinecone records with matching
chunk IDs, revision keys, metadata hashes and 1,024-dimensional vectors.
Replaying its publication twice changed the parent from `pending` to
`indexed` and preserved the existing publication timestamp.

## Migration history

All nine previously applied regulatory migrations had MCP-assigned version
IDs. Each hosted SQL statement matched the corresponding local file's
SHA-256. The hosted catalog matched a clean PostgreSQL replay with Supabase's
default service-role grants. The comparison covered 21 relations, 252 columns,
142 constraints (excluding PostgreSQL 18's separate NOT NULL constraint
entries), 55 indexes, 10 function definitions and execute grants, eight RLS
policies, effective table and column grants, the search role, and the private
bucket configuration.

| Previous hosted ID | Canonical local ID | Migration |
| --- | --- | --- |
| 20261202154012 | 20261202102323 | Corpus |
| 20261202154024 | 20261202102710 | Extraction |
| 20261202154029 | 20261202112040 | Crawl checkpoints |
| 20261202154037 | 20261202124054 | Download receipts |
| 20261202154057 | 20261202130000 | Extraction worker |
| 20261202154103 | 20261202143000 | Status observations |
| 20261202154109 | 20261202155000 | Vectors |
| 20261202154127 | 20261202170000 | Hybrid search |
| 20261202154134 | 20261202181000 | Answers |

One locked transaction changed the nine version IDs, preserved their SQL
and names, then installed and recorded the new `20261202182000` migration.
The hosted history now lists all ten regulatory IDs at their canonical values.
The release candidate matches the hosted ledger for the earlier trade migrations.
The seven SQL files below retain their original SQL and adopt the hosted IDs.
The two hosted trade-observations entries have the same SQL after trimming
outer whitespace. The earlier ID owns the actual migration. The later ID is
a no-op marker for fresh installs and retains the historical slot.

| Previous repository ID | Hosted and release ID |
| --- | --- |
| 202611230001 | 20261123114021 |
| 202611240001 | 20261124052951 |
| 202611240002 | 20261124055047 |
| 202611240003 | 20261124061412 |
| 202611250001 | 20261125120055 |
| 202611250002 | 20261125120329 |
| 20261125134052 | 20261125134117 |

The release check compared all 28 version IDs and verified all 27 distinct
migration bodies against the hosted statements. The additional local ID
`20261123114230` intentionally contains a no-op in place of the duplicate.
Neither the hosted schema nor its migration ledger was modified for release
consolidation. For the existing hosted project, expect no pending migrations.
Confirm the target and review `supabase db push --linked --dry-run` before any
future migration push. [Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-push)

## Crawlee and corpus coverage

| Approved source | Worker requests | Result |
| --- | ---: | --- |
| BPK | 1 | Bounded dry run from the export-policy search seed stopped at `source_access_denied`. Zero candidates and downloads. |
| JDIH Kemendag | 0 | Prior request rejection and robots exclusions for AI crawlers. Needs a ministry-approved path. |
| Bea Cukai | 0 | The agency requires permission for commercial reuse. The ingestion gate remains in effect. |

The previous operator smoke test used Ditjen PP's public national registry
because BPK denied the worker and the other adapters were gated. The smoke
test used one official PDF outside the crawler allowlist. Its existing source
record remains disabled for crawling. The approved production sources are
unchanged. No live pagination, automated discovery, or bulk ingestion was
verified. [Source research and restrictions](source-research.md)

## Dates and relationships

The hosted PP 2/2026 observation records enactment and promulgation on
14 January 2026, commencement on 26 February 2026, a reported status of
`Berlaku`, and verification on 2 December 2026. It has zero stored
relationship rows. The official registry and PDF supplied the dates.
[Registry entry](https://peraturan.go.id/id/pp-no-2-tahun-2026) ·
[Official PDF](https://peraturan.go.id/files/pp-no-2-tahun-2026.pdf)

A separate resolver replay used dates and relationships from actual official
records without writing them to the hosted corpus. The older PP 36/2023
remained active and was flagged for review because PP 21/2026 was absent
from the replay corpus. The resolver linked PP 8/2025 and PP 2/2026 to their
base and excluded PP 1/2019 after the confirmed repeal. This verifies the
resolver behavior with official evidence. Live ingestion of the full chain
is still pending. [BPK base and repeal record](https://peraturan.bpk.go.id/Details/255125/pp-no-36-tahun-2023) ·
[BPK first amendment](https://peraturan.bpk.go.id/Details/314625/pp-no-8-tahun-2025)

## HTTP search and ranking

At the time of this verification, the loopback POST returned HTTP 503,
`regulation_search_not_configured`, and `Cache-Control: no-store`. See the
[current localhost setup](hybrid.md#local-research).

Direct comparison against the live providers used ten semantic candidates
and up to eight returned evidence chunks per query.

| Query | Semantic candidates | Keyword results | Hybrid results | Hybrid results with both scores |
| --- | ---: | ---: | ---: | ---: |
| General export procedures | 10 | 4 | 8 | 3 |
| Required export documents | 10 | 2 | 8 | 1 |
| PEB | 10 | 4 | 8 | 1 |
| Persetujuan Ekspor | 10 | 0 | 8 | 0 |
| Export duties | 10 | 0 | 8 | 0 |
| Export restrictions | 10 | 0 | 8 | 0 |
| PP 2/2026 | 10 | 8 | 8 | 4 |
| HS 090111 | 10 | 0 | 8 | 0 |
| Amendment to PP 36/2023 | 10 | 0 | 0 | 0 |
| Natural-resource export proceeds placement | 10 | 8 | 8 | 6 |

All returned evidence resolved to Supabase chunks with official government
citations. All eight hybrid PP 2/2026 results matched the exact identifier.
The permit, duty, restriction and HS queries surfaced semantic matches from
the lone proceeds regulation without corresponding keyword or exact HS
evidence. These results leave topical relevance and ranking across documents
unverified. The amendment query returned insufficient evidence.

## Idempotency and measured usage

Re-extraction reused the same extraction ID. Re-indexing the unchanged
version processed zero chunks and used zero embedding requests, upserts, or
tokens. The original smoke test's repeated downloader invocation reported
`unchanged`. A fresh replay of an approved-source crawl remains blocked.

| Measure | Observed |
| --- | ---: |
| Documents, versions, original PDFs, extracted revisions | 1 each |
| Original PDF storage | 1,270,940 bytes |
| Regulatory PostgreSQL tables and indexes | 1,605,632 bytes |
| Whole hosted PostgreSQL database | 63,108,787 bytes |
| Extracted pages | 17 |
| Chunks and published vectors | 30 each |
| Initial passage embedding tokens | 7,015 |
| Ten comparison query tokens and Pinecone read units | 111 tokens, 10 read units |
| December operator ledger (including prior smoke tests) | 7,159 tokens, 14 read units, 2 upsert requests, 30 upserted vectors |

The Pinecone project key verified live provider usage and index records.
Pinecone's organization billing tier could not be verified with that key.
Billing was unchanged. The remaining acceptance gates are permitted automated
source access, a multi-document corpus, and successful authenticated HTTP
search in the target environment.
