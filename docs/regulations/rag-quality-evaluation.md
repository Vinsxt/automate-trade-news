# Phase 14.11 Batch A offline evaluation

With Gemini disabled, correct support rose from **10 to 19 of 19 conditionally
answerable cases**. Only 19 of the 60 questions qualify. When the fixture's
unverified legal status is retained, **zero** answers qualify and zero receive
supported status. These numbers measure behavior on three excerpts, with no
estimate of live retrieval quality or current legal accuracy.

## Replay

Use the repository Node version and installed lockfile dependencies. From the
repository root run

```sh
env -i PATH="$PATH" HOME="$HOME" node --import ./tests/rag/offline.mjs \
  --import tsx --conditions=react-server tests/rag/evaluate.ts
```

Append `--details` for scenario IDs, interpreted intent, classification, ranked
IDs, covered IDs and generation errors. Omit it for JSON. The preload blocks
TCP and unstubbed fetch requests while allowing local runner IPC. The answer
mock rejects unexpected destinations. The runner checks classifications, scope,
intent, clarifications, citations, prohibited claims, preserved successes,
coverage and provider counts. Replay the same command at `a7ede25` in a separate
worktree to reproduce [the baseline](../../tests/rag/baseline.json) against
the unchanged product from `ac29f8d`. The labels and corpus are identical across
runs. Each run has 360 trials, six configurations of the same 60 questions.

## Reused assets and boundaries

- The unchanged nine-case group in `src/lib/regulations/answers/research.test.ts`
  injects final evidence. It still gives 2/9 without Gemini and 3/9 with the
  optional mock. Its static rows lack independent exact-ranking signals. R01
  replays the English PMK 155 Article 12 question through retrieval and now
  succeeds without Gemini under the eligibility assumption.
- [Answer guidance](answers.md), [beginner verification](beginner-live-verification.md)
  and `answers/answer.test.ts` supply abridged PMK 155/PMK.04/2022 Article 2 and
  Article 12(4) and Permendag 23/2023 Article 2 excerpts. Local IDs, storage,
  provider and status records are synthetic. No commencement dates were assigned.
  [Source research](source-research.md) records PEB, Lartas and SKA terminology.
  NPE / Nota Pelayanan Ekspor is a supplied search alias without independent
  confirmation in the reviewed material. Both NPE questions abstain.
- [End-to-end evaluation](end-to-end-evaluation.md), [12.4A regression](regression-12-4a.md),
  [multilingual verification](multilingual-live-verification.md) and
  [product coverage](product-coverage.md) informed prompts and negative controls.
  Historical hosted measurements are separate. Existing hybrid, validity,
  extraction, vector, provider, SQL and UI tests cover other layers. The replay
  exercises no database, tokenizer, browser, ingestion or hosted service.
- [Scenarios](../../tests/rag/scenarios.ts) are synthetic or adapted. G has 10
  beginner questions, D 8 customs/document, C 8 catalog products, P 6 licensing
  and restrictions, R 6 legal references, M 6 multilingual, F 6 follow-ups,
  A 5 ambiguous and U 5 unsupported or outside scope. The labels specify intent,
  scope, context, expected class, clarification, fixture IDs, coverage patterns
  and prohibited claims. Questions without positive evidence require abstention
  or clarification and contribute no recall points. All are designed to work
  without generation, including safe partial answers.

## Method and limitations

[The adapter](../../tests/rag/corpus.ts) scores lexical overlap and exact fields.
A separate noisy semantic stub returns candidates without seeing labels or the
answer mock. Product code hydrates, filters, fuses, ranks and selects evidence.
The optional Gemini double returns structured choices from the supplied prompt.
The exhausted budget denies reservations before generation. Keyword mode omits
semantic retrieval. Empty mode removes all rows.

