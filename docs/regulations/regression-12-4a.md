# Task 12.4A functional regression

Verified on 5 December 2026 against the existing development Supabase project,
Pinecone development namespace, and configured Gemini service. The browser and
HTTP checks used loopback. The benchmark baseline was `d58765c`, the last
revision before Task 12.1. No corpus was added.

## Feature inventory

| Feature and entry point | Security impact and verification |
| --- | --- |
| Landing, navigation, methodology, and catalog | Public reads. Chrome loaded the landing page and confirmed that all 12 product pages displayed published destination rankings. The catalog still supports keyboard navigation. |
| Product and destination research at `/mulai/[hs6]` | Published BPS data remains readable. Chrome showed green coffee rankings, selected Germany and China, and rendered the monthly export chart and its table. |
| Compatibility routes `/rankings`, `/rankings/[hs6]/[reporter]`, `/assistant`, `/pilot` | The old routes redirect to the catalog, product and market research, or coffee outlook. Chrome verified the ranking-detail, assistant, and pilot redirects and the methodology page. |
| Coffee outlook and market comparison | Both use guest admission, the shared provider budget, and a scope-specific saved-answer cache. Chrome generated the outlook and the US–Germany comparison, then fetched the saved answers. The comparison separates BPS and destination-reported trade. |
| First Export Plan, freight quotes, buyer offers, and shipment readiness | Drafts and calculations remain in the browser. The protected AI endpoints accept anonymous categories. The browser suite covered saving and recovering a draft and applying confirmed values. |
| Regulations at `/regulations` and `/regulations?hs=400122` | Keyless, signed loopback session, private development namespace, and guest admission. Chrome submitted a product question and a general follow-up in the same session. It followed citation anchors and expanded original excerpts. |
| Historical research, loading and error states | The dated query returned five keyword results for 1 December 2024 and excluded the 2026 rubber rule. Chrome opened an official `peraturan.go.id` citation with HTTP 200. Browser tests covered loading, accessibility, error recovery, retries, and the quota reset notice. |

The existing Graphify index helped locate older trade modules. The inventory
uses the current routes and tests because the index predates Tasks 12.1–12.4.

## Seven endpoint results

| Endpoint | Live result | Repeat and budget behavior |
| --- | --- | --- |
| `/api/ai/coffee-outlook/[snapshot]` | Chrome received HTTP 200 and generated a current outlook in 4.51 s. | HTTP 200 returned the same saved generation timestamp. |
| `/api/ai/coffee-comparison/[snapshot]` | Chrome received HTTP 200 and generated a current comparison in 5.82 s. | HTTP 200 returned the same saved generation timestamp. |
| `/api/ai/freight-quote` | HTTP 200 with a Gemini-selected priority in 3.67 s. | Repeated anonymous categories returned the existing deterministic fallback in 0.84 s. |
| `/api/ai/buyer-offer` | HTTP 200 with a Gemini-selected priority in 3.96 s. | Repeated categories returned the deterministic fallback in 0.81 s. |
| `/api/ai/shipment-readiness` | HTTP 200 with a Gemini-selected priority in 3.38 s. | Repeated categories returned the deterministic fallback in 0.80 s. |
| `/api/regulations/ask` | HTTP 200 and a new Gemini answer in the matched benchmark. Chrome also received two SIR rubber citations and a cited general follow-up. | Both matched repeat requests used the Gemini cache. Retrieval still ran. A historical uncached question hit an intentionally lowered Gemini limit and returned 429 with `Retry-After`. |
| `/api/regulations/search` | HTTP 200, eight hybrid results, and verified SIR rubber product coverage. | A new request runs retrieval. An intentionally lowered query-embedding limit returned 429 with `Retry-After`. Historical search skipped Pinecone. |

The 13 metered calls in the live browser walkthrough matched one guest-day
counter of 13. The provider ledger added six Gemini calls across the matched
benchmark and walkthrough. Those were the new regulation answer and the five
trade AI calls. Cache reads and deterministic repeats added no Gemini call.
The database showed zero active leases after the walkthrough. The shared
admission and provider tests cover the trade endpoints' guard. A live Gemini
cap was forced on the regulation answer endpoint only, to avoid consuming
shared trade-attempt slots for intentionally denied requests.

## Regressions and simplification

- Next.js exposed an empty POST as a readable stream. The two coffee endpoints
  tested stream presence and returned HTTP 400 to the ordinary browser flow.
  They now use the same bounded reader as JSON endpoints with a zero-byte
  limit. Actual request bytes are still rejected.
