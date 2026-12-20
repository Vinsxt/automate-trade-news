# API and backend authorization

| Class | Entry point | Backend authorization |
| --- | --- | --- |
| Public read-only | Landing catalog, rankings, product and market pages, methodology, and regulations form | Published BPS release and product data through the Supabase reader. Path and query selectors use the product, market, and release allowlists. |
| Account research | `POST /api/regulations/ask` and `/api/regulations/search` | Verified Google account, shared admission and provider budgets, and a server-selected corpus. Production uses the scoped reader and approved production publications. |
| Account verification | `GET /api/guest/session`, `POST /api/guest/session` | Account status and quota, with account-bound production proof after successful Siteverify. |
| Account research | `POST /api/ai/coffee-outlook/[snapshot]` and `/api/ai/coffee-comparison/[snapshot]` | Verified Google account, shared admission and provider budgets, published snapshot selector, and the server model allowlist. |
| Account research | `POST /api/ai/freight-quote`, `/api/ai/buyer-offer`, `/api/ai/shipment-readiness` | Strict anonymous issue schemas. AI work requires a verified Google account and shared admission and provider budgets. Single-choice results are deterministic. |
| Administrative, retired HTTP | `POST /api/admin/ingest`, `POST /api/ai/analyze`, `GET /api/trade` | HTTP 410. The detached handlers and unused token-entry component were removed. |
| Internal server-only | `src/lib/bps/reader.ts`, `src/lib/regulations/hybrid/runtime.ts`, `src/lib/ai/public-limits.ts`, `src/lib/ai/coffee-analysis-store.ts`, Gemini selection and Pinecone query helpers | Data and credentials stay on the server. The runtime selects fixed destinations, datasets and provider operations before processing user input. |
| Administrative | `scripts/backfill-*.ts`, `scripts/generate-explanations.ts`, `scripts/ingest-*.ts`, `scripts/inspect-regulation-validity.ts`, `scripts/extract-regulations.ts`, `scripts/reconcile-regulations.ts`, `scripts/regulation-vectors.ts`, and `scripts/publish-ranked.ts` | Operator CLI uses the existing scoped source policy and operator credentials. Ingestion, downloads, extraction, review, publication and vector mutations have no HTTP trigger. |

The Proxy refreshes the Supabase session on `/account`. API handlers verify
the [Google account](account-auth.md) independently. Sign-in grants no operator
permissions. Production AI also requires an exact configured HTTPS
`PUBLIC_AI_ORIGIN`, matching Host and Origin, a platform-owned IP header and
account-bound Turnstile proof. The legacy guest cookie alone grants no access.
See [rate limits](ai-rate-limits.md).

## Data and provider boundaries

- Public Supabase reader grants remain limited to published trade data. The
  `public_ai_runtime` role uses an expiring, project-signed
  `PUBLIC_AI_SUPABASE_JWT` for quota RPCs and the BPS coffee cache. It cannot
  read the regulation corpus or run ingestion or publication RPCs. Supabase
  verifies the JWT signature. The loopback launcher may still use the existing
  operator credential for development corpus work.
- The `regulation_search` role can only see production namespace publications
  and reviewed, active evidence from eligible public sources. The private
  `regulations` Storage bucket and quarantine records remain operator-only.
  The corpus role cannot read the private answer cache or invoke its mutation
  RPCs. Privileged SQL uses explicit grants, RLS, and fixed search paths.