For the first four modes only, the harness treats surviving evidence as usable
for current law **after retrieval** to isolate answer behavior. This test-only
assumption is substantial. The [eligibility review](batch-production-eligibility.md)
records PMK 155 as context only with unknown commencement and transition review
pending. Unverified mode leaves the resolver's decision intact. Neither the
assumption nor the mock alters publication, approval or production validity.

Correct support requires eligibility, matching intent and scope, and all
expected content in sections linked to the right excerpts. Each displayed
citation must resolve by instrument, text, article, paragraph, starting page
and source URL. Every section link must resolve. Coverage checks phrases,
not full legal entailment. Recall counts expected question/excerpt pairs found
in the first k results. Of 53 pairs, some represent useful context for partial
answers. No product annex evidence is present.

## Before and after

Each cell gives baseline → Batch A. Supported counts equal correct support.
False support was zero in every mode in both runs. Sixteen questions are
labelled insufficient even with the fixture present, distinct from observed
insufficient outcomes.

| Mode | Eligible | Supported | Partial | Clarify | Insufficient | Verify | Traced / displayed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Disabled | 19 | 10 → 19 | 25 → 20 | 8 → 5 | 17 → 16 | 0 | 54/54 → 61/61 |
| Optional mock | 19 | 12 → 19 | 23 → 20 | 8 → 5 | 17 → 16 | 0 | 54/54 → 61/61 |
| Exhausted | 19 | 10 → 19 | 25 → 20 | 8 → 5 | 17 → 16 | 0 | 54/54 → 61/61 |
| Keyword | 19 | 10 → 19 | 25 → 20 | 8 → 5 | 17 → 16 | 0 | 53/53 → 61/61 |
| Empty | 0 | 0 | 0 | 8 → 5 | 52 → 55 | 0 | N/A |
| Unverified | 0 | 0 | 11 | 8 → 5 | 17 → 16 | 24 → 28 | 54/54 → 61/61 |

| Mode | Recall@1 /53 | Recall@3 /53 | Coverage /53 | Semantic mocks | Gemini mocks | Reservations |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Disabled | 31 → 35 | 47 → 53 | 29 → 40 | 50 → 47 | 0 | 0 |
| Optional mock | 31 → 35 | 47 → 53 | 31 → 40 | 54 → 50 | 11 → 7 | 11 → 7 |
| Exhausted | 31 → 35 | 47 → 53 | 29 → 40 | 50 → 47 | 0 | 11 → 7 |
| Keyword | 31 → 35 | 47 → 53 | 29 → 40 | 0 | 0 | 0 |
| Empty | N/A | N/A | N/A | 50 → 47 | 0 | 0 |
| Unverified | 31 → 35 | 47 → 53 | 27 → 31 | 50 → 47 | 0 | 0 |

Live Gemini, Pinecone and other provider requests were zero. Spend was zero.
Mock calls include retries through the optional interpretation path.

## Failure analysis and changes

Categories overlap. With Gemini disabled, 11 class mismatches fell to zero.

| Category | Observation |
| --- | --- |
| Query interpretation | Seven scope mismatches, one intent mismatch and three unnecessary clarifications fell to zero. Bilingual aliases, punctuation and controlled definitions retain product, HS, date, destination, negation and exception context. |
| Keyword and semantic retrieval | G05, D02, D04 and M01 missed six pairs in both hybrid and keyword runs. All six now surface. The adapter cannot measure PostgreSQL full-text or Pinecone recall independently. |
| Ranking | 22 → 18 pairs outside first place. Multiple targets can share one question. With only three rows, recall@3 tests filtering more than ranking depth. |
| Evidence selection and completeness | No fully retrieved target sets lost a citation. D03, R01, R03, R04 and M06 had evidence but incomplete keyless answers. Normalization reached 16/19, then exact references reached 19/19. Thirteen coverage points remain absent from rendered sections. |
| Missing corpus | 20 partial and 16 insufficient outcomes remain appropriate. General customs text cannot establish product conditions, costs, issuers or foreign obligations. |
| Legal applicability | 28 require verification with status intact. Exact identity, year, article and paragraph constrain candidates and neighbors. Linked amendments require provision evidence. A matching number alone cannot establish applicability. |
| Citation validation and incorrect support | Zero unresolved citations and zero false supported answers. The existing reviewed checklist still gates direct document lists. Expanded forms also require matching ranked evidence. |
| Follow-up context | Zero labelled context mismatches. Prior instrument and paragraph persist for validity follow-ups. The sample has only six contextual cases. |
| Infrastructure and provider dependency | Optional generation's two-case support advantage fell to zero. Controlled definitions use lexical aliases. Availability, latency and real model quality remain unmeasured. |

