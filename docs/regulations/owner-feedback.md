# Phase 14.11E · Owner feedback

## Criteria fixed before replay

Run `node tests/rag/owner/replay.mjs` against the dedicated local launcher.
One turn per case except explicit parent IDs. Never send labels or expected evidence.
Count useful only for relevant, traceable content or a specific actionable
question or next step that addresses the actual gap. A status, generic caution,
link or an unexplained excerpt alone earns no credit. For comparisons require
at least one grounded function and disclosure of unresolved dimensions.
Check beginner orientation for declaration and/or supporting documents.
Check clarification for missing facts only. Count each named entity once per
turn, separately for recognition and linked explanatory coverage. Check every
section link against a returned passage and official URL. Review all supported
results for scope and retain previously justified complete answers. Record
median and p95 HTTP wall time including local PostgreSQL. These are internal
checks, not independent owner ratings.

## Baseline at 704314d

[Diagnostic trace](../../tests/rag/owner/baseline.json) pairs the interactive
HTTP responses with an instrumented replay of the same worker against a
fresh cluster. Candidate keys are SQL hits before hydration. General PMK
and product rows may also enter directly. Ranked triples give the inventory
key, current-law eligibility and warnings. Empty ranking precedes composition.
The selected rows link the displayed section IDs to their provision.

- 01 treated prior personal experience as a historical lookup. Conversational
  words defeated the overview allowlist too. B3 missed the exporter synonym.
- 02, A3 and A4 expanded both aliases but exposed only PEB to procedure
  consumers. The all-concepts-per-passage check rejected the filing clause
  before ranking. A2 had zero SQL hits. Batch C documented the NPE text but
  neither expanded nor clause validation rows supplied the passage to the
  interactive cluster. Group D supplies declaration and checklist passages,
  without the conditional Group B status override. A1, B1 and B2 reached them.
- 03 surfaced general filing, checklist, unverified licensing and quarantine
  context. No Japan-specific or complete permit decision was established.
  04 recognized powder but dropped Japan and the task on correction, then
  displayed only excerpts. 05 had no evidence of total fees or elapsed days
  and gave no practical way to verify either.
