# Monthly subscription pricing

The Pro price is the USD 5 benchmark multiplied by Bank Indonesia's USD/IDR
JISDOR fixing, rounded to the nearest Rp1,000 in PostgreSQL. The pricing month
starts at 00:00 Asia/Jakarta. BI publishes a working day's fixing after midnight,
so the update selects the latest fixing dated before the first of the month.
Across weekends and holidays it uses the most recent published working day.
The 14-day lookback rejects older values if the publication is incomplete.

The December 2026 cutoff was 1 December at 00:00 WIB. The latest available fixing
was **18,392.00 IDR/USD on 30 November 2026**, which gives **Rp92,000 per 30 days**.
The reference date matters even when a later day publishes the same rate.
[Bank Indonesia JISDOR](https://www.bi.go.id/id/statistik/informasi-kurs/jisdor/default.aspx)

The updater uses BI's documented `getSubKursJisdor3` historical service and
checks the returned USD unit, fixing values, publication date, and XML format.
The live service and the published JISDOR table agreed on the December fixing.
Automated execution stays disabled until the runner can retrieve the source
and the operator checks BI's access conditions.
[BI service reference](https://www.bi.go.id/biwebservice/wskursbi.asmx?op=getSubKursJisdor3)

## Run the update

```sh
npm run pricing:update -- --verify-source
npm run pricing:update
```

The first command checks the BI source and result without a database write.
The second uses the existing operator Supabase credentials after the pricing
migration has been applied to the intended project. For an ongoing or earlier
month, pass `--month YYYY-MM` if needed. The command requests the historical
date range automatically. If recovering from an outage using an already saved
official XML response for that exact range, verify its provenance and use
`--source-file path/to/saved-jisdor.xml` with `--verify-source` before writing.
Pricing does not accept an arbitrary rate argument or today's
fixing as a substitute for missing history.

An existing month's price is final. Concurrent updates insert at most one row
and return the stored result. Failed updates report the month, error category
and known fallback month in the operator or Actions logs. Once source access
recovers, run the same command again. The Account and Pricing pages show the
last verified price when the current month is missing, or an unavailable
message if there is no verified price. Free access continues independently.

## Enable the existing GitHub Actions schedule

The workflow is gated by `SUBSCRIPTION_PRICING_ENABLED`. Leave it unset while
the feature is under review. After the migration is authorized and applied,
run the workflow's source-only check from the default branch and confirm the
official source access and cutoff. Then set `SUBSCRIPTION_PRICING_SUPABASE_URL`
for the intended project and set `SUBSCRIPTION_PRICING_SERVICE_ROLE_KEY` as a
GitHub Actions secret. Enable the schedule with `SUBSCRIPTION_PRICING_ENABLED=true`.
It starts at 00:17 WIB on the first, with retry slots on the second and third.
A successful month skips BI on subsequent runs. After the final retry slot,
use the manual operator command. Keep service credentials out of the app's
public pricing reader. [GitHub Actions scheduling](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Future order integration

`readCurrentProPrice()` exposes the selected immutable `pricing_month` key,
`price_idr` and current/fallback status to the server. Future orders should store
both the pricing key and the accepted IDR amount at creation, and validate
payment against that original amount. An unavailable result supplies no amount.
Pricing updates leave existing subscription periods and allowances intact.