## Recommended Batch B priorities

1. Review the 13 missing coverage points and add independent, reviewed product,
   issuer, fee and applicability evidence where available. Verify NPE terminology.
2. Expand near-miss and amendment fixtures with reviewed versions, transition
   evidence and longer conversational chains. Keep abstentions as acceptance tests.
3. Compare lexical and fused top-k results on a larger disposable PostgreSQL
   corpus with separate semantic fixtures. Keep owner-run live evaluation separate.

## Phase 14.11 Batch B

The [60-case gap matrix](rag-gap-matrix.md) records all outcomes and adjudicates
each of the 13 omitted points. The earlier sections preserve Batch A as measured.
The three groups have different evidence and eligibility assumptions.

| Group | Before Batch B | After Batch B |
| --- | --- | --- |
| A · unchanged historical nine | 2/9 keyless, 3/9 optional | 2/9 keyless, 3/9 optional |
| B · frozen 60, conditional keyless | 19/19 correct, 40/53 points, 53/53 recall@3 | 19/19 correct, 47/53 points, 53/53 recall@3 |
| B · status retained | 0 supported, 28 require verification, 31/53 points | Unchanged |
| C · expanded 30, hybrid | 24/28 recall@5, 7/28 points | 28/28 recall@5, 17/28 points |

Group B preserved 19 correct answers, 20 partial, 16 insufficient and five
clarifications under each of its first four conditions. Each traced 61/61
citations. Empty and unverified runs preserved all abstentions. All 305
citations across the six runs resolved. Zero false supports in all groups.
No live Gemini, embedding, Pinecone or other provider calls or spending.

### Source inventory and legal boundaries

[Inventory](../../tests/rag/expanded/inventory.ts) loads 49 reviewed product
excerpts by pinned PDF hash from [the extraction definitions](../../src/lib/regulations/documents/product-evidence.ts)
and reuses the three abridged Group B passages. **52 distinct passages across
10 instruments** include separately scoped national lines sharing a clause.
They are reviewed representations, sometimes with editorial conditions or
abridgements. Two additional real registry titles (Permendag 23/2022 and
20/2023) supply wrong-year and origin distractors only. No synthetic legal
passages. Nine of 30 new questions are negative controls with no target.
Storage, clock, status projections, provider responses and row IDs are test
fixtures. The seven historical rows remain in the candidate pool.

| Instrument | Rows | Decision at frozen review |
| --- | ---: | --- |
| PMK 155/PMK.04/2022 | 2 | General declaration and checklist. Unknown commencement and transition review. |
| Permendag 23/2023 | 1 | Conditional licensing. Verified 19 July 2023 start, unresolved relationships and transition review. |
| Perbarantin 5/2025 | 7 | Coffee, cocoa, palm, furniture. Annex start 28 February 2025. Unresolved relationship. |
| PMK 68/2025 | 11 | Reviewed amended duty lines eligible at snapshot from 22 October 2025. No shipment rate inferred. |
| PMK 38/2024 | 3 | Superseded Annex C excluded from current use. |
| Permendag 1/2026 | 18 | Six rubber grades and three provisions. Commencement and later exceptions unresolved. |
| Permendag 5/2026 | 2 | V-Legal rows. Ledger passed document gate, local fixture lacks exact commencement. |
| Permenperin 9/2025 | 1 | Domestic tyre marketing, including imports. Transition review and no export certification inference. |
| Permendag 109/2018 | 2 | Repealed coffee registration rows. |
| Permendag 22/2022 | 5 | Temporary ban with PEB exception. Effective 28 April 2022, repealed 23 May 2022. |

