# Global Trade Intelligence

Compare where Indonesia ships 12 HS 2022 products. The app ranks destinations
by reported export value, net weight, or value growth using data from
[BPS Statistics Indonesia.](https://www.bps.go.id/en/exim) Open a destination
to see monthly history or compare it with another destination.

## Run the app

1. Use Node.js 22 as in CI. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local`. Configure the Supabase URL and public
   reader key for the app. Keep `BPS_API_KEY` in the backfill operator
   environment. Keep `SUPABASE_SERVICE_ROLE_KEY` server-side for operator jobs
   and private localhost regulation research.
3. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Update the data

Apply the Supabase migrations for the BPS schema, then run `npm run backfill:bps`.
The batch checks BPS from 2022 onward. The first published BPS release covers
January 2023 through September 2026. BPS returned no monthly records for 2022.
The app displays the coverage of the active release and labels partial years.

See the [operator runbook](docs/vertical-slice.md), [architecture](docs/architecture.md),
[PRD](docs/PRD.md), and [engineering rules](docs/AGENTS.md).

Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` before
releasing. Use `npm run build -- --webpack` where the local environment requires
Webpack.

## Local regulation research

For [offline owner testing](docs/regulations/owner-manual-testing.md), run
`npm run dev:rag-offline` in a prepared credential-free worktree and visit
[local evaluation](http://127.0.0.1:3142/regulations).

Use the [local research configuration](docs/regulations/hybrid.md#local-research)
for Supabase and Pinecone, then open [localhost:3000/regulations](http://localhost:3000/regulations).
The development server binds to loopback. Sign in on the [account page](http://localhost:3000/account)
to use AI research. Set up [Google OAuth](docs/account-auth.md) and apply the account admission
migration on the intended project. Published trade pages remain available without an account.
Keep the listener off public interfaces, reverse proxies, and tunnels. Local research
needs no Turnstile setup. See the [production deployment sequence](docs/api-security.md#production-deployment).
See the [public AI usage policy](docs/ai-rate-limits.md) for quotas, provider budgets, and the kill switch.
See the [API authorization inventory](docs/api-security.md) for backend roles and deployment requirements.

## Regulatory ingestion

Use the [crawler runbook](docs/regulations/crawler.md) and the
[Ditjen PP workflow](docs/regulations/ditjen-pp.md). The development worker
uses the main Supabase project and the existing Pinecone development namespace.

## Visual and accessibility checks

Install a browser once with `npx playwright install chromium`, then run
`npm run test:ui`. Playwright starts the production build locally and checks
the catalog, export rankings, monthly charts, and green coffee outlook at phone, tablet, and
desktop widths. Published read-only Supabase data is required. The tests
intercept the AI request to exercise the response UI without using Gemini
quota. Set `PLAYWRIGHT_BASE_URL` to use an existing preview, or
`PLAYWRIGHT_CHROME_CHANNEL=chrome` to use an installed Google Chrome.

Shared UI tokens, surfaces, controls, and motion are in `src/app/globals.css`.
The Recharts panel loads separately from the server-rendered market metrics
and tables.

The landing controls use the shadcn/ui New York Button, with registry aliases
in `components.json`. The full-page ocean backdrop follows the scroll position
and holds its frame when visitors stop. A Three.js globe rotates gently while in view
and shows illustrative routes from Jakarta to ports across Asia, Africa, Australia,
and the Americas. Route pulses stop after the initial introduction. Reduced-motion
settings keep both layers still, and browsers without WebGL use a static globe.
