# Public AI usage and provider limits

The regulation search and answer endpoints share admission with the coffee
outlook, coffee comparison, freight quote, buyer offer, and shipment readiness
AI checks. Reviews with an obvious deterministic answer skip external work.
The legacy ingestion and analysis endpoints remain retired. Published trade
statistics and local-only export-plan calculations stay available.

## Admission

Published trade browsing is anonymous. AI use requires a verified Google account.
Free allows 5 questions per Jakarta day and 50 per Jakarta calendar month.
Pro allows 20 per Jakarta day and 300 per 30-day paid term. Supabase checks both
limits in the same admission transaction. The same account ID and counters apply
across devices in a deployment pool. Local and production allowances use separate
pools. Their provider budget is shared.

Each admitted action counts once, including usable cached answers and usable
fallbacks. A system failure with no usable result can restore the account
allowance once on the original lease. IP, global and burst counters stay charged,
as does provider usage. An unavailable quota store or expired lease can prevent
restoration. Leases expire after 90 seconds. UTC still governs provider, IP,
burst and deployment-wide limits. The migration carries the overlapping UTC
counters into the first Jakarta day conservatively because historic counters
cannot be split by hour.

| Production setting | Production | Loopback setting | Loopback |
| --- | ---: | --- | ---: |
| `PUBLIC_AI_IP_HOUR` | 20 | `PUBLIC_AI_LOCAL_IP_HOUR` | 200 |
| `PUBLIC_AI_GUEST_MINUTE` | 2 | `PUBLIC_AI_LOCAL_GUEST_MINUTE` | 10 |
| `PUBLIC_AI_GUEST_ACTIVE` | 1 | `PUBLIC_AI_LOCAL_GUEST_ACTIVE` | 3 |
| `PUBLIC_AI_GLOBAL_DAY` | 200 | `PUBLIC_AI_LOCAL_GLOBAL_DAY` | 300 |
| `PUBLIC_AI_GLOBAL_ACTIVE` | 5 | `PUBLIC_AI_LOCAL_GLOBAL_ACTIVE` | 5 |

The existing coffee analysis cap defaults to one attempt for production and
operator runs. `COFFEE_AI_LOCAL_DAILY_CAP` defaults to six for loopback
tests of all five trade AI paths. These are ceilings on the same daily
attempt counter. All provider budgets below apply independently.
The internal RPC parameter and setting names retain their original guest terminology.

HTTP 429 includes `error.code`, the UTC `error.resetAt`, and `Retry-After`.
A lease denial gives its expiry as a conservative retry time. A release can
make space earlier. Missing database access fails closed with HTTP 503.

### Refund recovery

The app retries restoration once before releasing the 90-second admission
lease. During an outage, monitor the `quota_store_failure` event with category
`restoration` and confirm that new admissions resume when the store recovers.
For a confirmed system failure with no usable result, an operator can retry
`restore_account_ai(pool, lease, account_subject)` only when the original
lease and account can be verified and the lease is still open. The RPC
restores the account charge at most once. Read the account snapshot afterward
to confirm the allowance.

If the request outcome is uncertain, or the lease has expired or been deleted,
leave the counters intact and use the reset timestamps on the Account page.
The surviving aggregates cannot identify an individual request or prove that
its allowance was not already restored. Preserve IP, burst, global and
provider charges throughout recovery.

## Deployment and IP

Local loopback requests use one stable local network bucket. Production
requires a Google account, its signed Turnstile proof, `PUBLIC_AI_ENABLED=true`, and
`PUBLIC_AI_TRUST_VERCEL=true` on a Vercel production deployment. Enable IP trust
only after verifying that the deployed ingress overwrites
`x-vercel-forwarded-for` and that no alternate entry point can inject it. Set the exact HTTPS site
origin in `PUBLIC_AI_ORIGIN` and an expiring project-signed
`PUBLIC_AI_SUPABASE_JWT` for the `public_ai_runtime` database role. The
server ignores other forwarding headers for production IP identity and rejects
lists or invalid addresses. It groups IPv6 by /64 and treats IPv4-mapped IPv6
as IPv4. Shared-network visitors share the IP limit while retaining account
quotas. An independent `PUBLIC_AI_IP_SECRET` produces the stored pseudonyms.
No raw addresses are written. Expired visitor rows are pruned on admission.

