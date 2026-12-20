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

Only three distinct signed guest IDs can start research globally each Jakarta
calendar day. The first admitted question takes a slot until 00:00 WIB, even
if the answer credit is refunded. Verification and browsing take no slots.
An admitted guest can retry subject to the existing limits. Clearing cookies
can consume another slot. Anonymous IDs do not identify unique people.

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

The trial searches approved evidence first. It can return a complete direct
answer or excerpts with Gemini disabled. If enabled, Gemini 3.5 Flash-Lite
uses one candidate and no SDK retries. The trial keeps the existing Pinecone
Starter hybrid retrieval and multilingual E5 query embedding.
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
| `REGULATION_PRODUCTION_PINECONE_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_PLAN=starter` | Server-only runtime key and existing index. Starter supports project-wide `All` keys only. The application enforces the production namespace and Supabase publication filter. Leave the key unset until the credential boundary is accepted for the intended test or release. |
| `REGULATION_E5_TOKENIZER=.deploy/e5-tokenizer.json` | Place the pinned, checksum-verified asset in the build workspace before deployment. The Git branch ignores this local artifact. See [tokenizer setup](extraction.md#setup). |
| `GEMINI_API_KEY`, `REGULATION_ANSWERS_ENABLED=true` | Optional. Keep Gemini off for the first retrieval-only smoke test. To enable it later, use a server-side key from the approved Google project. Leave `TRADE_EXPLANATION_MODEL` unset or pin `gemini-3.5-flash-lite`. Existing provider caps may be lowered. |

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

## Hosted rollout readiness, 13 December 2026

The hosted `automate-trade-news` project has all 31 preceding repository
migrations. The only pending migration is `20261213114844`. It adds one ledger,
an invoker role and three trial RPCs. It preserves existing entitlements,
account quotas, corpus data and private Storage. The new role can update trial
and verification counters and shared provider totals through the scoped RLS
policy. It cannot access account allowance RPCs or regulatory content. Compare
the ledger and effective grants again after the approved migration.

- **Gemini budget approved.** AI Studio shows the intended `automate-trade-news`
  project on Free tier. The Flash-Lite limits shown were 15 RPM, 250,000 input
  TPM and 500 RPD. The 28-day chart shows historical peaks. Confirm the key's
  project and the current-day provider usage before the smoke test. The approved
  USD 0.8844 reservation ceiling requires neither a purchase nor a billing
  change. The separate shared application ledger already reached 10/10 calls
  for its UTC day, which resets at 07:00 Jakarta on 14 December 2026. Do not
  reset that ledger. Trial consumption remains zero.
  [AI Studio rate limits](https://aistudio.google.com/rate-limit) ·
  [Shared application limits](../ai-rate-limits.md#provider-budgets)
- **Publication pending.** PMK 155/PMK.04/2022 is the sole initial candidate.
  The reviewed body has 77 chunks covering customs declarations and supporting
  documents. The withheld form pages remain excluded. After approval, run the
  read-only preflight and confirm current applicability and the actual index
  metadata. A clean copy uses up to three batches at the current batch size of
  32 and consumes no embedding tokens. Publication uses Pinecone reads for
  verification and writes for the vector payload. Confirm the console's current
  Starter headroom before the copy. The application ledger does not measure
  account-wide Pinecone usage or billing.
  [Official regulation](https://jdih.kemenkeu.go.id/dok/155-pmk-04-2022/files) ·
  [Pinecone metering](https://docs.pinecone.io/guides/cost/understand-cost)
- **Pinecone credential scope.** Starter supports project-wide `All` keys only.
  A separate revocable key still grants access to the shared index and both
  namespaces if disclosed. The application and Supabase publication checks
  enforce evidence isolation for requests through GTI. Do not treat the
  application filter as a read-only Pinecone credential. Keep the runtime key
  unset pending the release decision. The Pinecone console required sign-in,
  so remaining provider-wide usage was unverified.
  [Pinecone API key permissions](https://docs.pinecone.io/admin/projects/manage-api-keys#create-an-api-key)
- **Production remains closed.** Vercel has zero deployments, only the two public
  Supabase variables, and automatic Git deployments disabled. A local
  `vercel build --prod --standalone` using project settings only physically
  bundled the checksum-verified tokenizer in `api/regulations/ask.func`.
  The asset was absent from public static output. Keep secret and signing
  material out of every build artifact. Obtain the two
  expiring scoped JWTs from the existing authorized project signer after the
  migration. A 24-hour lifetime is sufficient for the controlled test. Confirm
  both role claims and expiries. Remove the short-lived test tokens from Vercel
  after the test. Keep any signing key outside Vercel. The exact variables are
  listed above.
- **Controlled ingress.** Prepare a managed Free Turnstile widget for exactly
  `gti-preview.vercel.app` and verify `guest_session` at Siteverify. For a
  separately authorized hosted smoke test, confirm that Vercel Authentication
  protects **All Deployments** for this project, including the production alias,
  before deploying. Verify anonymous access is rejected with the kill switch
  closed before enabling provider calls for the authorized tester. Vercel now
  offers this scope on Hobby. This protection does not establish commercial
  hosting eligibility. Leave the existing settings in place until release
  authorization is given.
  [Vercel production protection](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan) ·
  [Turnstile hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/)

For the protected smoke test, record the shared and cumulative counters before
the first request. Use three narrow PMK 155 questions covering the PEB filing
requirement, supporting documents, and whether a named exception applies. Use
at most three additional requests for insufficient evidence, clarification and
a partial result. Stop at six admitted live requests, sooner if the provider
or shared budget runs short. Check the remaining balance after every request.
Use the existing PostgreSQL and mocked-provider fixtures for quota exhaustion,
provider outage, parallel requests and duplicate settlement. Compare reserved
and observed usage after the smoke test, leave the counters intact, and set
`PUBLIC_AI_ENABLED=false` before considering public access.

## Proposed Indonesian policy wording for owner review

**Syarat dan Ketentuan**

> Uji coba mencakup sebagian peraturan ekspor Indonesia yang telah ditinjau.
> Hasil dapat tidak lengkap dan bukan nasihat hukum. Periksa sumber resmi dan
> konfirmasikan ketentuan yang berlaku untuk pengiriman Anda. Selama uji coba,
> hanya tiga sesi tamu per hari yang dapat memulai riset di seluruh situs.
> Pertanyaan pertama yang diterima memakai satu slot hingga pukul 00.00 WIB,
> termasuk jika kredit dikembalikan. Setiap sesi tamu dan jaringan mendapat
> maksimal tiga kredit jawaban selama masa uji coba. Pengguna pada
> jaringan yang sama dapat berbagi batas tersebut. Kredit berkurang hanya untuk
> jawaban yang cukup lengkap dan didukung sumber. Permintaan klarifikasi dan
> jawaban yang gagal atau tidak lengkap tetap tunduk pada batas percobaan dan
> kapasitas layanan.

**Kebijakan Privasi**

> Cloudflare Turnstile memverifikasi penggunaan oleh manusia. Kami menggunakan
> cookie sesi tamu dan hash alamat jaringan dengan kunci rahasia untuk menegakkan
> batas pemakaian. Catatan kuota menyimpan pengenal tersebut dan hasil
> permintaan selama uji coba dan rekonsiliasi. Pertanyaan dan kutipan peraturan
> dapat dikirim ke Google Gemini. Teks penelusuran dapat dikirim ke Pinecone.
> Google dapat menggunakan masukan dan keluaran pada layanan Gemini gratis
> untuk meningkatkan produknya, termasuk melalui peninjauan manusia. Jangan
> masukkan data pribadi, informasi sensitif, atau informasi usaha rahasia.

[Ketentuan Gemini API](https://ai.google.dev/gemini-api/terms)

## Follow-up for registered Free and Pro plans

Before commercial launch, extend outcome-based accounting to registered
research. Reserve account credits atomically and settle only sufficiently
complete, grounded answers. Restore credits for incomplete or failed results
while keeping rate-limit attempts and actual provider usage. Cover retries,
disconnects and ambiguous settlement before releasing the change.

## Retrieval-first evaluation, 13 December 2026

The previous trial required a Gemini key at admission. For eligible ambiguous
questions it could call Gemini once before search for hints. On an uncached
answer with evidence it could call again to select already validated excerpts.
Query ideas are optional and ranking, legal filters, evidence construction,
takeaways and citation rendering are server code. Gemini does not write the
legal claims. The earlier 54 live development requests recorded 20 fresh
Gemini answers, 15 validated cache hits, 19 other outcomes, 51,516 input tokens
and 2,864 output and thinking tokens. The current hosted shared ledger shows
10 Gemini calls, 17,938 input tokens, 897 output tokens and 55 Pinecone queries
at inspection. Shared counters combine routes and do not identify interpretation
versus selection. The overlapping Free rollup is excluded from those totals.
[Historical live evaluation](end-to-end-evaluation.md#live-answers-and-fixes)

Replay of nine existing beginner, reference, scope and coverage questions used
fixed evidence and metered provider fixtures. The baseline ran from `e4c1f29`.
Timings measure local orchestration with mocked latency. Credit outcomes below
are classifications. The disposable PostgreSQL suite verifies actual settlement.

| Mode | Supported | Correctly supported | False supported | Credit releases | Citation references checked | Gemini calls and input/output tokens | Pinecone embeddings, queries, RU | Median local time |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| Baseline | 6/9 | 3/9 | 3/9 | 3/9 | 13/13 | 8, 960/240 | 9/9/9 | 1.17 ms |
| Retrieval-first, optional Gemini | 3/9 | 3/9 | 0/9 | 6/9 | 12/12 | 1, 120/30 | 9/9/9 | 0.44 ms |
| Retrieval-first, no Gemini key | 2/9 | 2/9 | 0/9 | 7/9 | 12/12 | 0, 0/0 | 9/9/9 | 0.22 ms |

Both languages returned complete basic-paperwork answers when both approved
customs clauses were usable under the legal filter. The optional Gemini case
selected the cited checklist for a natural-language Article 12 reference.
Broader beginner or shipment-specific questions can receive excerpts. A
complete filing walkthrough, blanket licensing statements, foreign rules and
unverified product conditions remain outside direct answers. A direct answer
can use keyword evidence if semantic search is degraded and the validated
clauses fully cover the narrow question. The earlier PMK 155 review recorded
document-level effective-date and transition caveats. Confirm provision-level
applicability before expecting credit-bearing answers in the hosted smoke test.

Plain Gemini daily or lifetime exhaustion, upstream 429, timeout and a missing
key preserve available evidence. Gemini reserves usage before a call. An
upstream failure retains that reservation. An uncertain meter write or missing
usage on a successful Gemini response fails closed. The pending migration now
distinguishes ordinary provider capacity from a persisted accounting halt.
A halt stops admission, further reservations and in-flight supported settlement.
The hosted migration is still pending and requires approval of the revised SQL.
Before enabling live Gemini, confirm the account/token limits and exercise the
protected trial with the key unset first.

### Full publication inventory for approval

The [consolidated eligibility list](batch-production-eligibility.md#consolidated-approval-list)
and its [exact extraction manifest](batch-production-approvals.sql) identify
the proposed publication set. It contains 74 approved extractions and 2,780
previously verified compatible vectors, with 41 eligible as indexed and 33
retaining annex exclusions. The two held extractions and separate quarantine
remain private. A read-only hosted check matched all 74 manifest entries and
2,780 chunk IDs against the exact approval, active extraction, PDF hash, stored
receipt, chunk fingerprint and indexed development checkpoint. Production
still has zero publication rows. Historical evidence remains subject to
as-of-date filtering.
The [existing commands](batch-production-eligibility.md#operator-commands)
recheck identity before copying. PMK 155 is the first smoke-test candidate.
Obtain separate authorization for the bulk copy after verifying the first one.

At batches of 32 per document, a clean full copy has 129 batches and requires
zero new embedding tokens. Plan for about 520 RU for source fetch, empty-target
fetch and one visibility query per batch at 1 RU each. Retries and an existing
target can increase reads. At 1.2 KB of metadata and ID per record, 1,024
float32 dimensions imply about 15 MB of new storage and 15,000 WU. Using the
publisher's 10 KB metadata limit gives approximately 40 MB and 40,000 WU as a
planning bound for a clean copy. Measure actual serialized records, upsert
usage and visibility retries when authorized. The existing December operator
ledger records 663,478 E5 tokens, 3,008 vector writes, 862 search requests and
1,133 RU. It is an application meter, with a different scope from provider
billing. [Pinecone cost model](https://docs.pinecone.io/guides/cost/understand-cost)

The owner supplied Pinecone console totals of 437/1,000,000 RU, approximately
15,000/2,000,000 WU, 0.031/2 GB storage and 0.038/1 GB egress. The estimated
copy fits the displayed allowance. Recheck immediately before publication.
Starter's project-wide runtime credential remains a separate release blocker.
[Starter limits](https://www.pinecone.io/pricing/)

## Offline development and owner checks

Use mocked providers for automated RAG checks. Leave live Gemini testing to
the owner. Run the trial SQL suite only on a disposable migrated database.
For the protected preview, omit the Gemini key initially. Pinecone can still
consume quota. Check these questions against the published evidence.

- “Dokumen apa saja yang diperlukan untuk ekspor?” Check source links and
  supporting passages before marking a complete answer correct.
- “What documents are needed to export to Japan?” Indonesian customs evidence
  alone cannot establish Japanese requirements. Expect a scope caveat and
  no answer credit charge for a partial result.
- With three guest IDs already admitted, a fourth must receive HTTP 429 and
  a midnight WIB retry time before retrieval. Check that public pricing
  still loads. Use disposable fixtures for this check to conserve real slots.