- Reloading a directly opened product page left a stale local cookie intact.
  The existing loopback page handler now repairs it there as it does on
  landing and regulations pages. A signed expired cookie still receives 401
  from the API. Renewal preserves the verified guest's identity. Chrome
  verified fresh and incognito contexts, refresh, navigation, and multiple tabs.
- Local visitor limits shared environment keys with production. The loopback
  limits now have their own settings. The existing cache-scope helper also
  namespaces plan-review attempt keys so local deduplication cannot suppress
  a production review. The existing answer-cache SQL test now exercises
  the operator read and write path and explicitly verifies that the corpus
  reader cannot invoke it.
- The reviewed security checks remain layered. Frontend state does not replace
  admission, the provider ledger remains independent of visitor counters, and
  existing monthly vector safeguards remain enabled.

## Current usage policy

| Limit | Loopback default | Production default |
| --- | ---: | ---: |
| Guest requests per UTC day | 200 | 5 |
| IP requests per UTC hour | 200 | 20 |
| Guest requests per UTC minute | 10 | 2 |
| Concurrent requests per guest | 3 | 1 |
| Global requests per UTC day | 300 | 200 |
| Global concurrent requests | 5 | 5 |

The shared public provider limits are unchanged. The loopback ceiling on the
existing coffee attempt counter defaults to six, while production and operator
runs default to one. See [configuration and provider budgets](../ai-rate-limits.md).
The production gate does not use local overrides.

## Live performance

The same customs question returned the same citation count and generation mode
on both revisions. Measurements are milliseconds. Each revision used one
uncached request and one immediate cache hit after warming the route. The
baseline used its throwaway development key. The current revision used the
ordinary guest cookie.

| Phase | Before, fresh | Current, fresh | Before, cache | Current, cache |
| --- | ---: | ---: | ---: | ---: |
| Guest verification | — | 0.2 | — | 0.2 |
| Admission and lease reservation | — | 229.6 | — | 211.4 |
| Retrieval wall time | 10,336.8 | 12,356.0 | 8,137.3 | 12,002.7 |
| Gemini | 2,272.8 | 1,579.6 | — | — |
| Provider reservation, summed | — | 640.5 | — | 386.2 |
| Provider settlement, summed | — | 395.9 | — | 277.5 |
| Lease release | — | 197.5 | — | 215.4 |
| **Total HTTP** | **13,545** | **15,070** | **8,545** | **12,740** |

The measured current guest, admission, provider accounting, and release phases
total about 1.46 s fresh and 1.09 s cached. Provider reserve and settlement
run inside retrieval or generation, so they overlap the phase totals above.
The baseline's old throttle was not separately instrumented. A later current
cache hit took 9.23 s. These samples confirm round-trip overhead and variable
retrieval latency. They do not isolate the full HTTP difference to security
or establish a production percentile. Local Server-Timing now exposes the
measured stages, and production responses keep the diagnostics disabled.

## Cache and dependency checks

Regulatory answers scope their cache to the index and namespace, product,
date, and validated evidence. A change to relevant evidence changes the key.
Coffee outlook and comparison scope saved results separately for loopback and
production. New guest cookies remain separate from saved analysis. Existing
validation rejects unsupported generated selections before storing a successful
result. No corpus writes or invalid-output live probes were used for this
regression.

The remaining audit findings came from two vulnerable `minimatch` copies.
One was the operator crawler's pinned runtime dependency and accounted for
the Crawlee dependency-chain findings. The other was the TypeScript ESLint
parser's development dependency. Both moved from 11.0.9 to 11.0.10. The crawler
framework and lint framework versions stayed the same. The dependency audit
now reports zero advisories. The crawler and lint tools run internally, and
the public API accepts no caller-supplied glob patterns. [Published advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w)

## Limits of this verification

Lint, typecheck, the Webpack production build, 136 unit tests, all 14 SQL
suites, and 48 production-mode Playwright checks passed. Hosted read-only SQL
also confirmed that the corpus reader saw zero development publications and
could not write the private answer cache.

Preview isolation was checked against the production build running locally with
preview settings. The existing hosted ingress, provider account entitlements,
and the future production guest verification flow remain outside this test.
Production regulation research stays closed and administrative ingestion still
returns HTTP 410. Task 12.5 was left untouched.
