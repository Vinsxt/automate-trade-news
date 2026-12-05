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

## Operator setup

Apply the regulation migrations to the intended Supabase project. The route
uses a server-side `REGULATION_SEARCH_SUPABASE_JWT` whose role claim is
`regulation_search`, signed by the project's trusted signer. Issue and rotate
a short-lived token using your project's signing workflow. Keep the token
on the search server. This role can read the regulatory corpus and invoke
bounded quota functions. It has no permission to mutate corpus records or
read the vector cache. Restricted RLS policies also exclude Ditjen PP
references, their dependent records, and the private vector namespace.

Set `REGULATION_SEARCH_ACCESS_KEY` to 32 cryptographically random bytes
encoded as hex. Keep separate values in local `.env.local` and the deployed
server's secret store. Give each environment's key to its trusted callers.
Requests authenticate with `Authorization: Bearer <key>`.
The route enforces one shared 30-request-per-minute limit in PostgreSQL.
The deadline for upstream calls is 11 seconds. Do not attach the access key,
JWT, or Pinecone credential to a browser bundle.

To enable semantic search, configure a separate server-side Pinecone key as
`REGULATION_SEARCH_PINECONE_KEY`, plus the index, namespace, Starter plan,
and pinned tokenizer settings from the [vector runbook](vectors.md).
The key needs index describe, model lookup, standalone inference, and vector
query permissions. Pinecone currently offers only All permissions to
Starter and Builder projects. Leave the route key blank when a scoped
key is unavailable to run keyword-only search. Keep the ingestion key
in the operator environment. [Pinecone API key permissions](https://docs.pinecone.io/admin/projects/manage-api-keys)

To issue the Supabase token, use a project administrator's existing trusted
signing workflow. Set the JWT's `role` to `regulation_search` and use a short
expiration. Put the signed token in local `.env.local` or the deployed
server's secret store and keep the signing key with the signer. Supabase's
publishable or legacy anon key provides the gateway API key.
[Supabase JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys)

Keyword search remains available during semantic outages. A missing route
configuration produces HTTP 503 with `regulation_search_not_configured`.
With a configured route, a missing or wrong bearer token returns HTTP 401.
An unavailable authoritative database produces an error. An empty result
is labeled `insufficient_evidence`.

### Private development search

Run the development server on loopback with the existing operator environment.
This environment supplies the index, `PINECONE_NAMESPACE=indonesia-export-regulations-dev`,
the Starter plan, and the pinned E5 tokenizer path. The route reuses the
server-only `SUPABASE_SERVICE_ROLE_KEY` and falls back to the existing
`PINECONE_API_KEY` when no dedicated search key is configured. Use the same
`REGULATION_SEARCH_ACCESS_KEY` authentication and keep the bearer in a trusted
server-side client.

```sh
REGULATION_SEARCH_DEVELOPMENT=true npm run dev -- --hostname 127.0.0.1
```

This flag applies under `next dev` with the development namespace. Both
search and the [development answer route](answers.md) require the existing
bearer key when using private evidence. Public requests in production
continue to use the restricted role. The development routes use the
existing rate and inference quota controls.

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
or `year`. Bounds are 480 query characters, 60 candidates per channel,
and 10 evidence chunks. Responses contain component scores and citation
locators. They omit Pinecone vector IDs, usage internals, and raw upstream
errors. [Supabase full-text ranking](https://supabase.com/docs/guides/database/full-text-search)

An import-only question outside the Indonesian export corpus returns
`retrieval: "skipped"` with an insufficient-evidence status.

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
published Pinecone vector IDs, chunk metadata and checkpoint hashes. Missing or
wrong bearer tokens returned HTTP 401. An unknown request field returned
HTTP 400. In local production mode the opt-in remained inactive. The hosted
`regulation_search` role saw zero Ditjen PP references, reviewed excerpts
and development publications.

See [regulation answers](answers.md) for evidence-backed questions and the research page.
See the [live verification report](live-verification.md) for the hosted corpus and migration history checks.
