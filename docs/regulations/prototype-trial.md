# Merchant prototype regulatory trial

**Release: NO-GO.** The trial is disabled by default. Hosted project
`automate-trade-news` had 74 reviewed source references, 76 development
publication records, zero production namespace publications, and one private
regulatory Storage bucket at inspection. Approval of an extraction does not
publish its vectors. No migration or publication was run against the hosted project.

## Security and accounting

| Severity | Finding and treatment |
| --- | --- |
| High | The prototype previously hid the research feature, while the shared production gate required an account. The trial exposes only the research page, guest status/verification, and question POST. It requires a signed, trial-specific guest cookie issued after hostname, action, age, and replay checks. All other sensitive routes stay blocked. |
| High | The existing account refund condition used a narrow missing-citations and semantic-outage check. The trial now charges only after groundable, sufficiently complete server validation. Partial answers, conflicts, clarifications, invalid evidence selections and failed providers release the credit and keep the attempt and provider usage recorded. Account and local allowance logic stays separate. |
| High | A daily provider budget would reset indefinitely. The trial reserves both cumulative and daily capacity plus the existing shared daily allowance, before each paid operation. Caps cannot be raised by request input. |
| High release blocker | No production vector publications exist. The production namespace is selected by the server. The hosted publication grant, chunk hydration and legal applicability rules must all succeed before approved evidence can appear. The trial checks for a publication and the pinned tokenizer before any Gemini call. |
| Medium | Users behind a shared IPv4 address or IPv6 /64 share three lifetime credits. The HMAC key must stay stable during the trial. Cookie reset changes the guest but preserves the IP allowance. |
| Medium | A provider may underreport or fail to report usage. Conservative reservations stay charged, even without a response. If actual usage exceeds a reservation it is recorded and the trial provider meter is halted. App accounting is distinct from the provider's invoice and project billing controls. |

The PostgreSQL transaction reserves one credit against both the guest and keyed
network identity. There are three successful answers per guest and network,
eight admitted attempts per network and 30 globally per Jakarta calendar day,
one active request per network and two globally. A 300-attempt lifetime ceiling
also bounds storage and failed traffic. No question text or raw IP is stored in
the trial ledger. Schedule removal of its pseudonyms and counters after the trial
ends and operational reconciliation completes. Keep the HMAC key stable until
then so cookie clearing and retries cannot reset the network quota.

Settlement is idempotent. One browser request ID survives verification and can
reserve only once. The first terminal settlement wins. Unsettled credits
automatically stop reducing availability at the 40-second lease expiry, which
exceeds the 25-second request deadline. Detached settlement retries once with
the same ID. If the final state cannot be read, the API returns 503 without a
balance or answer. The next status read uses the database. Failed and expired
attempt rows still count against abuse limits.

## Proposed provider limits

The trial pins Gemini 3.5 Flash-Lite with one candidate and no SDK retries,
supports the existing multilingual E5 embedding, and keeps Pinecone Starter.
Pinecone embedding and search retries reserve separately. Compound retrieval
uses this same meter for each query. Provider usage is retained on failure.

| Meter | Trial daily maximum | Trial cumulative maximum |
| --- | ---: | ---: |
| Gemini generation and interpretation attempts | 10 | 60 |
| Gemini input token reservation | 150,000 | 900,000 |
| Gemini output token reservation, including thinking | 40,960 | 245,760 |
| Pinecone embedding requests | 30 | 150 |
| E5 input token reservation | 15,360 | 76,800 |
| Pinecone vector queries | 30 | 150 |
| Pinecone read unit reservation | 750 | 3,750 |

