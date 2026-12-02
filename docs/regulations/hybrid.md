# Hybrid regulation search

`POST /api/regulations/search` returns evidence and citations without Gemini.
It combines Pinecone semantic candidates with PostgreSQL full-text and exact
matches using reciprocal rank fusion. It returns up to eight results by
default, with section-level neighboring context when available. Exact law,
article and verified HS matches can raise rank after validity checks. Results
distinguish binding provisions, guidance, and evidence that needs review.

PostgreSQL uses the existing indexed `simple` search vectors to preserve
Indonesian wording and legal identifiers. The query parser adds a small set
of English-to-Indonesian trade terms for keyword fallback. Search also uses
titles, subjects and exact identifiers. Verified HS codes are compared as
text and their HS editions accompany results. Commodity terms never imply
an HS code. Pinecone candidates without keyword support need a cosine score
of at least 0.75 in the initial baseline.

Current search uses previously published evidence until the replacement is
published. Before a document's first publication, confirmed extracted
evidence is searchable through PostgreSQL. Historical search uses
PostgreSQL and the requested as-of date. Search includes related amendments
when their text or affected articles are relevant. The corpus covers
Indonesian export requirements. Destination-country rules remain outside
scope.

## Operator setup

Apply the regulation migrations to the intended Supabase project. The route
uses a server-side `REGULATION_SEARCH_SUPABASE_JWT` whose role claim is
`regulation_search`, signed by the project's trusted signer. Issue and rotate
a short-lived token using your project's signing workflow. Keep the token
on the search server. This role can read the regulatory corpus and invoke
bounded quota functions. It has no permission to mutate corpus records or
read the vector cache.

Set a strong `REGULATION_SEARCH_ACCESS_KEY` in the server environment for
trusted callers. Requests authenticate with `Authorization: Bearer <key>`.
The route enforces one shared 30-request-per-minute limit in PostgreSQL.
The deadline for upstream calls is 11 seconds. Do not attach the access key,
JWT, or Pinecone credential to a browser bundle.

To enable semantic search, configure a separate server-side Pinecone key as
`REGULATION_SEARCH_PINECONE_KEY`, plus the index, namespace, Starter plan,
and pinned tokenizer settings from the [vector runbook](vectors.md).
Keyword search remains available during semantic outages. An unavailable
authoritative database produces an error. An empty result is labeled
`insufficient_evidence`.

Example request body

```json
{"query":"Pasal 5 Permendag 23/2023","topK":30,"limit":8}
```

Optional arguments are `mode` (`current` or `historical`), `asOf`
(ISO calendar date), `rrfK` (10–100), and `filters` containing `category`
or `year`. Bounds are 480 query characters, 60 candidates per channel,
and 10 evidence chunks. Responses contain component scores and citation
locators. They omit Pinecone vector IDs, usage internals, and raw upstream
errors. [Supabase full-text ranking](https://supabase.com/docs/guides/database/full-text-search)

See [regulation answers](answers.md) for evidence-backed questions and the research page.
