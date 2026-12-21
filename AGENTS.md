# Repository instructions

Read [docs/AGENTS.md](docs/AGENTS.md) before making changes. It contains the
engineering rules for the entire repository, including the
[secrets and security rules](docs/AGENTS.md#secrets-and-security).

## Branches and release boundaries

- `main` is the canonical stable product branch. Fetch origin and start new
  product work from the latest `origin/main` on a short-lived task branch.
  Prefer one active product feature PR at a time. Stack PRs only for a
  documented technical dependency. Finish and merge a completed batch with
  approval before starting unrelated work. Do not create additional
  long-lived branches without a concrete technical requirement.
- Keep `codex/merchant-public-prototype` as the dedicated merchant branch.
  Synchronize product changes into the prototype. Never merge the prototype
  wholesale into main. Keep anonymous admission, trial quotas, merchant
  restrictions and deployment configuration out of product code.
- After integration, record branch tips and remove verified integrated
  branches with authorization. Check ancestry, equivalent changes, active
  PRs, deployments and worktrees first. Retain uncertain or unique work.
- Code integration does not authorize deployment, hosted database changes,
  vector publication, pricing writes, payment activation or provider spend.
  Obtain separate approval for operational changes.

## Offline verification

- Use offline RAG fixtures, mocked providers and disposable PostgreSQL.
  Automated development must make zero live Gemini or Pinecone calls.
  The project owner performs live answer-quality testing.
- Run focused checks after each change and one consolidated regression per
  completed batch. Reuse valid results for unchanged code, avoiding duplicate
  builds and full suites. Report skipped tests and outstanding verification gaps.

## Git workflow

- Make a focused local commit after every completed, verified increment,
  including small fixes, revisions, and documentation changes. Commit before
  starting the next increment or reporting the task complete.
- Keep unrelated work and credentials out of commits. Report the commit hashes,
  or the specific blocker if Git cannot commit.
- Push verified commits to the task branch at the end of each small phase of
  multi-increment work and when the task is complete. These pushes are
  authorized by default. Push directly to the default branch only when the
  user explicitly requests it.
- When a feature or bug fix is complete and verified, check the PR state on
  GitHub immediately before updating it. Update only an open PR for the task
  branch. If the prior PR was merged or closed, check the latest default branch
  and open a fresh PR for any outstanding changes. Include the checks run and
  report the PR link. Follow an explicit request to keep work local or defer a
  pull request.

## End-of-task reporting

- End every task response with one fenced `markdown` block headed
  `## Work summary` so the user can copy it directly.
- Summarize all meaningful actions, including files changed, decisions made,
  checks run, and any Git, PR, or live service actions.
- Call out **What went right**, **What went wrong**, **Conflicts**,
  **Pending or blocked**, and **Approval needed**. Mark categories with
  nothing to report as `None`. Include failures that were recovered,
  conflicting requirements or results, and skipped or unverified checks.
- For each open item, name the next action and who needs to take it when
  known. For an approval, state exactly what needs approval and why.
- Include the summary even if work stopped early or no changes were made.
  Keep credentials out of the summary.

## UI and visual experience

- Audit rendered pages and read the PRD before changing the UI. Preserve research
  flows, data definitions, source links, and backend behavior.
- Use the shared typography, color, spacing, surface, and motion tokens. Give
  each screen a clear primary task and keep data periods, units, and freshness visible.
- Reuse Tailwind, the shadcn/ui primitives in `src/components/ui`, Lucide, and
  Recharts. Consult official docs and licenses before
  adding tools or components. Add UI, motion, maps, or 3D libraries only for a
  demonstrated interaction or analytical need.
- Use short, purposeful transitions (roughly 150–300 ms), preserve keyboard
  focus, and respect reduced motion. Render meaningful data in charts and provide
  a text or table equivalent. Keep heavy chart code out of the initial bundle.
- Keep the decorative landing globe optional. Provide a static poster, honor
  reduced motion, and stop its brief intro when offscreen. Keep later movement
  tied to scrolling.
- Keep AI loading and result presentation consistent across response sources.
  Preserve the client-only minimum duration, cache behavior, and freshness labels.
- Verify rendered desktop, tablet, and mobile pages in a browser, including
  keyboard flow, accessibility scans, loading and error states, and console
  errors. Run the repository checks and report any gaps.

## Local regulation research

Use `npm run dev` and open localhost. Keep the loopback development server off
public interfaces, reverse proxies, and tunnels. Production and preview research
APIs stay disabled until the public access controls are ready.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
