# API and backend authorization

| Class | Entry point | Backend authorization |
| --- | --- | --- |
| Public read-only | Landing catalog, rankings, product and market pages, methodology, and regulations form | Published BPS release and product data through the Supabase reader. Path and query selectors use the product, market, and release allowlists. |
| Guest research | `POST /api/regulations/ask` and `/api/regulations/search` | Verified guest session, shared admission and provider budgets, and a server-selected corpus. Production uses the scoped reader and approved production publications. |
| Guest verification | `GET /api/guest/session`, `POST /api/guest/session` | Session status and quota, with bounded production issuance after successful Siteverify. |
| Guest research | `POST /api/ai/coffee-outlook/[snapshot]` and `/api/ai/coffee-comparison/[snapshot]` | Verified guest, shared admission and provider budgets, published snapshot selector, and the server model allowlist. |
| Guest research | `POST /api/ai/freight-quote`, `/api/ai/buyer-offer`, `/api/ai/shipment-readiness` | Strict anonymous issue schemas. AI work requires a verified guest and shared admission and provider budgets. Single-choice results are deterministic. |
| Administrative, retired HTTP | `POST /api/admin/ingest`, `POST /api/ai/analyze`, `GET /api/trade` | HTTP 410. The detached handlers and unused token-entry component were removed. |
| Internal server-only | `src/lib/bps/reader.ts`, `src/lib/regulations/hybrid/runtime.ts`, `src/lib/ai/public-limits.ts`, `src/lib/ai/coffee-analysis-store.ts`, Gemini selection and Pinecone query helpers | Data and credentials stay on the server. The runtime selects fixed destinations, datasets and provider operations before processing guest input. |
| Administrative | `scripts/backfill-*.ts`, `scripts/generate-explanations.ts`, `scripts/ingest-*.ts`, `scripts/inspect-regulation-validity.ts`, `scripts/extract-regulations.ts`, `scripts/reconcile-regulations.ts`, `scripts/regulation-vectors.ts`, `scripts/publish-*.ts`, and `scripts/snapshot-pilot.ts` | Operator CLI uses the existing scoped source policy and operator credentials. Ingestion, downloads, extraction, review, publication and vector mutations have no HTTP trigger. |

There are currently no Server Actions. The Proxy manages loopback guest cookies and
the individual handlers enforce permissions. Guest identity does not convey
operator permissions. Production public AI requires an exact configured HTTPS
`PUBLIC_AI_ORIGIN`, a matching Host and Origin, a platform-owned IP header,
and a verified guest cookie. See [rate limits](ai-rate-limits.md).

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

1. Create a managed widget on the [Cloudflare Turnstile Free plan](https://developers.cloudflare.com/turnstile/plans/).
   Register the exact production hostname. Turnstile can be used without
   Cloudflare hosting or DNS. The free plan includes unlimited challenges.
2. Apply the guest verification database migration. Configure
   `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, and the dedicated 32-byte hex
   `GUEST_SESSION_SECRET` in the server environment. The public site key is
   returned to visitors who need the widget. Use the site origin in
   `PUBLIC_AI_ORIGIN` without a trailing slash. Siteverify must return that
   origin's hostname and the `guest_session` action.
3. Configure the existing production IP HMAC key and scoped public AI JWT.
   For regulation research, set the expiring `REGULATION_SEARCH_SUPABASE_JWT`
   to a project-signed token for the `regulation_search` role and set
   `PINECONE_INDEX_NAME` to the index name recorded on reviewed production
   publication rows. Only the operator workflow publishes eligible evidence.
4. Confirm the platform-owned IP header on Vercel production before setting
   `PUBLIC_AI_TRUST_VERCEL=true`. Once deployment checks pass, set
   `PUBLIC_AI_ENABLED=true`. The switch remains closed by default.

The first research question triggers the official widget when a session is
needed and resumes after successful validation. Guests use the same cookie for
seven days and verify again after expiration. During signing-key rotation a
valid previous-key cookie is re-signed with its original expiry and guest ID.
Production rejects Cloudflare's official dummy site keys and secrets. Local
loopback continues to issue its automatic development cookie.

The verification endpoint reserves a SHA-256 token digest atomically before
[calling Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
A reservation expires after ten minutes, longer than Cloudflare's five-minute
token lifetime. It allows 12 attempts per ten minutes per pseudonymous IP or
IPv6 /64 and 600 attempts per UTC hour across the deployment. A failed or timed
out verification requires a fresh token. Production research keeps its existing
guest, IP, global, concurrent and provider budgets. Daily request counts and the
UTC reset come from the same database counter used for admission.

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

Before production activation:

1. Review publication rights, validity, product applicability, and annex
   coverage. Copy the approved document vectors with the
   [operator publication command](regulations/vectors.md#publish-approved-vectors).
   Both the Pinecone vectors and the matching Supabase production publication
   must exist before semantic retrieval can use them.
2. Configure the existing guest and Supabase settings above, the production
   Pinecone key, the approved index name, `PINECONE_PLAN=starter`, and a
   deployed copy of the pinned tokenizer at `REGULATION_E5_TOKENIZER`.
   Set the existing Gemini configuration when enabling answer generation.
3. Verify approved hybrid results, official citations, exclusion of private
   and withdrawn evidence, request and provider meters, and keyword fallback.
   Enable public access only after the authorized deployment checks pass.

The shared provider budget meters production embeddings and vector queries.
Missing Pinecone configuration, an empty publication set, or provider
failure disables the semantic path. Approved Supabase keyword retrieval
remains available where the guest gate, corpus role, and budgets permit it.

## Hosted guest quota migration recovery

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

Apply the `public_ai_monitoring` migration to the target database before
public rollout. Check the [usage and retention runbook](ai-rate-limits.md#monitoring-and-retention)
and verify access to the existing application logs. Confirm the trusted
Vercel ingress supplies the configured IP header before enabling IP
trust, and verify Turnstile, scoped database credentials, publication
withdrawal, and Pinecone resource admission on the deployed runtime.

Local HTTP and browser checks plus isolated SQL and controlled-provider
fixtures exercise these boundaries without production activation. A
four-request localhost sample on 7 December 2026 returned hybrid results
and two citations each time, with no semantic fallback or Pinecone timeout.
Pinecone query time was 2.28–2.57 seconds. The full semantic stage took
6.74–8.77 seconds for the three cached answers and 6.52 seconds for the
one generated answer. The cache reuses the grounded answer after
retrieval, so these cache hits still used Pinecone. This small sample
does not establish a production latency or timeout rate.
