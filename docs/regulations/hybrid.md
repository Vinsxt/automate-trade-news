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
text and their HS editions accompany results. An unambiguous commodity name
can select a catalog product. Its verified tariff-line associations still
come from the cited regulation. For development results and coverage limits,
see [product-specific regulatory coverage](product-coverage.md).

Current search uses previously published evidence until the replacement is
published. Before a document's first publication, confirmed extracted
evidence is searchable through PostgreSQL. Historical search uses
PostgreSQL and the requested as-of date. Search includes related amendments
when their text or affected articles are relevant. The corpus covers
Indonesian export requirements. Destination-country rules remain outside
scope.

## Local research

Apply the regulation migrations to the intended Supabase project. Supply the
server-only `SUPABASE_SERVICE_ROLE_KEY` and the existing
`PINECONE_NAMESPACE=indonesia-export-regulations-dev`, index, Starter plan,
and pinned tokenizer settings from the [vector runbook](vectors.md). Local
research uses the operator `PINECONE_API_KEY` by default. You can supply
`REGULATION_SEARCH_PINECONE_KEY` with index describe, model lookup, inference,
and vector query permissions where the plan supports it.

Run `npm run dev` and open [localhost:3000/regulations](http://localhost:3000/regulations).
The launcher binds to IPv4 loopback by default. For IPv6 loopback use
`npm run dev -- --hostname ::1` and open `http://[::1]:3000/regulations`.
The form and both localhost research APIs work without a caller key. Keep the
listener off public interfaces, reverse proxies, and tunnels. A cross-origin
request returns HTTP 403. Hosted previews and unconfigured production return
HTTP 503. Existing quotas
still apply. Keyword search remains available during semantic outages.

[Production research](../api-security.md#production-guest-verification) uses
hybrid retrieval with the Supabase `regulation_search` role and falls back to
keyword retrieval when semantic search is unavailable.
See the [production activation requirements](../api-security.md#production-hybrid-retrieval).
The role's RLS policies restrict evidence to published, reviewed chunks in
`indonesia-export-regulations-prod` and exclude Ditjen PP references. It has no
corpus writes or access to private answers, usage counters, or vector caches.

Example request body

```json
{"query":"Apakah ekspor SIR memerlukan izin?","productHs":"400122","jurisdiction":"ID"}
```

Pass the existing trade product code as `productHs`, a selected product
name as `product`, or an exact tariff code as `hsCode`. The API distinguishes
general export provisions from verified national tariff-line evidence and
reports gaps for the selected product. Optional arguments also include
`mode` (`current` or `historical`), `asOf`
(ISO calendar date), `rrfK` (10–100), and `filters` containing `category`
or `year`. Bounds are 480 query characters for search and a lower configured cap for answers.
The HTTP API uses server-defined candidate and evidence limits. Responses contain component scores and citation
locators. They omit Pinecone vector IDs, usage internals, and raw upstream
errors. [Supabase full-text ranking](https://supabase.com/docs/guides/database/full-text-search)

An import-only question outside the Indonesian export corpus returns
`retrieval: "skipped"` with an insufficient-evidence status.

## Guest sessions

The local landing and research pages issue a signed guest cookie automatically.
A first local API request without a cookie also receives one. Reuse it on
subsequent requests. The two endpoints verify signed identity before opening
the research runtime and return HTTP 401 for a supplied invalid or expired
cookie. Opening the local research page again replaces a rejected cookie.

Local cookies expire after seven days. Local activity in the final day renews
the cookie with the same guest ID. Local HTTP uses a separate host-only cookie name. Production
cookie configuration uses `__Host-trade-guest` with Secure, HttpOnly,
SameSite=Lax, Path=/, and an explicit seven-day expiration. Production
issuance and renewal after expiration require a successful Turnstile check.

Use a dedicated secret created from 32 cryptographically random bytes, encoded
as 64 hex characters, for `GUEST_SESSION_SECRET`. Keep the value server-side.
For planned rotation, set the new active secret and retain the old value as
`GUEST_SESSION_PREVIOUS_SECRET` for up to seven days. Verified active visitors
receive a cookie signed with the new secret and keep their guest ID. Remove the
old value immediately for revocation. The local launcher supplies an ephemeral
key when a persistent secret is absent.

Guest IDs carry no permissions. Shared IP and global limits still apply if a
visitor deletes cookies. See the [public AI usage policy](../ai-rate-limits.md).

## Development HTTP verification

On 5 December 2026, real localhost HTTP requests used the existing hosted
Supabase corpus and Pinecone development namespace. The current requests
used hybrid retrieval. The dated request used PostgreSQL.

| Request | Result |
| --- | --- |
| General export requirements and PEB documents | HTTP 200 with PMK 155/PMK.04/2022 excerpts |
| Green coffee, HS 090111 | HTTP 200 with general PEB evidence and an explicit product coverage limitation |
| Crude palm oil, HS 151110 | HTTP 200 with PMK 38/2024 Annex C p. 15, row 6, for tariff line 1511.10.00, plus general procedures. The annex excerpt does not establish a current rate. |
| Technically specified natural rubber, HS 400122 | HTTP 200 with Permendag 1/2026 Pasal 4, the listed national lines, and the Permendag 26/2026 exception reference |
| Wooden furniture, HS 940360 | HTTP 200 with Permendag 5/2026 Annex III, p. 510, V-Legal rows 383–384 |
| Unsupported HS 854231 | HTTP 200 with insufficient evidence |
| Passenger car tyre restrictions, HS 401110 | HTTP 200 with general PEB evidence and an explicit product coverage limitation |
| Rubber licensing as of 1 December 2024 | HTTP 200 with historical general PEB evidence. The 2026 rule was outside the date. |
| Exact PMK 155/PMK.04/2022 Pasal 2 | HTTP 200 with the named article |
| Held coffee rule, Permendag 109/2018 | HTTP 200 with insufficient evidence |

Verified 26 distinct HTTP excerpts against the hosted Supabase chunk text,
document IDs and page references. Checked 19 semantic hits against their
published Pinecone vector IDs, chunk metadata and checkpoint hashes. An unknown request field returned
HTTP 400. The hosted
`regulation_search` role saw zero Ditjen PP references, reviewed excerpts
and development publications.

See [regulation answers](answers.md) for evidence-backed questions and the research page.
See the [live verification report](live-verification.md) for the hosted corpus and migration history checks.