Development evidence remains private to localhost. Production human verification
requires [Turnstile verification](api-security.md#production-guest-verification).
Use the environment kill switch to stop public provider activity without disabling trade statistics.

## Provider budgets

The public provider ledger is shared by localhost and production on the same
Supabase project. It starts a fresh UTC day and retains seven previous days
for late usage records. These are application safety caps. Keep the existing
provider-level quota and billing limits in place. The database enforces
`PUBLIC_AI_FREE_PROVIDER_PERCENT` (default 70%, maximum 99%) and
`PUBLIC_AI_PRO_PROVIDER_PERCENT` (default 100%) as additional ceilings
on each shared cap. Pro can draw from remaining shared capacity. Existing
shared usage at migration time counts toward the Free ceiling for that day.

| Setting | Daily default |
| --- | ---: |
| `PUBLIC_AI_GEMINI_CALLS` | 10 |
| `PUBLIC_AI_GEMINI_INPUT` | 150,000 estimated input tokens |
| `PUBLIC_AI_GEMINI_OUTPUT` | 20,000 reserved output and thinking tokens |
| `PUBLIC_AI_EMBEDDING_CALLS` | 200 |
| `PUBLIC_AI_EMBEDDING_TOKENS` | 50,000 |
| `PUBLIC_AI_PINECONE_QUERIES` | 200 |
| `PUBLIC_AI_PINECONE_READS` | 5,000 reserved read units |

Gemini reserves serialized input bytes as a conservative token estimate and
reserves an output allowance plus a thinking margin. It records usage metadata
when returned. Pinecone reserves tokenized query input for each embedding
attempt and `PUBLIC_AI_PINECONE_READ_ESTIMATE` read units per query attempt
(default 25). It records actual embedding tokens and read units when reported.
Usage above an estimate is charged to the originating window. Provider
quota can be spent outside this application, and actual usage can exceed an
estimate on a call already in progress.

Before enabling public traffic, compare these settings with the active
project limits and usage. In Google AI Studio, confirm the model selected
by `TRADE_EXPLANATION_MODEL` (default `gemini-3.5-flash-lite`), project tier,
requests per minute and day, token throughput, and any spending limit.
Check the Pinecone Starter project's remaining query read units, embedding
token throughput and monthly E5 allowance, and consumption from development
and operator indexing. The data-plane credential verifies index readiness
and namespace inventory. Account-level allowances need console verification.
Also confirm the shared admitted-per-day and in-flight limits against
hosting concurrency and traffic. [Gemini limits](https://ai.google.dev/gemini-api/docs/rate-limits)
[Pinecone limits](https://docs.pinecone.io/reference/api/database-limits/rate-limits) Existing provider limits need no billing
upgrade for this change. Regulation answer caches include the private corpus
namespace. Local coffee AI cache entries are scoped separately from shared
published answers. Cache hits reserve provider usage only for calls they
actually make, such as regulation retrieval before a Gemini cache lookup.

## Monitoring and retention

The existing runtime log emits JSON with a UTC timestamp, event name,
and allowlisted operational context. Events include guest creation,
invalid cookies, verification failure, admissions, rate and lease
rejections, shared capacity, provider usage and failures, retired admin
route access, quota store failures, and the explicit kill switch on its
first observed request in a process. It includes no full questions,
cookies, guest IDs, network addresses, credentials, or upstream bodies.
Vercel Hobby retains runtime logs for one hour. [Vercel runtime logs](https://vercel.com/docs/logs/runtime)
For local files or
operator exports, configure rotation or deletion within seven days.
Daily aggregates in Supabase outlive short hosting log windows.

Run `npm run ai:usage` with existing operator credentials. It reports
admitted requests, quota and concurrency rejections, Gemini and Pinecone
usage, embedding usage, global capacity, active leases, and recorded
provider failures for the current UTC day. A request admitted before
hitting a provider cap appears in both totals. Authentication, body, and
origin rejections before admission are visible in the HTTP status or
runtime logs and are outside the quota rejection total. Provider failures
during a store outage remain visible in logs even if aggregation fails.
Remaining capacity uses the operator command's limit environment, so run
it with the same settings as the runtime when checking non-default caps.
Reported usage is provider-reported; accounted usage incorporates
reservations and can be higher.

Active visitor windows retain their original expiration. Traffic prunes
expired visitor windows, verification records and leases in bounded
batches. Daily request, provider and outcome aggregates keep seven days
by default. Use `npm run ai:usage -- --cleanup --keep-days=3` to purge
inactive pools or keep a shorter aggregate history. Each pass removes
at most 100 expired counters and 100 expired leases per pool. It cannot
touch active windows or any corpus records. Backlogs are removed over
multiple passes. No dedicated cleanup scheduler is required.

Successful requests add structured log lines, without additional
database round trips. Rejections increment an aggregate inside the
existing quota transaction. A failed provider call attempts one
best-effort aggregate write with a 750 ms deadline. Expired leases
never block admission while cleanup catches up.
