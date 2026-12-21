# Phase 14.10 consolidation checklist

Batch A baseline, 20 December 2026. Product base `origin/main` at
`7eb83a7`. The candidate on `codex/phase-14-10a` ends its code changes at
`fc9020b`. See the Batch B record below for subsequent changes. Approval status in the Batch A and B notes is historical.

## Batch C handoff

Product development starts from fresh main after #30. Keep #29 as a separate
draft against main for the Vercel merchant branch. The accepted product code
is 1226767 and the pre-merge main is 7eb83a7. Batch C adds documentation
only to the product. The first follow-up is an offline replay of the nine
existing questions and citation checks. Keep the 2/9 keyless and 3/9 mocked
baselines separate. Do not use live providers to fill gaps. Before deployment
compare the 31 product migrations and the isolated trial version against
the hosted ledger and review grants and definitions. No hosted change is
part of consolidation.

## Release audit and proposed sequence

GitHub showed #1–16 and #23 merged. #17–22 closed without merging individually.
Their tips are ancestors of #23, so none needs replay. All six open PRs were
drafts with a successful application check and CLEAN/MERGEABLE against their
listed bases. Those results do not cover the combined tree.

| PR | Base | Head | Local result and proposed disposition |
| --- | --- | --- | --- |
| [24](https://github.com/Vinsxt/automate-trade-news/pull/24) | main | 8f8ac5e | Start with cleanup, css-what 8.1.0 and mobile redirect fix. |
| [25](https://github.com/Vinsxt/automate-trade-news/pull/25) | main | e20ca97 | Independent multilingual follow-ups. Combined at c2a9fab. |
| [26](https://github.com/Vinsxt/automate-trade-news/pull/26) | #25 | 8657c1d | Contains #25 via merge, lacks #24. Resolve README at b3d0579. |
| [27](https://github.com/Vinsxt/automate-trade-news/pull/27) | #26 | a755ea2 | Account entitlements at 0ad6c3f supersede #26's UTC daily limit. |
| [28](https://github.com/Vinsxt/automate-trade-news/pull/28) | #27 | efff8b2 | Monthly pricing at fc9020b. Keep writes off. |
| [29](https://github.com/Vinsxt/automate-trade-news/pull/29) | #28 | bfa28fa | Separate merchant deployment line. Never merge wholesale into main. |

- [x] Verify 10 unique product patches plus #26's existing merge. #29 adds
  10 more commits. No other unmatched feature patches were found.
- [x] Merge #24 then #25 then #26 then #27 then #28 locally. README was the
  only manual conflict. Keep Node 22 and loopback guidance, replace automatic
  guest access with Google sign-in and retain anonymous trade browsing.
  Preserve #26's earlier reconciliation of multilingual and account rules.
- [x] Verify CSS and research UI tests match #24. AI, auth, regulations,
  pricing, Supabase and workflows match #28. Offline npm ci resolved
  Supabase SSR 0.12.7 and the css-what override together. #27 removes the
  guest_day configuration in favor of database account limits.
- [x] Published [draft #30](https://github.com/Vinsxt/automate-trade-news/pull/30)
  and verified the initial combined CI run. Preserve merge ancestry.
  Obtain separate approval before merging. Recheck #24–28 after integration.
  Prevent automatic deletion of branches used as bases, especially #28.
- [ ] Keep main stable. Start future product features from updated main,
  preferably one active product PR at a time. Document any unavoidable stack.

## Database and deployment gates

The 28 main migrations precede account admission (20261213080612), entitlements
(20261213084604) and pricing (20261213092615). #28 records all 31 in hosted
development. Live migration listing timed out twice and a read-only ledger
query reported the database unavailable. Recheck versions and SQL before
release. Never replay by assumption. Exclude prototype 20261213114844.

Free allows 5/day and 50/calendar month. Pro allows 20/day and 300/30-day
term. Account days use Asia/Jakarta. The USD 5 benchmark uses the latest
eligible JISDOR before the month, rounded to Rp1,000. See
[pricing](subscription-pricing.md) and [limits](ai-rate-limits.md).

GitHub checks run on PRs and main pushes. No deployment workflow or GitHub
deployment records surfaced. The pricing workflow runs on days 1–3 at
00:17 Jakarta when enabled. Writes require the default branch and
SUBSCRIPTION_PRICING_ENABLED set to true. The repository variable check was
false. Recheck effective settings before merging. Do not enable or dispatch.
The merchant runbook documents codex/merchant-public-prototype as Vercel
Production and its vercel.json disables Git deployments. The signed-in Vercel dashboard confirmed the branch, linked repository, no
deploy hooks and “Don’t build anything” on 20 December. Recheck before release.

## Batch B isolation gates

- [x] Synchronize product into a temporary copy of the latest merchant tip.
  Preserve its Vercel settings. Replace #29's outdated blanket research denial
  description with the disabled-by-default trial scope. Preserve preview denial.
- [x] Review retrieval-first evidence selection, citation checks and nine
  offline cases in answers/{answer,research} separately. Port only tested
  reusable logic behind existing account admission and provider budgets.
- [x] Leave prototype admission, guest proof, credit SQL, trial
  metering and route exceptions isolated. Verify five questions **globally**
  per Jakarta day, reset at 00:00, one guest may use all five, no per-user
  answer cap. Check concurrent sixth-request denial before retrieval and
  malformed-input refunds.
- [x] Keep merchant layout, footer, pricing presentation, static hero and
  proxy restrictions separate. Exclude deployment config, trial grants,
  tokenizer and namespace configuration from any reusable patch.
- [ ] Resume the prototype task list at 14.9B.9A after consolidation. Verify
  the documented 2/9 baseline offline before targeting 3/9 with no false
  complete answers. Protected testing, publication, merchant review and
  Midtrans 15.1–15.2 require separate gates. Keep checkout disabled.

## Batch C cleanup shortlist

All names below use the codex/ prefix. These 16 remote heads and corresponding
local branches are ancestors of main. No workflow references these branch
names. No other original worktree was active.

- batch-regulatory-eligibility, coffee-export-tools, eligible-ditjen-evidence,
  export-regulation-intelligence, final-production-readiness
- incremental-regulatory-updates, production-hybrid-pinecone-starter,
  regulation-answers, regulation-development-ingestion, regulation-hybrid
- regulation-pinecone, regulatory-corpus-expansion, regulatory-production-eligibility,
  release-candidate, security-monitoring-abuse-tests, targeted-regulatory-recovery

Separately, git cherry marks both beginner-exporter-experience commits as
equivalent (141691d → 32104e5 and 56bb2dd → 1d103cb). Retain until manual
confirmation. No unique abandoned work identified. Preserve main, #24–29
and the candidate. Recheck remote tips, worktrees, PR bases, deployment
dependencies and owner approval before any deletion.

## Batch A verification before publication

- Focused suites passed for retrieval (26), auth (20 with one skip),
  entitlements (14 with one skip) and pricing (5). Counts overlap.
- One full npm test run completed with 155 passed, 0 failed and 3 skipped
  for missing E5 tokenizer and captured PDF fixtures. Lint, typecheck,
  webpack production build and diff whitespace checks passed.
- Disposable PostgreSQL 17 with local Auth, Storage and role stubs applied
  31 migrations and passed all 19 SQL files. Hosted RLS and OAuth unverified.
- Twelve Chrome checks passed across phone, tablet and desktop including
  320px redirect, keyboard, axe, mocked loading, citations and retry/empty
  states. Remaining browser flows and live integrations were outside this run.
- Zero live Gemini or Pinecone calls. No pricing update, deployment, hosted
  mutation, publication, push, PR change or branch deletion.

## Batch B audit and verification

The initial [CI check](https://github.com/Vinsxt/automate-trade-news/actions/runs/50726882076)
passed on d291d0c. Product 600124b and merchant synchronization 8aad863
plus d90782e share the same answer, research and outcome implementations.
The second merchant merge resolved overlapping research and test changes
by using the shared implementation with independent meter fixtures.
The original #29 diff from efff8b2 and the synchronized diff at 8aad863
from d291d0c cover the same 45 paths. Mixed files are split by responsibility.

| Class | Original paths and disposition |
| --- | --- |
| A – shared research | In src/lib/regulations/answers, answer.ts, research.ts and grounding checks from trial-outcome.ts (now outcome.ts). In public-gemini.ts, count thinking tokens and stop on settlement failure. Retrieve before optional hints, validate cached and generated selections, preserve citations on ordinary capacity denial. |
| B – anonymous trial | Guest session and ask routes, ai/prototype-trial.ts, trial branches of ai/public-limits.ts and ai/public-gemini.ts, supabase/public-ai.ts, hybrid/runtime.ts publication preflight and conservative embedding reservation, regulations page and regulation-research.tsx quota handling, trial SQL migration. Keep on #29. |
| C – merchant | All six (merchant) files, app layout, home, methodology, mulai/[hs6], pricing, regulations, merchant-footer, ranking-shell, research-plans, trade-header, regulation-research presentation, lib/merchant-prototype.ts and proxy.ts. Keep allowlist, legal pages and storefront separate. |
| D – infrastructure | .env.example, next.config.ts, package.json and lockfile engine declaration, vercel.json. Leave trial CSP, tokenizer tracing and Git deployment suppression on the merchant branch. |
| E – documentation and tests | merchant-prototype.md, prototype-tasks.md, prototype-trial.md, answer and research tests, prototype-trial and merchant-prototype tests, prototype_regulation_trial.sql test, merchant-footer and prototype-regulation-modes browser specs. Port only common evidence checks and adapt meter fixtures to accounts. |

The nine fixed cases produced 2 complete without Gemini and 3 with mocked
Gemini, zero false complete and 12 traceable citation references in each mode.
The consolidated product run passed 161 tests with the same three fixture
skips. Product focus passed 34 with one skip. Merchant focus passed 20.
Both branches passed lint and typecheck. Twelve Chrome checks passed on
phone, tablet and desktop for the footer, answer modes, quota and WIB reset. The trial SQL suite passed after
the 31 product migrations on disposable PostgreSQL. With four questions
consumed, ten concurrent attempts for the fifth gave one admission and
nine global denials. No live Gemini or Pinecone operations occurred.

Hosted migration listing timed out again. Current hosted versions, ordering,
SQL definitions, grants, schema compatibility and whether the trial version
has already been applied remain unverified. Compare against the live ledger
when available, including the trial SQL revision. Use a forward migration
for any applied version mismatch. Do not edit hosted history. The repository
pricing enable flag did not evaluate true. No scheduled write was activated.

## Batch C procedure

1. Fetch again. Verify main, #30 and #29 heads, branch rules, effective pricing
   gate and deployment suppression. Resolve hosted ledger uncertainty before
   deployment. Batch C read-only inspection timed out again. This is a
   connectivity gap, with no conclusion about hosted schema drift. Require green CI for the exact #30 head, owner review and explicit
   approval. Keep automatic branch deletion off. Stop if any dependency moved.
2. Use a merge commit for #30 so all source tips remain ancestors. Record the
   pre-merge main SHA and merge SHA. Verify the merged tree, CI and route
   authorization before considering further release steps.
3. With separate approval, move #29's review base from #28 to updated main,
   verify only merchant changes remain, and keep it draft. Never merge it
   into main. Synchronize main into the merchant line via a reviewed worktree.
4. For #24–28 check each head with git merge-base --is-ancestor against
   updated main. Check GitHub state again. After closure approval, mark only
   still-open included PRs superseded by #30, from #28 back through #24.
   Leave unique changes open. Revalidate the cleanup shortlist above and
   obtain branch-specific deletion approval. Preserve active worktrees.
5. For rollback open a separate reviewed revert PR using git revert -m 1
   on the recorded merge SHA. Validate against current database state and
   keep research and pricing writes disabled. Revert merchant changes on
   that line independently if needed. Never reset shared history or undo
   hosted migrations automatically. Require separate operational approval
   for deployment, database work, publishing vectors or enabling writes.
6. Use main for stable product code, one active feature PR where practical,
   and separate merchant review. Record fixture dependencies in CI planning.
   Reconcile hosted records before resuming offline quality work and payment
   development. Keep live owner checks and checkout behind independent gates.
