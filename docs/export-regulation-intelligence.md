# Export Regulation Intelligence

Task 01 · Architecture and implementation plan · 2 December 2026 (Asia/Jakarta)

Help first-time Indonesian exporters understand Indonesian export paperwork,
procedures, licensing, restrictions, and commodity-specific requirements. The
pilot will cover approximately 30–50 official instruments and guidance pages,
with green coffee as the first commodity to test end to end. Each answer should
identify the shipment assumptions, cite the applicable provision or official
guidance, and show what the exporter still needs to verify with the issuing
authority. Coverage is limited to Indonesian requirements and is informational.

## Existing architecture

| Area | What exists and how the feature fits |
| --- | --- |
| Web | Next.js 16 App Router on Vercel serves the BPS research flow and green coffee First Export Plan. The existing `/assistant` redirects to the coffee outlook. Use a dedicated regulation route when the feature ships. The plan's [official references](first-export-plan.md) provide candidate sources. [PRD](PRD.md) · [Assistant route](../src/app/assistant/page.tsx) |
| Batch work | `scripts/backfill-bps.ts` runs with Node and `tsx`, checkpoints immutable inputs and publishes a release. Follow its operator-script and publication patterns for the regulation corpus. Legacy HTTP ingestion returns 410. [Batch entry point](../scripts/backfill-bps.ts) · [Operator runbook](vertical-slice.md) · [Legacy route](../src/app/api/admin/ingest/route.ts) |
| Database | Tracked SQL migrations define BPS inputs, releases and products, older trade snapshots, and AI caches and attempt records. The web reader uses the public Supabase key with published-data grants. The operator uses a service-role client. The tracked schema has no regulation corpus, document bucket, or vector sync. Use separate tables and a dedicated private bucket. [BPS migration](../supabase/migrations/20261126070048_bps_export_releases.sql) · [Reader](../src/lib/supabase/reader.ts) · [Admin client](../src/lib/supabase/admin.ts) |
| AI | `@google/genai`, Zod validation, evidence IDs, deterministic fallbacks, and cache keys based on evidence, model, and prompt version already exist. The coffee quota RPC assumes a BPS release and the existing cache schema assumes trade periods. Reuse the patterns with regulation-specific evidence and storage. [AI store](../src/lib/ai/coffee-analysis-store.ts) · [Quota migration](../supabase/migrations/20261126070428_bps_coffee_outlook.sql) |
| Runtime baseline | The lockfile has TypeScript 5.9.3, Supabase JS 2.119.2, Google GenAI 3.6.1, Zod 4.6.7, tsx 4.23.15, and Playwright 1.65.1 via the UI test runner. The local runtime is Node 22.23.4. [Package manifest](../package.json) · [Lockfile](../package-lock.json) |

The PRD currently covers destination research and shipment preparation. Treat
regulation Q&A as a scoped addition. The task confirms Pinecone for this design.
The [engineering rules](AGENTS.md) restrict request-time Gemini to existing
approved flows. Start generation in the operator worker for a curated question
set and verify citation quality there. Interactive generation on arbitrary
questions requires an explicit extension of the existing server-side Gemini
exception before release. Published pre-generated answers and evidence search
can support the pilot while that decision is pending.

## Official source discovery and initial corpus

[Task 02 source research](regulations/source-research.md) limits MVP ingestion
to Database Peraturan BPK, JDIH Kementerian Perdagangan and DJBC. Start with
BPK and vetted DJBC seeds. Keep the Kemendag adapter disabled pending source
access clearance. The source survey below records the broader Task 01 research.

