# Export regulation answers

The research page at `/regulations` calls `POST /api/regulations/ask`.
The API accepts the same question, date, and filter fields as
[hybrid search](hybrid.md). Retrieval and legal checks run first. Only an
eligible empty search with semantic service available can use optional,
metered Gemini hints for one retry. Narrow questions with complete, current
or historically applicable clauses can receive a direct answer. Other
questions can receive validated selections or official excerpts. The endpoint never crawls sources
in response to a question.

## Configuration

Use the [local research configuration](hybrid.md#local-research) and run
`npm run dev`. Sign in with a [Google account](../account-auth.md) and open
`/regulations` on localhost. The form sends the question
to its own server without an Authorization header. Database and provider
credentials stay on the server. [Production](../api-security.md#production-guest-verification)
also requires account-bound Turnstile proof and uses the approved corpus. Hosted previews
keep research disabled.

Set `REGULATION_ANSWERS_ENABLED=true` with the existing `GEMINI_API_KEY`
to enable generation. Direct answers and evidence-only results work without a Gemini key.

Model selection uses `TRADE_EXPLANATION_MODEL`
and the application's existing model allowlist. Check provider allowances
before enabling hosted traffic. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing/)
and [structured output](https://ai.google.dev/gemini-api/docs/structured-output).

| Server setting | Default |
| --- | --- |
| `REGULATION_ANSWER_DAILY_CAP` | 10 loopback model calls per Pacific calendar day |
| `REGULATION_ANSWER_QUERY_CHARS` | 360 |
| `REGULATION_ANSWER_EVIDENCE_LIMIT` | 6 whole evidence items |
| `REGULATION_ANSWER_CONTEXT_TOKENS` | 6,500, budgeted conservatively using UTF-8 bytes as a proxy |
| `REGULATION_ANSWER_OUTPUT_TOKENS` | 600 |

The shared search rate limit applies before retrieval. An independent
reservation caps model calls. Supabase records reported input and output
tokens. The loopback cache stores validated selections by model, prompt, question
hash and complete evidence for 24 hours. Invalid selections, ordinary model capacity exhaustion and upstream
errors fall back to official excerpts. Metering failures stop processing.

## Evidence and citations

Gemini returns an ordered set of topics with one evidence ID and its
approved takeaway per section. The answer service checks each takeaway
against that specific excerpt, so a real citation cannot be attached to an
invented rate, exemption or other claim. Selected sections preserve the
source wording and applicable conditions. Where a passage lacks reviewed
plain-language wording, the answer directs the reader to the official
excerpt. English questions receive English takeaways. Indonesian source
wording stays in Indonesian.

The `answer` field provides the evidence status and scope summary.
`sections[].content` holds the validated takeaways, and
`sections[].evidenceIds` resolves to the server-built citations.
`generation` distinguishes direct answers, live Gemini, previously validated selections,
and evidence-only output. `retrieval` distinguishes hybrid from keyword
search, including the PostgreSQL-only historical path.

Status and effective dates, missing or conflicting amendments, stale
verification, and commodity coverage gaps appear alongside the answer.
The system keeps unsupported permits and destination rules unresolved.
The coverage reflects the official Indonesian sources ingested into the
corpus. It does not establish real-time applicability.

## Live development evaluation

See the [Task 12 end-to-end evaluation](end-to-end-evaluation.md) for the
before-and-after results, product coverage and provider fault checks.

On 5 December 2026, 17 real HTTP requests used the existing hosted corpus,
Pinecone development namespace, and the configured Gemini model. Six
returned fresh Gemini selections and one returned a validated cached
selection. Seven used complete excerpts after generation or validation
failed. Three insufficient-evidence requests skipped Gemini.

| Question | Retrieval | Response | Evidence state | Total sec | Gemini in / out tokens |
| --- | --- | --- | --- | ---: | ---: |
| How to start exporting | Hybrid | Gemini | Verification needed | 11.4 | 2,434 / 88 |
| Documents for export declaration | Hybrid | Gemini | Verification needed | 17.4 | 2,261 / 84 |
| PEB definition and filing | Hybrid | Excerpts | Verification needed | 11.1 | 2,485 / 102 |
| Export approval vs. registered exporter | Hybrid | Gemini | Verification needed | 17.4 | 2,231 / 32 |
| How export duties work | Hybrid | Excerpts | Verification needed | 10.5 | Unreported |
| Export restrictions | Hybrid | Gemini | Verification needed | 17.3 | 2,805 / 64 |
| Rubber permits | Hybrid | Excerpts | Verification needed | 8.9 | Unreported |
| Crude palm oil export duty | Hybrid | Gemini | Verification needed | 16.6 | 2,452 / 139 |
| Crude palm oil restrictions | Hybrid | Excerpts | General only | 9.5 | 2,771 / 217 |
| Wooden furniture documents | Hybrid | Gemini | Verification needed | 10.4 | 2,606 / 134 |
| Green coffee documents | Hybrid | Excerpts | General only | 11.7 | Unreported |
| Passenger tyre permits | Hybrid | Excerpts | General only | 18.9 | 2,766 / 139 |
| Exact PMK 155 Pasal 2 | Hybrid | Validated cache | Verification needed | 7.1 | 0 / 0 |
| Rubber as of 1 December 2024 | Keyword | Excerpts | General only | 10.6 | 2,788 / 139 |
| Planet Mars | Hybrid | Insufficient | Insufficient | 7.7 | 0 / 0 |
| Unsupported HS 854231 | Hybrid | Insufficient | Insufficient | 7.9 | 0 / 0 |
| Held coffee regulation | Hybrid | Insufficient | Insufficient | 7.0 | 0 / 0 |

This matrix reported 25,599 Gemini input tokens and 1,138 output and thinking
tokens. Three provider failures did not return token metadata. A real phone
browser submission for HS 400122 separately returned a fresh Gemini answer,
preserved the selected HS code, and opened its official citations.

After adding the bounded repair, a live recheck returned validated Gemini
answers for PEB, green coffee, and historical rubber. Coffee and historical
rubber remained general-only. The recheck used 8,010 reported input tokens
and 613 output and thinking tokens. End-to-end times were 17.7 s, 16.7 s
and 9.3 s, respectively.

| Measured stage | Median | Measurement |
| --- | ---: | --- |
| Query embedding | 426 ms | 16 Pinecone inference requests |
| Pinecone vector retrieval | 2,288 ms | 16 Pinecone query requests |
| PostgreSQL through Supabase | 9,016 ms | Sum of per-request Data API durations, including quota calls. Parallel requests overlap. |
| End-to-end retrieval | 7,759 ms | Wall time including validity, ranking, and evidence hydration |
| Evidence construction | 1.2 ms | Whole excerpt selection and deterministic response construction |
| Gemini | 3,792 ms | 13 attempts, including failures |
| Total | 10.64 s | All 17 responses, range 6.97–18.92 s |

The private response reports timings with `Server-Timing` and usage when
Gemini reports it. The research endpoints reject cross-origin requests.

### Manual source checks

- The introductory answer's PEB claim matches PMK 155/PMK.04/2022 Pasal 2. The document checklist matches Pasal 12(4), which lists invoice, packing list, bill of lading or air waybill, plus other required documents. [Official PDF p. 4](https://peraturan.go.id/files/bn1115-2022.pdf#page=4) · [Official PDF p. 11](https://peraturan.go.id/files/bn1115-2022.pdf#page=11)
- The browser rubber answer's TPP SIR claim matches Permendag 1/2026 Pasal 4(1) for the grades listed in Pasal 2. Its qualifier points to the amended Pasal 13 exceptions. [Original PDF p. 4](https://peraturan.go.id/files/permendag-no-1-tahun-2026.pdf#page=4) · [Official amendment](https://peraturan.go.id/files/permendag-no-26-tahun-2026.pdf)
- The palm answer identifies PMK 38/2024 Annex C, PDF p. 15, row 6, for CPO tariff line 1511.10.00. Its wording directs the reader to the amended schedule and gives no current rate. [Official PMK 38/2024 record](https://jdih.kemenkeu.go.id/dok/pmk-38-tahun-2024/files) · [Official PMK 68/2025 amendment](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025/summary)
- The wooden furniture answer matches the V-Legal table header and the verified tariff lines in Annex III, PDF p. 510. It gives no cross-product applicability claim. [Official PDF p. 510](https://peraturan.go.id/files/permendag-no-5-tahun-2026.pdf#page=510)

The development corpus still has unresolved legal metadata. A verified
line match can carry a verification-needed label. Green coffee's held
rules stayed out of the answer, and the historical test left the 2026
rubber requirement outside the requested date. The broad licensing and
restriction cases surfaced relevant source material for review.
