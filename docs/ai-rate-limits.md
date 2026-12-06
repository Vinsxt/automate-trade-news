# Public AI usage and provider limits

The regulation search and answer endpoints share admission with the coffee
outlook, coffee comparison, freight quote, buyer offer, and shipment readiness
AI checks. Reviews with an obvious deterministic answer skip external work.
The legacy ingestion and analysis endpoints remain retired. Published trade
statistics and local-only export-plan calculations stay available.

## Admission

Configure limits with the server-only setting names below. Values are positive
integers. The UTC quota windows start at midnight, the top of the hour, and
the top of the minute. The same limits apply to cached responses and follow-up
or retry requests. Once admitted, a request takes one expiring lease for both
its guest and its deployment pool. A 90-second lease covers the route deadlines
and expires after a process or connection failure.

| Production setting | Production | Loopback setting | Loopback |
| --- | ---: | --- | ---: |
| `PUBLIC_AI_GUEST_DAY` | 5 | `PUBLIC_AI_LOCAL_GUEST_DAY` | 200 |
| `PUBLIC_AI_IP_HOUR` | 20 | `PUBLIC_AI_LOCAL_IP_HOUR` | 200 |
| `PUBLIC_AI_GUEST_MINUTE` | 2 | `PUBLIC_AI_LOCAL_GUEST_MINUTE` | 10 |
| `PUBLIC_AI_GUEST_ACTIVE` | 1 | `PUBLIC_AI_LOCAL_GUEST_ACTIVE` | 3 |
| `PUBLIC_AI_GLOBAL_DAY` | 200 | `PUBLIC_AI_LOCAL_GLOBAL_DAY` | 300 |
| `PUBLIC_AI_GLOBAL_ACTIVE` | 5 | `PUBLIC_AI_LOCAL_GLOBAL_ACTIVE` | 5 |

The existing coffee analysis cap defaults to one attempt for production and
operator runs. `COFFEE_AI_LOCAL_DAILY_CAP` defaults to six for loopback
tests of all five trade AI paths. These are ceilings on the same daily
attempt counter. All provider budgets below apply independently.
Move any custom visitor limits that were intended only for local use to the
corresponding `PUBLIC_AI_LOCAL_*` settings.

HTTP 429 includes `error.code`, the UTC `error.resetAt`, and `Retry-After`.
A lease denial gives its expiry as a conservative retry time. A release can
make space earlier. Missing database access fails closed with HTTP 503.

## Deployment and IP

Local loopback requests use one stable local network bucket. Production
requires a valid signed guest cookie, `PUBLIC_AI_ENABLED=true`, and
`PUBLIC_AI_TRUST_VERCEL=true` on a Vercel production deployment. Enable IP trust
only after verifying that the deployed ingress overwrites
`x-vercel-forwarded-for` and that no alternate entry point can inject it. Set the exact HTTPS site
origin in `PUBLIC_AI_ORIGIN` and an expiring project-signed
`PUBLIC_AI_SUPABASE_JWT` for the `public_ai_runtime` database role. The
server ignores other forwarding headers for production IP identity and rejects
lists or invalid addresses. It groups IPv6 by /64 and treats IPv4-mapped IPv6
as IPv4. Shared-network visitors share the IP limit while retaining guest
quotas. An independent `PUBLIC_AI_IP_SECRET` produces the stored pseudonyms.
No raw addresses are written. Expired visitor rows are pruned on admission.

Development evidence remains private to localhost. Production guest issuance
requires [Turnstile verification](api-security.md#production-guest-verification).
Use the environment kill switch to stop public provider activity without disabling trade statistics.

## Provider budgets

The public provider ledger is shared by localhost and production on the same
Supabase project. It starts a fresh UTC day and retains seven previous days
for late usage records. These are application safety caps. Keep the existing
provider-level quota and billing limits in place.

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

Check the active project limits in Google AI Studio and the Pinecone console
before enabling public traffic. Pinecone and Gemini caps vary by project,
model, plan, and current usage. Existing provider limits need no billing
upgrade for this change. Regulation answer caches include the private corpus
namespace. Local coffee AI cache entries are scoped separately from shared
published answers. Cache hits reserve provider usage only for calls they
actually make, such as regulation retrieval before a Gemini cache lookup.
