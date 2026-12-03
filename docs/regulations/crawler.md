# Regulation crawler

The Node worker uses Crawlee's CheerioCrawler and request queue. The existing adapters follow the [source research](source-research.md).
[Ditjen PP](ditjen-pp.md) adds paginated national-registry discovery and bounded development ingestion. BPK follows the
next numbered search page and scope-matched details, then legal links on
accepted records. Kemendag handles the indexed listing and detail structures.
DJBC follows verified guidance paths and extracts procedure and FAQ text.
The crawler classifies and filters links deterministically before fetching
detail pages, and includes foundational customs records reached through legal
references. These pages have no confirmed need for a browsing engine.

## Run the worker

```sh
REGULATIONS_APPROVED_SOURCES=bpk npm run ingest:regulations -- --source=bpk --limit=5 --requests=20 --dry-run
REGULATIONS_APPROVED_SOURCES=bpk npm run ingest:regulations -- --source=bpk --dry-run --topic=Kepabeanan
REGULATIONS_APPROVED_SOURCES=bpk npm run ingest:regulations -- --source=bpk --limit=20
REGULATIONS_APPROVED_SOURCES=bpk npm run ingest:regulations -- --source=bpk --resume=<run-id>
```

Use Node 22.23.4 or later on the Node 22 line. The worker pins Crawlee 3.18.2
and the Cheerio version its API uses. Browsers are unnecessary for the current
adapters. If your network relies on a certificate in the operating system's
trust store, use Node's `--use-system-ca` support while keeping TLS validation
enabled. [Crawlee quick start](https://crawlee.dev/js/docs/quick-start)

Dry runs log candidates and approved attachment URLs. They use a memory queue
and skip artifact downloads, database writes, and embeddings. The CLI has
no arbitrary seed flag. The optional topic becomes a search value or a
detail-text filter. Relations to relevant records can still be followed when
their titles omit that topic.

With `--source=all`, the write worker uses the intersection of the approved
source list and enabled Supabase rows. Dry mode uses the approved list and
needs no Supabase connection. The default list is empty. The explicit
Ditjen PP development command uses the workflow in the registry runbook.
Add `djbc` or `kemendag` to the comma-separated
`REGULATIONS_APPROVED_SOURCES` worker setting only after securing the
applicable approval. Enable the corresponding database row before writes.
Kemendag and DJBC were verified against fixtures under their existing access
restrictions.

## Limits and persistent progress

The initial defaults are 120 outbound requests per source, 20 accepted
documents, one in-flight request, two seconds between requests, two retries,
a 15-second timeout, and depth four. Tune the request limit, document limit,
delay, timeout and retry count through `--help`. The outbound ceiling
includes robots, redirects, retries, page loads and original downloads. The
worker suspends access on explicit denials and long Retry-After values, and
checks robots again on each invocation. It keeps short cooldowns in the
transport and revalidates each redirect before connecting. Public destination
addresses are checked during socket DNS resolution.

In write mode, apply the
[crawl checkpoint migration](../../supabase/migrations/20261202112040_regulation_crawl_checkpoint.sql)
and configure the existing [Supabase operator credentials](database.md).
Supabase stores the pending frontier, deduplication keys, topic, run counters
and failures. The worker reconstructs the Crawlee queue from that checkpoint.
Resume using the source and run ID printed by the worker. A resume uses the
saved topic with fresh request and document budgets for that invocation.
Conditional checkpoint updates guard against replacing a newer checkpoint.
Run one worker per source at a time. If an upload finished just before an
interruption, the retry finds the same document and version by identity and
hash. After a source denial, resume only once permitted access is restored.

Successful documents use the typed repository and the
[download lifecycle](downloads.md). The worker downloads approved primary and
annex PDF links and retains the original HTML for permitted guidance. Observed
legal relationship labels remain unverified until reviewed. Run the [extraction](extraction.md) and
[vector indexing](vectors.md) workers after ingestion.

## Verification environment

A live BPK check during this increment stopped during the robots access
check after the server denied the request. The fixture crawl replayed the
previously permitted BPK search, page two, regulation detail and original PDF
responses from Task 02. The controlled test path uses the same parsing,
deduplication, robots and request-budget logic as the live worker.