Existing shared caps can be tighter, including the default 20,000 Gemini
output reservations per day. Each Gemini call reserves 4,096 output tokens
and a conservative input estimate based on the serialized request plus
padding. Each E5 request reserves the tokenizer input maximum, and each query
reserves 25 read units. These are metered limits, not guarantees of provider
availability. The published standard paid Gemini rates of USD 0.30 per
million input tokens and USD 2.50 per million output tokens imply up to
**USD 0.8844 at the proposed cumulative reservations**. Pinecone usage remains
inside the free Starter plan if the project still has at least the stated
allowance available. Confirm actual provider quotas and billing configuration,
and approve this ceiling before enabling calls.
[Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) ·
[Pinecone pricing](https://www.pinecone.io/pricing/)

## Vercel Production variables

All entries are Production-only. Keep preview environments inactive. Set
`PUBLIC_AI_ENABLED=false` to stop expensive requests while keeping trade
browsing available.

| Variables | Purpose and reuse |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Reuse the two public prototype variables already configured. |
| `PROTOTYPE_RAG_ENABLED`, `PROTOTYPE_RAG_BUDGET_APPROVED`, `PUBLIC_AI_ENABLED` | Enable the routes, explicitly confirm the approved budget, and control the server kill switch. Trial and approval default to false. The route flag must also be present at build time for CSP and tokenizer tracing. |
| `PUBLIC_AI_ORIGIN=https://gti-preview.vercel.app`, `PUBLIC_AI_TRUST_VERCEL=true` | Exact origin and explicit opt-in after checking platform-owned client IP metadata on the real Vercel hostname. |
| `PUBLIC_AI_IP_SECRET`, `GUEST_SESSION_SECRET` | Independent 32-byte hex secrets. Generate new keys for the prototype and retain the IP key for the trial lifetime. Optional `GUEST_SESSION_PREVIOUS_SECRET` supports planned signing-key rotation. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Production managed widget registered for the exact Vercel hostname. The site key is returned publicly. The secret stays server-side. |
| `PROTOTYPE_RAG_SUPABASE_JWT` | Issue a new expiring project-signed JWT for `prototype_regulation_runtime` after applying the migration. The role can operate trial, verification, and shared provider counters, with no access to account quota RPCs, account records, or corpus. |
| `REGULATION_SEARCH_SUPABASE_JWT` | Reuse a valid expiring token for the same project's read-only `regulation_search` role. |
| `REGULATION_PRODUCTION_PINECONE_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_PLAN=starter` | Reuse the server-scoped production key and the existing index after verifying permissions and available units. No namespace environment override is required. |
| `REGULATION_E5_TOKENIZER=.deploy/e5-tokenizer.json` | Place the pinned, checksum-verified asset in the build workspace before deployment. The Git branch ignores this local artifact. See [tokenizer setup](extraction.md#setup). |
| `GEMINI_API_KEY`, `REGULATION_ANSWERS_ENABLED=true` | Use a server-side key from the approved Google project. Leave `TRADE_EXPLANATION_MODEL` unset or pin `gemini-3.5-flash-lite`. Existing `PUBLIC_AI_GEMINI_*`, `PUBLIC_AI_EMBEDDING_*` and `PUBLIC_AI_PINECONE_*` caps may be lowered. |

[Vercel request headers](https://vercel.com/docs/headers/request-headers) ·
[Vercel Hobby terms](https://vercel.com/legal/terms#4-hobby-plan) ·
[Turnstile site verification](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Release sequence

1. Obtain approval for the hosted migration
   `20261213114844_prototype_regulation_trial.sql` and verify the target.
2. Separately approve the minimum publication set. Start with the reviewed
   PMK 155/PMK.04/2022 body, whose Articles 2 and 12 cover PEB and customs
   documents. Use the existing publication preflight and compatible vectors.
   Verify the exact production publication, approved extraction, and current
   legal applicability. Keep the two held extractions and all development
   vectors private. [Production eligibility](production-eligibility.md)
3. Configure the server-only variables and tokenizer, confirm Turnstile hostname
   and hosting eligibility, and obtain the owner's provider budget approval.
   Verify platform IP metadata, private data boundaries, and source-backed
   behavior in a controlled environment after those approvals.
4. Obtain explicit publication authorization. Keep Vercel's automatic Git
   deployment guard in place. Until the prerequisites are met, keep both trial
   flags false.