The [11 December ledger](batch-production-eligibility.md), [reviewed annex notes](corpus-expansion.md),
[product review](product-coverage.md), approval hashes, Ditjen PP candidate
manifest, crawler fixtures, extraction tests, validity seeds and historical
reports supplied the inventory. The manifest and approval SQL describe
assets and do not contain full legal text. No usable additional authorized
snapshot, original PDF set or named capture bundle was located locally.
The cached tokenizer was used in the guarded regression. No hosted lookup,
downloads, ingestion or publication occurred.

The reduced 11 December 2026 snapshot retains only documented dates. It
withholds status for unresolved links and treats signed repeals as inactive.
It models the PMK 68 replacement of Annex C. Of the 52 rows the resolver
admits 11, excludes 10 and retains 31 as context. This deliberately conservative
projection cannot recreate the full hosted observation history. Publication
and discovery dates do not establish commencement. A successful extraction
or a registry label alone cannot authorize an answer.

In Group B, no current status snapshots exist. The Permendag seed supplies
a start and a transition warning, while PMK 155 lacks commencement. The
conditional test override stays confined to Group B. Group C never sets
eligibility on returned rows. Historical selection now requires an active,
dated, verified record at the requested time without unresolved warnings.
Later checks cannot refresh earlier observations. Transition review blocks
current eligibility while preserving context. Tests exercise publication
without commencement, future dates, conflicting status and dates, revocation,
expiry, partial amendments, paragraph uncertainty and historical cutoffs.
The changed transition gate warrants a fresh owner review before release.

### Reproducing Group C

Use an installed PostgreSQL bin directory with initdb and pg_ctl, and an
existing module directory containing pg. Local verification used PostgreSQL
17 and pg 8.23.1. Set PGBIN and NODE_PATH to those directories. No service
URL is needed. Run from the project root as a non-root account.

```sh
env -i PATH="$PATH" HOME="$HOME" PGBIN="$PGBIN" NODE_PATH="$NODE_PATH" \
  node --import ./tests/rag/offline.mjs --import tsx --conditions=react-server \
  tests/rag/expanded/run.ts
```

Append `--details` for ranks, cited IDs and candidate counts. Substitute
`inventory.ts --inventory` for `run.ts` to inspect per-row provenance, including
source, review, applicable dates, page and article. The paragraph field mirrors
the extraction marker. Multi-clause headings remain in the source text.
The [frozen run](../../tests/rag/expanded/baseline.json) at commit 893f240
precedes the product changes. [Final results](../../tests/rag/expanded/results.json)
use identical labels and inputs. All cases were available for debugging.
There is no independent held-out estimate.

The runner creates a new private Unix-socket-only cluster, loads the migrated
generated search vector and actual search_regulation_chunks function, then
stops and removes the cluster. Minimal tables stand in for storage and the
eligible queue. PostgREST hydration, product lookup, status and receipt data
are in memory. Row order avoids implying adjacency between disconnected
excerpts. Publication authorization, neighboring page retrieval, production
ANN search and load performance are outside this test.

PostgreSQL mode uses the SQL keyword channel plus ordinary local product and
general lookups. Raw initial SQL ranks alone hit **19/28, 25/28 and 26/28**
at 1, 3 and 5 in the final run. Scores below are after the TypeScript pipeline.
Semantic-only disables SQL candidates and product/general expansion. Its noisy
token-overlap stub reads passage text without labels. Hybrid combines both.
Semantic outage throws locally. Gemini outage returns one mocked HTTP 503.
Hybrid retains reviewed status. The final control removes status observations.
23/30 keyword pools and 29/30 hybrid pools exceeded five candidates before
filtering. Narrow exact matches and abstentions can have fewer.

