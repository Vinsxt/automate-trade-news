# Google Sign-In

Trade browsing is open without registration. AI research requires a Google
account verified by Supabase Auth. The existing account page shows the current
plan and allowance and supports sign-out on the current device. Signing in on another
device uses the same Supabase account ID.

## Configure the existing project

1. In Google Cloud, configure the OAuth consent screen and create a Web application
   OAuth client. Add the Supabase project’s exact Auth callback as the authorized
   Google redirect URI. The usual path is
   `https://<project-ref>.supabase.co/auth/v1/callback`. Use the URI shown in the
   Supabase Google provider panel.
2. In Supabase Auth, enable Google and enter that client ID and secret. Keep the
   secret in Supabase. For a Google app in testing mode, add the intended test
   accounts to its consent configuration.
3. Set the Supabase Site URL to the actual app URL. Add the exact app callbacks
   to the redirect allowlist. Local development uses
   `http://localhost:3000/auth/callback`. Add the equivalent `127.0.0.1` URL only if
   you use that address. Add the exact HTTPS production callback when deploying.
4. Set `ACCOUNT_AUTH_ORIGIN` to the exact hosted HTTPS app origin without a trailing
   slash. Continue using the project’s existing public Supabase URL and key.
   Keep the AI feature disabled in production during deployment verification.
5. Apply pending migrations before enabling AI on the matching application version.
   The hosted development project already has account admission migration
   `20261213080612` and subscription migration `20261213084604`. Apply only
   migrations missing from the target project's ledger.

[Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) ·
[Supabase redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls).

## Access model

The server exchanges the OAuth code using PKCE and holds the Supabase session in
host-only HttpOnly cookies. HTTPS cookies also require Secure and use SameSite=Lax
for the callback. Sign-out revokes the current device’s session. The server
verifies the Supabase user before reading private account information or admitting
AI work.

New accounts start on Free, with 5 AI questions per Jakarta day and 50 per
Jakarta calendar month. Pro gives 20 per day and 300 per 30-day paid period.
Expiry falls back to Free automatically. The same verified Supabase user ID
shares allowance across devices within the environment. Browser roles have
no direct subscription or quota access. Production still binds Turnstile
proof to the account and applies IP limits, provider caps, and the kill switch.

An operator can grant Pro in a controlled environment using the service role and
a stable unique purchase identifier:

```sql
select public.grant_account_pro('<auth-user-uuid>'::uuid, '<purchase-uuid>'::uuid);
```

Retries with the same purchase ID are idempotent. Early renewal queues another
term at expiry and keeps the current term's usage. The daily counter spans plan
changes, and the Free calendar-month counter includes Pro usage. The USD 5
benchmark is internal. Account and Pricing show the verified IDR price for a
30-day term. The [monthly pricing runbook](subscription-pricing.md) covers
price updates and fallback behavior. Checkout and billing are deferred.

## Verification

Check the account page signed out, Google login, account reload in two browsers,
logout on one device, and ordinary trade browsing while signed out. Check that a
signed-out AI request returns `sign_in_required` and no work is admitted. The
repository's [SQL test](../supabase/tests/account_ai_admission.sql) checks daily and
monthly caps, lease behavior, and database role grants without modifying fixtures
outside its transaction. The [subscription SQL test](../supabase/tests/subscription_entitlements.sql)
exercises plan transitions, Jakarta boundaries, refunds, and tier capacity.

### Hosted development verification

The account admission migration is recorded as `20261213080612` on the existing
development project. Its SQL is unchanged from the reviewed migration in PR #26.
The project had 95 regulatory documents and one trade release before and after
application. The existing table grants and RLS policy fingerprint matched.
The hosted SQL test passed inside a rolled-back transaction. It exercised
the five-per-day ceiling across IP identities, monthly exhaustion, the Jakarta
reset, denial before lease creation, and restricted browser role access.


Hosted development also has the subscription migration under `20261213084604`,
the ID Supabase assigned when applying the reviewed SQL originally committed
as `20261213082306`. The repository filename follows the hosted ledger. The
migration SQL is byte-for-byte identical, and all 30 repository IDs match the
hosted ledger. Existing data, private Storage, policies, grants, and usage
records matched the pre-apply snapshots. The first-day backfill added one account
day row and seven Free provider rows.

Hosted checks exercised both plan limits, Jakarta rollover, renewal, expiry,
refunds, role restrictions, and provider capacity inside a rolled-back
transaction. Concurrent HTTP checks rejected all 33 requests for an exhausted
synthetic account, including requests that waited on its advisory lock.
The temporary Pro grant used in localhost Chrome and the synthetic quota row
were removed. The test account's original Free allowance was confirmed in
Supabase.
