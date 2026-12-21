# Phase 14.10 consolidation checklist

Batch A local review, 20 December 2026. Product base `origin/main` at
`7eb83a7`. The candidate on `codex/phase-14-10a` ends its code changes at
`fc9020b`. Only documentation follows. No remote integration is approved.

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
- [ ] After owner approval, fetch and compare all tips again. Push this
  candidate for **one draft PR to main** and run CI on the combined tree.
  Stop on drift. Preserve merge ancestry. Review and obtain separate approval
  before merging. Recheck and reconcile #24–28 only after confirming inclusion.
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
Production and its vercel.json disables Git deployments. Live Vercel settings
were not independently verified. Confirm them before publishing or pruning.

## Batch B isolation gates

- [ ] Synchronize product into a temporary copy of the latest merchant tip.
  Preserve its Vercel settings. Replace #29's outdated blanket research denial
  description with the disabled-by-default trial scope. Preserve preview denial.
- [ ] Review retrieval-first evidence selection, citation checks and nine
  offline cases in answers/{answer,research} separately. Port only tested
  reusable logic behind existing account admission and provider budgets.
- [ ] Leave prototype-trial, trial-outcome, guest proof, credit SQL, trial
  metering and route exceptions isolated. Verify five questions **globally**
  per Jakarta day, reset at 00:00, one guest may use all five, no per-user
  answer cap. Check concurrent sixth-request denial before retrieval and
  malformed-input refunds. The three-guest design was superseded by 249883f.
- [ ] Keep merchant layout, footer, pricing presentation, static hero and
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

## Verification record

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