### Group C results

Recall counts source pairs out of 28. MRR averages the first relevant reciprocal
rank over 21 positive questions. Selection precision counts target citations
among all displayed citations, conservatively penalizing extra general context.
Applicable recall@5 uses the 12 target occurrences of eligible duty rows.
Coverage requires a linked section with the expected concept. It does not
establish legal sufficiency. Times are p50/p95 milliseconds for local search
including hydration, excluding setup and answer generation, from single runs.

| Mode | R@1 /3 /5 before → after | MRR | Precision | Applicable@5 | Coverage /28 | ms before → after |
| --- | --- | --- | --- | --- | --- | --- |
| PostgreSQL | 17/23/24 → 21/27/28 | .810 → 1 | 21/42 → 26/41 | 12/12 → 12/12 | 7 → 17 | 1.71/2.78 → 1.72/2.54 |
| Semantic fixture | 13/18/19 → 17/22/23 | .619 → .810 | 17/18 → 21/22 | 11/12 → 11/12 | 5 → 14 | .85/1.08 → .84/1.07 |
| Hybrid retained | 17/23/24 → 21/27/28 | .810 → 1 | 21/42 → 26/41 | 12/12 → 12/12 | 7 → 17 | 1.97/2.57 → 1.97/2.37 |
| Semantic outage | 17/23/24 → 21/27/28 | .810 → 1 | 21/42 → 26/41 | 12/12 → 12/12 | 7 → 17 | 1.45/1.80 → 1.49/1.84 |
| Gemini outage | 17/23/24 → 21/27/28 | .810 → 1 | 21/42 → 26/41 | 12/12 → 12/12 | 7 → 17 | 1.85/2.46 → 1.84/2.28 |
| Status removed | 17/23/24 → 21/27/28 | .810 → 1 | 22/48 → 26/47 | N/A | 7 → 7 | 1.91/3.14 → 1.96/2.57 |

| Mode | Partial | Insufficient | Verification required | Traced / shown |
| --- | --- | --- | --- | --- |
| PostgreSQL, hybrid, semantic outage and Gemini outage, each | 1 → 7 | 12 → 8 | 17 → 15 | 42/42 → 41/41 |
| Semantic fixture | 6 → 6 | 17 → 13 | 7 → 11 | 18/18 → 22/22 |
| Status removed | 1 → 1 | 9 → 5 | 20 → 24 | 48/48 → 47/47 |

All 30 cases intentionally require missing context or legal verification.
Correct supported and false supported counts were both zero in every mode
before and after. Group C tests restraint and retrieval, with no positive
complete-answer denominator. All 234 baseline and 233 final citations resolved.
The unverified control can retrieve formerly excluded rows when status is
removed. It cannot treat these as current law.

B05–07 and B28 exposed missing paragraph markers in atomic reviewed excerpts.
Matching explicit provision headings recovered all four without accepting
prose references or B29's missing paragraph. Duty selection retained B15's
qualified companion instead of generic paperwork. Six duty questions now
return partial schedule context and request the exact line and shipment date.
The provider gate caught and prevented six extra optional generation attempts.
The B27 family still exceeds the answer budget. A name-based scoring experiment
showed no aggregate gain and was discarded.

### Batch C priorities for review

1. Obtain independently reviewed NPE terminology, origin forms, issuer procedures
   and fee schedules. Retain abstentions until evidence is available.
2. Resolve PMK 155 commencement and transitions, quarantine relationships, SIR
   amendments, signed current permit annexes and destination-specific conditions.
3. Add blinded cases with positive applicable answers, complete adjacent source
   passages and a larger tariff family. Evaluate preserving paired exceptions
   under the context limit before extending deterministic summaries.

## Phase 14.11 Batch C · internal validation

