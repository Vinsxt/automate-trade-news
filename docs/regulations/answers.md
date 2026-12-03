# Export regulation answers

The research page at `/regulations` calls `POST /api/regulations/ask`.
The API accepts the same question, date, and filter fields as
[hybrid search](hybrid.md). It validates legal applicability before asking
Gemini to organize the evidence by topic. The endpoint never crawls sources
in response to a question.

## Configuration

Apply the regulation migrations and configure
`REGULATION_SEARCH_SUPABASE_JWT` as described in the
[hybrid search runbook](hybrid.md). The browser sends the question to its
own server. Database and provider credentials remain on that server.
The page can return evidence-only answers before Gemini is enabled.

Set `REGULATION_ANSWERS_ENABLED=true` with the existing `GEMINI_API_KEY`
to enable generation. Model selection uses `TRADE_EXPLANATION_MODEL`
and the application's existing model allowlist. Check provider allowances
before enabling hosted traffic. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing/)
and [structured output](https://ai.google.dev/gemini-api/docs/structured-output).

| Server setting | Default |
| --- | --- |
| `REGULATION_ANSWER_DAILY_CAP` | 10 model calls per Pacific calendar day |
| `REGULATION_ANSWER_QUERY_CHARS` | 360 |
| `REGULATION_ANSWER_EVIDENCE_LIMIT` | 6 whole evidence items |
| `REGULATION_ANSWER_CONTEXT_TOKENS` | 6,500, budgeted conservatively using UTF-8 bytes as a proxy |
| `REGULATION_ANSWER_OUTPUT_TOKENS` | 600 |

The shared search rate limit applies before retrieval. An independent
reservation caps model calls. Supabase records reported input and output
tokens. The cache stores validated selections by model, prompt, question
hash and complete evidence for 24 hours. An invalid, unavailable, or
over-budget model response falls back to official excerpts.

## Evidence and citations

Gemini returns topic labels and evidence IDs. The server checks the
identifiers and rejects selections that lack supporting terminology for
the chosen topics. It renders the complete passages and builds citation
links from verified source metadata. English questions receive English
headings and guidance. Quoted Indonesian source wording stays in Indonesian.
Original excerpts and neighboring passages are available to expand.

Status and effective dates, missing or conflicting amendments, stale
verification, and commodity coverage gaps appear alongside the answer.
The system keeps unsupported permits and destination rules unresolved.
The coverage reflects the official Indonesian sources ingested into the
corpus. It does not establish real-time applicability.
