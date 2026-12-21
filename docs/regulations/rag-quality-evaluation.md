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