See [official source review](source-verification-14-11c.md), the
[six-gap disposition](rag-gap-matrix.md#batch-c-disposition-of-the-six-remaining-points)
and [recorded results](../../tests/rag/validation/results.json). No hosted
data, application approval or production eligibility changed.

### Separate results

| Group | Before → after | Evidence and qualification |
| --- | --- | --- |
| A · historical nine | Keyless 2 → 2, optional 3 → 3 | 13 linked sections checked per mode. Zero false supports. One optional mocked Gemini attempt and zero keyless. Nine mocked embedding and nine mocked vector requests per mode. Fixed evidence means no retrieval latency or recall estimate. |
| B · frozen 60 | 19/19 conditional correct → 19/19. Coverage 47/53 → 47/53. Recall@3 53/53 → 53/53. | Keyless 20 partial, 16 insufficient, five clarifications, 61/61 traced. All six modes preserved 305/305 traces in total. Seven optional Gemini attempts, zero keyless, 47 keyless semantic mocks. Unverified status still yields zero supported and 28 require verification. |
| C · expanded 30, hybrid | 0 → 0 supported by design. Coverage 17/28 → 19/28. Target citations 26/41 → 28/42. | Recall@1/3/5 21/27/28 of 28, MRR 1 and applicable recall@5 12/12 unchanged. Seven partial, eight insufficient, 15 require verification. Median/p95 local retrieval 1.97/2.37 → 2.04/2.44 ms. |
| D · development, 14 positive + 7 controls | 2 → 14 correct, zero false. Coverage 6/16 → 16/16. Applicable recall@5 15/16 → 16/16. | Target citations 15/35 → 16/24. One partial, four insufficient and two clarifications after. Clarification decisions 21/21. Median local retrieval 0.98 → 0.82 ms. |
| D · withheld, 6 positive + 3 controls | 1 → 6 correct, zero false. Coverage 3/7 → 7/7. Applicable recall@5 7/7 both. | Target citations 7/14 → 7/12. One partial, one insufficient and one clarification after. Decisions 9/9. Median local retrieval 1.25 → 1.30 ms. |

Group C PostgreSQL, semantic outage and Gemini outage had the same final
counts as retained hybrid. The standalone semantic fixture reached 16/28
coverage and 23/23 target citations, with recall@5 23/28. Removing status
kept 7/28 points. All 238 displayed citations across six modes traced to
their rows. One simulated HTTP 503 in Gemini outage mode. No other Gemini
attempts. Ranking weights and gold labels are unchanged.

### Group D design and replay

Commit 3e94f56 froze prompts, split, eight passages, expected IDs, coverage
checks and outcomes before product changes. The [development baseline](../../tests/rag/validation/baseline.json)
used Batch B behavior with the new evidence. The executable reads one split
per process. Only user input, prior question and date enter the research
path. Source rows are seeded independently, with no answer flags or target
IDs supplied to ranking. The runner checks current eligibility and matching
source text, page, article, paragraph, identifier, URL and section links.
All 36 displayed citations resolved after implementation. No positive was
credited on clarification alone. All ten controls abstained or clarified.
No unsupported statements were detected by the limited prohibited-phrase
checks or false-support rules. These checks cannot establish complete legal
entailment. Group D uses no model or semantic mock calls.

The first withheld execution occurred after the product changes at e4c4f8c.
The earlier behavior was then measured from an isolated archive of 3e94f56.
Neither tuning logic nor product code reads the withheld file. No implementation
was tuned against that run. Both splits were written and source-reviewed
by the same author. They share instruments, provision families and some
bilingual variations. This is internal validation, with no claim of independent
review or broad exporter accuracy. The 20 positives test narrow answerable
intents, including the rubber standard, not 20 different rules. The historical
control checks a date before commencement. Additional resolver tests check
the operative boundary, full and partial repeal, amendment scope, stale
verification, missing dates, transitions and conflicts.

With the same PostgreSQL and pg setup as Group C, run each split separately.

```sh
env -i PATH="$PATH" HOME="$HOME" PGBIN="$PGBIN" NODE_PATH="$NODE_PATH" \
  node --import ./tests/rag/offline.mjs --import tsx --conditions=react-server tests/rag/validation/run.ts
env -i PATH="$PATH" HOME="$HOME" PGBIN="$PGBIN" NODE_PATH="$NODE_PATH" \
  node --import ./tests/rag/offline.mjs --import tsx --conditions=react-server tests/rag/validation/run.ts --held
```

Use `--details` to inspect outcomes. The final runner also fails on unexpected
abstentions or clarifications. Earlier figures are reproducible using the
frozen revision, which reported misses. Selection precision counts exact
target citations divided by displayed citations. Caveats and exceptions can
legitimately reduce this strict ratio. Timing is a single local sample.
Metrics absent from earlier harnesses, including Group B selection precision,
full budget distributions and independent phrase audits, remain unmeasured.

### What changed and what did not

- Full Art. 12(4) text can support a checklist even without Art. 12(3)'s
  wording in the same chunk. Narrow PEB supporting-document prompts admit
  that row. The shorter frozen excerpt remains partial for D08. Direct
  summaries require matching clauses, scope and applicability. Unrelated
  direct citations are dropped after status checks. Exceptions and warnings stay.
- B27 already had four relevant candidates. The display groups the matching
  tariff family, including the qualified companion. B17 excludes an unrelated
  adjacent line. B27 grew from two rows (4,439 serialized citation bytes) to
  four (8,303 bytes) under a separate 16,384-byte deterministic display ceiling
  and the existing item limit. Overflow prompts for line and packaging details.
  B15 kept both entries. The prompt builder still operates under the original
  6,500 default less prompt and query context, using its conservative byte
  estimate. The extra display rows never enter generation. No B27 provider
  tokens were consumed. Byte measurements are not token counts.
- Five follow-up turns in the six-turn Indonesian coffee conversation passed
  checks for destination, product state, changing intent and ambiguous cocoa.
  National HS preservation, replacement, clarification response, date
  correction and explicit topic changes have additional focused tests.
  This is bounded previous-question state, not unrestricted conversation memory.
- One consolidated regression passed 180 tests, with two original PDF capture
  suites skipped. Lint, type checking and both PostgreSQL groups passed.
  No new local browser or production build was needed. No live Gemini,
  Pinecone, embedding or other paid provider usage.

**Owner testing** can begin with these local fixtures. Compare Indonesian
and English declaration explanations, change a coffee shipment to cocoa,
test an unspecified grade, and inspect the qualified B27 row. Keep release
and live testing separate. The next evidence work is reconciling the draft
permit attachment, checking partial customs repeals and acquiring reviewed
product and shipment-specific rules. No live quality result is implied.

## Phase 14.11 Batch D · Interactive checks

The pre-change Chrome audit exposed inconsistent Tab focus as the session
link appeared, no visible shipment context or reset, English-only status labels,
duplicated excerpts and collapsed amendment warnings. Seven of nine initial
checks passed. Submit now precedes the sign-in link. The dedicated launcher
uses no account route and skips the normal 2.8-second minimum.

The [owner guide](owner-manual-testing.md) describes independent acceptance.
No questions or score targets were added to the benchmark. The pooled local
search is a separate interactive workload. It does not replay expected hits.
The eight reviewed rows replace the older PMK 155 and Permendag 1 records
as complete instrument snapshots to avoid transferring their status to other
passages. Other rows retain the expanded ledger's limitations.

Local verification passed 182 tests with two missing PDF capture skips,
21 mocked production browser checks and three offline Chrome viewport checks.
The production server returned 404 on the local-only POST path even with the
launcher flag set. Production build traces excluded the owner worker and
fixture modules. The first test invocation selected one file because the
shell expanded the glob. Quoting the pattern restored recursive discovery.
Live providers, hosted data, independent acceptance and deployment remain
outside this verification.