- Production and loopback research use server-selected Pinecone namespaces.
  Production only queries revisions approved in Supabase. The request budget,
  scoped corpus reader, and server-only credentials limit public access.
  See [production hybrid retrieval](#production-hybrid-retrieval).
  The private answer cache and its legacy meter are scoped to loopback.
- JSON bodies are bounded to 8 KiB and parsed as strict UTF-8. Zod rejects
  unrecognized keys, invalid HS codes and dates, and client retrieval or provider
  settings. Follow-ups submit a new question. The server accepts no caller-supplied
  history, document ID, URL, model, pagination, namespace, or token limit.
- AI output is validated against supplied evidence and rendered as text.
  Source links use validated HTTPS government citations. Search responses omit
  internal document and chunk IDs. Remote downloads are
  restricted to the existing crawler allowlists, not request URLs. The app's
  redirects use fixed routes and published selectors.

## Response and credential handling

API and guest-specific responses use `no-store`. Keep signing material, provider
credentials, Turnstile secrets, and database tokens in the
server environment. The only `NEXT_PUBLIC_` settings are the Supabase project URL
and reader key. Never reuse a signing key as a database token.

Production sets CSP, HSTS, nosniff, referrer, frame, and permissions headers.
The CSP allows the Turnstile script and frame origin in production. It blocks inline handlers and
`unsafe-eval`, and permits Next.js inline bootstrap scripts and required inline
styles. Per-request script nonces are incompatible with the current partial
prerendering setup. Development alone allows `unsafe-eval` for local tooling.
[Next.js CSP guidance](https://nextjs.org/docs/app/guides/content-security-policy#without-nonces)

## Production guest verification

Use the [deployment sequence](#production-deployment) for configuration and activation.

Research requires a [Google account](account-auth.md). The first production research
question triggers the official widget when the signed proof for that account is
missing or expired. The proof lasts seven days and cannot grant an AI allowance
without the corresponding Supabase account. Key rotation preserves the original
expiration. Production rejects Cloudflare’s official dummy credentials.
Loopback requires the account and skips Turnstile.

The verification endpoint reserves a SHA-256 token digest atomically before
[calling Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
A reservation expires after ten minutes, longer than Cloudflare's five-minute
token lifetime. It allows 12 attempts per ten minutes per pseudonymous IP or
IPv6 /64 and 600 attempts per UTC hour across the deployment. A failed or timed
out verification requires a fresh token. Production research keeps its existing
IP, global, concurrent and provider budgets. Account days reset at midnight
Asia/Jakarta. Provider and deployment-wide daily counters reset at midnight UTC.

## Production hybrid retrieval

Pinecone Starter is the selected plan. Its API keys have project-wide
permissions. Development and production namespaces provide logical
isolation. The application fixes the production index and namespace and
allows only bounded query embeddings and vector queries. Supabase
publication records and RLS authorize each hydrated chunk. Pinecone
metadata is used for filtering and matching. Production never accepts
index names, namespaces, vector IDs or arbitrary provider filters from
the visitor.

Use a separate Pinecone key for production so it can be rotated or
revoked independently. Set `REGULATION_PRODUCTION_PINECONE_KEY` in the
server deployment secrets. Both keys retain project-wide privileges.
A stolen key can read or modify development and production vectors;
index deletion protection helps prevent accidental deletion and can be
disabled by a privileged key. Keep the key out of client configuration,
responses, and logs. No paid Pinecone plan is required.
[Pinecone API key permissions](https://docs.pinecone.io/admin/projects/manage-api-keys)

The shared provider budget meters production embeddings and vector queries.
The public regulation routes fail closed without the production Pinecone key,
pinned tokenizer, scoped corpus role, available quota store, valid budgets,
and a production publication matching the configured index and model.
A temporary semantic provider failure can fall back to authorized Supabase
keyword results. An upstream Pinecone credential rejection closes research.

## Production deployment

### Environment configuration

| Scope | Existing settings |
| --- | --- |
| Published trade data | `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Local research | The published data settings, `SUPABASE_SERVICE_ROLE_KEY`, `PINECONE_API_KEY` or optional `REGULATION_SEARCH_PINECONE_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_NAMESPACE=indonesia-export-regulations-dev`, `PINECONE_PLAN=starter`, and the pinned `REGULATION_E5_TOKENIZER` |
| Public production identity and budgets | `ACCOUNT_AUTH_ORIGIN`, `GUEST_SESSION_SECRET`, `PUBLIC_AI_IP_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `PUBLIC_AI_ORIGIN`, `PUBLIC_AI_TRUST_VERCEL`, and `PUBLIC_AI_SUPABASE_JWT` |
| Public production retrieval | `REGULATION_SEARCH_SUPABASE_JWT`, `REGULATION_PRODUCTION_PINECONE_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_PLAN=starter`, and `REGULATION_E5_TOKENIZER=.deploy/e5-tokenizer.json`. The runtime selects the fixed production namespace. |
| Activation and grounded answers | `PUBLIC_AI_ENABLED` gates public research. Set `GEMINI_API_KEY` for Gemini-backed routes and `REGULATION_ANSWERS_ENABLED=true` for grounded regulation answers. Evidence-only research is available with generation disabled. |
| Optional overrides | `GUEST_SESSION_PREVIOUS_SECRET` during rotation, `TRADE_EXPLANATION_MODEL`, and the existing [quota and provider overrides](ai-rate-limits.md). The application supplies finite defaults. |
| Private operator only | `SUPABASE_SERVICE_ROLE_KEY`, the operator `PINECONE_API_KEY`, and crawler or BPS ingestion credentials. Keep them out of the deployed web runtime. |

Use separate expiring JWTs signed for the Supabase project. Their roles
must be `public_ai_runtime` and `regulation_search`, respectively.
Signing and IP pseudonymization each need an independent 32-byte secret
encoded as hexadecimal. Local development skips Turnstile.

### Sequence

1. Confirm the actual Vercel plan permits the intended use. Hobby is for
   personal non-commercial use. Verify Node.js Function limits, response
   duration, bundle size, and log retention in the selected project. Confirm
   Gemini and Pinecone quotas as described in the [budget runbook](ai-rate-limits.md#provider-budgets).
   [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Function limits](https://vercel.com/docs/functions/limitations)
2. Configure the environment above for **Production** and set
   `PUBLIC_AI_ENABLED=false` and `PUBLIC_AI_TRUST_VERCEL=false` initially.
   Confirm previews have no production secrets. Put the checked tokenizer
   at the traced server-only path during the build.
3. Confirm the target Supabase project. Apply pending migrations in ledger
   order, including account admission, verification and monitoring, and check RLS,
   the private bucket, and `npm run ai:usage`.
4. Provision scoped database credentials and the server-only Gemini and
   production Pinecone keys. Confirm Pinecone deletion protection and use
   a separately revocable production key.
5. Register a managed Cloudflare Turnstile Free widget for the exact production
   hostname. Use its live credentials and set the exact HTTPS
   `PUBLIC_AI_ORIGIN` without a trailing slash. The expected action is
   `guest_session`. [Turnstile plans](https://developers.cloudflare.com/turnstile/plans/)
6. After corpus review, use the [operator publication procedure](regulations/vectors.md#publish-approved-vectors).
   Verify the production publication and matching index records before any
   public rollout.
7. Deploy with research disabled. Verify trade browsing, retired admin
   routes, and failed guest issuance and regulation requests.
8. Confirm HTTPS and exact Host and Origin on the real ingress. Verify Vercel
   overwrites the client IP header through every allowed entry point. Then
   set `PUBLIC_AI_TRUST_VERCEL=true`. Current runtime trust is limited to a
   Vercel production deployment. [Vercel request headers](https://vercel.com/docs/headers/request-headers)
9. On an access-restricted production deployment, temporarily enable research
   for an authorized smoke test. Verify Turnstile, cookie reuse, readable quota
   and reset, production hybrid results, citations, Gemini, and logged provider
   usage. Confirm preview routes, manipulated headers, unauthorized evidence,
   and quota exhaustion stay blocked. Keep the public origin disabled if it
   cannot be access-restricted during these checks.
10. Enable public research only after the operator confirms the hosted gates,
    approved publications, and budget controls. Watch logs and the operator
    usage summary during first traffic.

For the production build, stage the public pinned tokenizer in `.deploy` using
the [extraction runbook's pinned download](regulations/extraction.md#setup),
then run `npm run build -- --webpack`. Verify its SHA-256 against
`loadE5Counter` before rollout. Next.js traces it into the two regulation route
bundles. Keep it outside `public/` and out of Git. CI can build without it.

### Shutdown and rollback

Set `PUBLIC_AI_ENABLED=false`, redeploy the affected production environment,
and verify guest issuance and research now return 503 while trade browsing
works. If a credential leaked, revoke and rotate it. If evidence is incorrect,
withdraw its Supabase publication before any vector cleanup. If a release
regresses, use the last verified deployment with the switch closed. Roll
database functions forward to their prior definitions only if necessary,
preserving grants and quota tables. Re-run the hosted gates before reopening.

## Hosted guest quota migration recovery

The next two sections describe historical migration states. Do not restore
pre-account RPCs over account admission or subscription entitlements.

The hosted development database recorded
`20261205162433_turnstile_guest_sessions`. It adds two invoker functions and
updates admission to return quota. Its new cleanup runs only when verification
is called and only removes expired entries in the verification pool. Existing
usage counters, trade and regulation data, RLS, and private Storage are
preserved.

Keep `PUBLIC_AI_ENABLED` closed in production during recovery. If the
migration needs reversing, the database operator should apply a reviewed
forward migration in one transaction to restore the prior
`admit_public_ai` body from `20261205110112_public_ai_limits.sql` with
`CREATE OR REPLACE`, preserving its grants. Remove the two new function
signatures after restoring admission. Keep the counter and lease tables and
their rows. The previous application revision can resume research without
the quota read. Verify the admission grants, private bucket, RLS, and active
counters again. Keep the applied migration in the ledger.

## Security monitoring before activation

Hosted development applied `20261207105653_public_ai_monitoring`.
If rollback is required, close the public switch. Restore the previous
`admit_public_ai` and `reserve_guest_verification` bodies from the guest
session migration and `reserve_public_ai_provider` from the public limits
migration in one operator-reviewed transaction. Preserve grants and data.
Remove the two new monitoring functions after restoring the callers, keep
the ledger entry, and recheck admission and the private bucket.

Local HTTP and browser checks plus isolated SQL and controlled-provider
fixtures exercise these boundaries without production activation. A
four-request localhost sample on 7 December 2026 returned hybrid results
and two citations each time, with no semantic fallback or Pinecone timeout.
Pinecone query time was 2.28–2.57 seconds. The full semantic stage took
6.74–8.77 seconds for the three cached answers and 6.52 seconds for the
one generated answer. The cache reuses the grounded answer after
retrieval, so these cache hits still used Pinecone. This small sample
does not establish a production latency or timeout rate.