| Source | Discovery path and real seed evidence |
| --- | --- |
| Kemendag JDIH | Traverse the regulation listing, bounded search results, detail pages, related-instrument links, and attachment links. Use Permendag 23/2023 as the base export-policy fixture, Permendag 12/2026 as an amendment fixture, and Permendag 6/2026 as a starting fixture for the separate prohibited-export instrument chain. These examples establish source types and relationships. Recheck the complete chains before answering. [Listing](https://jdih.kemendag.go.id/peraturan) · [Permendag 23/2023](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Permendag 12/2026](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-12-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Permendag 6/2026](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-6-tahun-2026-tentang-perubahan-keempat-atas-peraturan-menteri-perdagangan-nomor-22-tahun-2023-tentang-barang-yang-dilarang-untuk-diekspor-2) |
| Kemenkeu JDIH and Bea Cukai | Seed the Kemenkeu sitemap and document pages, then follow official cross-references from national customs guidance. Keep the signed instrument distinct from abstracts, procedures and FAQs. PMK 155/PMK.04/2022 covers export customs. DJBC guidance gives procedural context and includes PEB supporting documents. [Kemenkeu robots and sitemap](https://jdih.kemenkeu.go.id/robots.txt) · [PMK file listing](https://jdih.kemenkeu.go.id/dok/155-pmk-04-2022/files) · [Official PDF](https://jdih.kemenkeu.go.id/api/download/ee16c00e-e189-41e3-ab54-3a432ebe7f4c/155~PMK.04~2022.pdf#page=5) · [Export procedure](https://www.beacukai.go.id/tata-laksana-ekspor) · [PEB supporting documents](https://www.beacukai.go.id/mandatory-upload-dokap-peb) |
| Official cross-checks and sector guidance | Use the national regulation portal to cross-check identity and obtain a permitted official copy when available. Use e-SKA for origin documentation, INSW for checking tariff-line restrictions where public access permits, and Badan Karantina Indonesia for plant quarantine workflow. Treat agency guidance and portal lookups as dated guidance tied to their jurisdiction and scope. [National regulation entry](https://peraturan.go.id/id/permendag-no-23-tahun-2023) · [e-SKA](https://e-ska.kemendag.go.id/) · [INSW manual](https://api.insw.go.id/assets/upload/cms/1765857178159_cms.pdf#page=23) · [Quarantine guidance](https://karantinaindonesia.go.id/banten/berita/mau-ekspor-tumbuhan-dan-produknya-ke-luar-negeri-inilah-cara-mendapatkan-phytosanitary-certificate) |

Start with a curated list of domains and official entry points. Let the worker
discover candidate instruments, amendments and downloads from those entry
points on each run. Prioritize customs declarations and supporting documents,
export licensing and restrictions, origin documents, and green coffee
requirements. Count each distinct instrument, amendment or guidance page once.
Attachments and mirror copies do not count as additional documents. Include
historical or superseding documents where needed to explain status. Exclude
drafts, press summaries used in place of binding text, unofficial mirrors and
foreign regulations. A public check of one [Kemendag download endpoint](https://jdih.kemendag.go.id/peraturan/download/3352/2)
returned a request-rejection page. The Kemendag robots file could not be
verified via the web tool. The Kemenkeu PDF was readable through the web tool,
but a direct download from the local Node test environment timed out. Verify
direct access in the worker environment and record source-specific gaps.

## Proposed integration architecture

### Discover, download and extract

1. Add an operator CLI such as `scripts/ingest-regulations.ts`, using the
   existing Node/tsx invocation and a versioned seed list. Start with manual
   runs on a controlled Node host. Once source access is stable, schedule that
   same worker for regular checks and allow an operator to rerun one source.
   Keep crawling, browser binaries and PDF processing outside Vercel requests.
2. Use Crawlee's persistent request queue with a Cheerio adapter for each
   source. Use Playwright Chromium only on approved public pages that require
   rendering. Honor robots and site terms, use an identifiable user agent,
   bound depth, pagination, response sizes, concurrency and retries, and
   respect 429 Retry-After. Stop on explicit access blocks. Restrict discovery,
   redirects and browser requests to approved HTTPS destinations. Reject
   private and loopback addresses and restrict worker network egress. Record
   blocked, missing and transient failures independently. [CheerioCrawler](https://crawlee.dev/js/api/cheerio-crawler/class/CheerioCrawler) · [PlaywrightCrawler options](https://crawlee.dev/js/api/playwright-crawler/interface/PlaywrightCrawlerOptions)
3. Fetch official attachments automatically even when their URLs lack a PDF
   extension. Stream with byte and time limits, check headers and file
   signature, and reject error pages. Keep the original PDF or HTML in private
   Supabase Storage under a content-hash key. Checkpoint canonical URLs, final
   URLs, raw hashes, retrieval time, ETag and Last-Modified where available.
   Use conditional requests and preserve prior versions when bytes change.
4. Extract PDF text by physical page with PDF.js and HTML by meaningful content
   section with Cheerio. Capture printed page labels where available. Split on
   Bab, Pasal, ayat and Lampiran boundaries. For annex tables, preserve headers,
   tariff codes, row conditions and footnotes alongside their page anchors.
   Flag scans, broken text layers and unreliable table extraction for review.
   Keep the original for review and keep affected passages out of the published
   corpus until verified. Evaluate local OCR against actual scans if coverage
   requires it.

### Store, index and publish

| Record | Proposed data |
| --- | --- |
| Source and ingestion run | Seed and crawl rules, run ID, checkpoints, last successful source check, discovered/downloaded/indexed counts, and safe failure reasons. |
| Instrument and version | Stable identity by issuer, type, number and year for laws, canonical URL identity for guidance, and immutable revisions keyed by content hash. Store source URLs, bucket object keys, issuer, title, source type, publication/promulgation date, effective dates, last checked, raw status, and review state. Support multiple attachments per revision and preserve where each status observation came from. |
| Instrument relationship | Typed `amends`, `repeals`, or `replaces` edges, with source evidence, effective date, affected Pasal/ayat or annex and reviewer state. Keep a missing target or unresolved provision visible to reviewers. |
| Chunk and release | Chunk ID, revision and attachment IDs, article/page or HTML heading anchor, text and normalized keywords, optional tariff code and nomenclature edition, extractor version, and publish eligibility. A release pins the eligible chunk set and its Pinecone namespace. |

PostgreSQL is the record of provenance and publication. Use a GIN index over
an explicit `simple` text-search configuration for Indonesian text, plus exact
indexed fields for regulation numbers, HS/tariff codes, Pasal and abbreviations.
Preserve leading zeroes and distinctions such as an annex's `ex` tariff code.
Use the operator writer for staging and an approved read-only path for published
results. Keep base and staging tables private, enable RLS on exposed data, and
explicitly gate RPC access and privileges. A bounded, read-only published search
with public grants is possible when limited public discovery is intended. Keep
private originals inaccessible to browser roles. [PostgreSQL text indexes](https://www.postgresql.org/docs/current/textsearch-indexes.html) · [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api)

Embed each eligible chunk through Pinecone Inference using `passage` and each
user query using `query`. Use a dense 1,024-dimension cosine index. Keep content
and citation metadata in PostgreSQL and send stable chunk IDs and minimal filter
metadata to Pinecone. Size chunks below the model's limit with headroom for
headings and verify that the embedding request rejects over-limit input instead
of silently truncating provisions. Use deterministic chunk IDs that include the
source revision, citation locator and chunking version. Run one writer at a
time. Build a bounded release namespace, checkpoint upserts, verify expected
records and query visibility, and then move the active release pointer in one
Postgres transaction. A failed refresh keeps the previous release available.
Pin each request to one release and garbage-collect old namespaces only after
the rollback window. [Pinecone model card](https://docs.pinecone.io/models/multilingual-e5-large) · [Inference SDK guide](https://github.com/pinecone-io/pinecone-ts-client/blob/main/guides/inference/inference-api.md)

### Detect change and answer with citations

- Extract status relationships from official record pages and the instrument's
  own amendment, repeal and commencement clauses. Compare source status with
  the signed text on refresh. Resolve changes at provision or annex scope where
  supported. A later publication date or the label *Berlaku* on a base record
  alone cannot establish that an individual provision still applies. Account
  for delayed effective dates and transitional clauses. Flag inaccessible,
  conflicting and incomplete chains for review. If a credible new change is
  found while indexing is delayed, keep a PostgreSQL review flag outside the
  immutable release. Check that flag during retrieval and cache reads so an
  earlier answer cannot present the affected provision as settled.
- Validate the question and structured context with Zod. Capture commodity form,
  exact tariff line if known, shipment type and applicable date when material.
  An HS6 used for trade statistics is only a starting point for matching a legal
  tariff line. Ask for the missing distinction or provide conditional results
  when it materially changes the requirements.
- Run exact and PostgreSQL text search alongside Pinecone search. Give exact
  legal and tariff identifiers priority and merge ranked results with simple
  reciprocal rank fusion. Hydrate candidate IDs from the published PostgreSQL
  release, apply applicability and amendment checks, and expand relevant
  cross-references. Prefer binding instruments for requirements and official
  guidance for procedural explanation. Fall back to lexical retrieval if
  Pinecone is unavailable. Report inadequate evidence if neither path covers
  the question.
- Generate Bahasa Indonesia answers from selected evidence only. Use Gemini
  structured output for claim text, conditions and allowed evidence IDs.
  Validate with Zod and reject unknown IDs, citations outside the release and
  claims without evidence. Build citation titles, URLs and article, annex or
  page locators on the server. ID validation alone cannot establish that a
  snippet supports a claim. Review claim support during pilot evaluation and
  show source excerpts when applicability is unresolved or generation fails.
  Show source type, applicable date where known, and last verified date.
  [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- Treat source and question text as untrusted data, keep provider tools disabled,
  and accept only bounded regulation questions. Send public evidence and
  sanitized shipment context. Exclude buyer details, business identifiers and
  shipment documents. Cache curated or safely normalized answers by release,
  question/context, evidence digest, model and prompt version. Keep raw
  questions out of logs and persistent caches. If interactive Gemini is
  approved, allocate a project-wide provider budget with a regulation sub-cap,
  per-request throttling, and deterministic fallback. Preserve existing coffee
  behavior and reserve its provider capacity.

## Dependencies and quota checks

Package metadata and vendor limits checked on 2 December 2026. Use Node
**22.13 or later on Node 22** for the worker and the Next.js server runtime.
Node 22.23.4 satisfies the declared requirements and the locked TypeScript
satisfies Pinecone's TypeScript 5.2 minimum.

| Dependency | Proposed exact version and purpose |
| --- | --- |
| `crawlee` | `3.18.2` for CheerioCrawler, PlaywrightCrawler and the queue. Package metadata declares Node 16+ and accepts Playwright as a peer. [Crawlee package](https://www.npmjs.com/package/crawlee/v/3.18.2) |
| `playwright` | Declare `1.65.1` directly for the worker, matching the version already locked for `@playwright/test`. Install the matching Chromium binary on the worker host. [Playwright package](https://www.npmjs.com/package/playwright/v/1.65.1) · [Browser installation](https://playwright.dev/docs/browsers) |
| `@pinecone-database/pinecone` | `9.2.0`, targeting API `2026-07` on Node 22+. Use external inference with vector upsert/query for explicit release publication. [SDK release](https://github.com/pinecone-io/pinecone-ts-client/releases/tag/v9.2.0) · [SDK requirements](https://github.com/pinecone-io/pinecone-ts-client) |
| `pdfjs-dist` | `6.5.438` for page-level extraction in Node. The package declares Node 22.13+ on the Node 22 line. [PDF.js distribution](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438) |
| Existing libraries | Reuse locked Supabase JS, Google GenAI, Zod and tsx. CheerioCrawler provides the parsed DOM. Use built-in fetch and crypto and PostgreSQL search. |

The four proposed packages installed together in a temporary directory on
Node 22.23.4. Imports resolved for both Crawlee classes, Chromium, PDF.js and
the Pinecone inference client. Pin the new direct dependencies exactly and
regenerate the checked-in lockfile in the implementation increment. Run the
Chromium launch and authenticated provider checks on the intended worker host.

| Service | Published free limits and implications |
| --- | --- |
| Pinecone Starter | AWS `us-east-1` only, one project, five serverless indexes, 100 namespaces per index, 2 GB index storage per org, 1M read units and 2M write units monthly per org. E5 normally gets 5M tokens/month per model, temporarily 10M through 31 December 2026. Starter E5 allows 250k passage and 50k query tokens/minute. The model card lists 507 tokens per input and 96 inputs per request. Size for the normal allowance. For example, 2,000 chunks × 350 tokens is about 700k tokens for one build before overhead or queries. Actual annex size and reindex frequency determine consumption. Measure production usage, avoid unnecessary re-embedding and bound retries. [Object limits](https://docs.pinecone.io/reference/api/database-limits/object-limits) · [Rate limits](https://docs.pinecone.io/reference/api/database-limits/rate-limits) · [Model](https://docs.pinecone.io/models/multilingual-e5-large) |
| Supabase Free | 500 MB database per project, 1 GB file storage, 50 MB max upload per file, and pausing after a week of inactivity. Existing trade data shares project capacity. Measure available headroom and representative annex sizes before choosing the pilot project. Record oversized attachments as coverage gaps and keep the official link. Supabase recommends resumable uploads above 6 MB. [Pricing](https://supabase.com/pricing) · [Upload guidance](https://supabase.com/docs/guides/storage/uploads/standard-uploads) |
| Gemini Developer API Free | Google lists free standard input and output for the repository's `gemini-3.5-flash-lite`. Active project and model quotas are shown in AI Studio, with daily resets at midnight Pacific. Free-tier inputs may be used to improve Google products. Confirm active quotas and model access before enabling generation, and use evidence-only search when the budget is exhausted. [Model pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) · [Project rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) |

## Environment variables

Configuration names below are for implementation. The current
[example environment file](../.env.example) supplies the existing names and
uses placeholders. Keep any new credentials in the worker or server runtime.

| Variable | Placement and purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Existing public project URL and reader key. May read only explicitly published regulation records or a bounded search RPC if it is granted. |
| `SUPABASE_SERVICE_ROLE_KEY` | Reuse in the worker for regulation writes, publication and originals. Keep regulation requests on the least-privilege search path. |
| `REGULATIONS_STORAGE_BUCKET` | Worker setting for the dedicated private bucket. |
| `PINECONE_API_KEY` | Secret for worker inference and vector writes and server-side query inference. Prefer a separate least-privilege serving credential if available on the chosen plan. Verify effective permissions and keep Pinecone credentials in server-only code. |
| `PINECONE_INDEX_HOST` | Worker and Next.js server configuration for the target data-plane host. Provision the index separately and get its host from Pinecone. Read the active namespace from the published release. |
| `GEMINI_API_KEY` | Existing server-side credential. Use it for the operator pilot and in a request-time route only after approval of that execution path. |
| `REGULATIONS_GEMINI_MODEL`, `REGULATIONS_AI_DAILY_CAP` | Optional operator or authorized server overrides. Use the verified free model and a conservative cap. Default live generation to disabled. |

Keep fixed MVP model and index parameters in code or a versioned corpus config.
Validate the configuration needed by each entry point with Zod and omit values
from logs. Verify read access and denial of writes with the public reader key.

## Technical risks

| Risk | Mitigation and release gate |
| --- | --- |
| Incorrect applicability due to missing amendments, stale guidance, multiple effective dates or tariff-code mismatch | Review the reference chain and applicable annex rows using official copies. Flag uncertain applicability and known gaps, including the date of the last successful check. Require a human review of restrictions and permits before pilot publication. |
| Blocks, JS rendering, scanner PDFs and annex table loss | Record source-level failures, validate actual PDF bytes and page/row coordinates, and test each adapter on representative public documents. Use an allowed official mirror where available. Defer OCR-dependent material with explicit coverage gaps until reviewed. |
| Drift between PostgreSQL and Pinecone | Verify and publish a release only after indexing is visible. Keep the prior release for rollback and apply authoritative validity checks after hydrating every vector hit. Test mid-run failure, retries and duplicate sources. |
| Model claims unsupported by evidence or malicious document instructions | Use source-scoped evidence IDs, structured output, citation validation, no model tools and a curated claim-support review. Return relevant excerpts and an uncertainty message for unresolved questions. |
| Free quotas, upload size and runtime latency | Measure database, storage and vector usage before pilot rollout. Batch with backoff, cap request work, retain lexical and evidence-only fallbacks and monitor source check age, indexing failures, provider 429s and p95 latency. Require approval before adding paid capacity. |

## Implementation plan

1. **Verify live inputs and workspace constraints.** On the worker host,
   verify robots and actual downloads for each seed, including PDF headers and
   representative annexes. Launch matching Chromium against a permitted page.
   Smoke-test a passage/query embedding and a vector upsert/query on Starter
   and check Supabase storage and database headroom plus Gemini model quota.
   Record corpus sources and unresolved permissions before expanding adapters.
2. **Prove a resumable ingestion slice.** Create scoped migrations and the
   private bucket. Ingest a trade regulation and amendment from BPK, the
   BPK copy of the customs PDF and one permitted DJBC HTML page. Demonstrate
   preserved originals, extraction locators, duplicate detection, restart
   after interruption, updated bytes at the same URL and denial of access to
   staged records for public roles.
3. **Build and publish the pilot corpus.** Expand automatic discovery to
   approximately 30–50 distinct accepted documents. Review commencement,
   amendments, repeals and tariff annexes. Validate exact, keyword and vector
   matches with a small reviewer-labelled Indonesian question set covering
   PEB, restrictions, origin documentation and green coffee. Include
   no-evidence, conflicting-source, unknown-HS and superseded-provision cases.
   Require each golden citation to resolve to the intended official passage.
4. **Verify answers and release behavior.** Generate curated answers in the
   operator worker first. Require each material claim in the pilot evaluation
   to have supporting evidence and check that unknown requirements trigger a
   clarification or evidence-only result. Exercise stale releases, upstream
   quota exhaustion and publishing while a request is in flight. Add the
   dedicated Next.js Q&A surface after that slice passes. Audit the current UI
   first and verify mobile, tablet and desktop, keyboard access, accessibility,
   loading, error states and source links. Run repository tests, lint, typecheck
   and build at implementation time.
