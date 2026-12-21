# BPS export operator runbook

## Configure and publish

1. Apply the versioned SQL migrations to the intended Supabase project.
2. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   for the web app. Set `BPS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the
   operator's `.env.local` or environment. Leave the BPS key out of deployment
   configuration for the read-only web runtime.
3. Run `npm run backfill:bps`. The batch checks coverage from 2022, skips years
   BPS reports as unavailable, and publishes all 12 products together. The
   current and previous years are requested again on subsequent runs to capture
   revisions. Pass `-- --refresh-history` to refresh older checkpoints.

A failed run leaves the previous public release accessible. Rerun after
resolving any source or storage failure. Monitor the first and last trade
months, their difference from the publication date, and any unavailable year.
Check the public catalog and a sample monthly row against the
[BPS Exim portal](https://www.bps.go.id/en/exim) before promoting a deployment.

## Verify a published BPS release

Run `npm run verify:bps` with the same operator environment to check the latest
release. To check a pinned release, run `npm run verify:bps -- <release-id>`.
The command reads the release's private source inputs and the BPS country master,
recomputes each destination-month value and weight for every product, and fails
if anything differs from the published release. It makes no database writes.
A later BPS revision can differ from the rows pinned at publication. Compare a
sample month with the public [BPS export portal](https://www.bps.go.id/en/exim)
for an independent check.

## Green coffee outlook

Configure `GEMINI_API_KEY` and the server's Supabase service credential if
generating AI outlooks. The default quota is one request per Pacific day.
The browser can request analysis of the latest release. Optionally pre-generate
with `npm run generate:explanations -- --coffee-outlook 1`. A failed generation
serves a dated BPS fallback or a summary built from the current data.

The green coffee market comparison shares the same quota. Its imports come
from the last published UN Comtrade coffee snapshot. The reader loads only the published snapshot and its import series. Check the two source
periods before reporting a data gap. The comparison labels its data-based
fallback when Gemini is unavailable or the quota has already been used.

## Historical releases

The BPS API returned no records for 2022 during the first backfill. BPS did
publish its 2022 annual figures, but this workflow only imports monthly records
from the automated trade feed. Historical import snapshots are preserved for rollback or audit and excluded
from BPS results. The old solar pilot link opens the current product catalog.
