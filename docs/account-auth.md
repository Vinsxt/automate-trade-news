# Google Sign-In

Trade browsing is open without registration. AI research requires a Google
account verified by Supabase Auth. The existing account page shows the current
Free allowance and supports sign-out on the current device. Signing in on another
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
5. Apply the account admission migration through the existing migration process
   before enabling AI routes on this version.

[Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) ·
[Supabase redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls).

## Access model

The server exchanges the OAuth code using PKCE and holds the Supabase session in
host-only HttpOnly cookies. HTTPS cookies also require Secure and use SameSite=Lax
for the callback. Sign-out revokes the current device’s session. The server
verifies the Supabase user before reading private account information or admitting
AI work.

Registered accounts currently receive the Free allowance. The server uses the
verified Supabase user ID and never reads a plan name or limit from user-editable
metadata. The same account uses a single subject across devices. There are five
AI questions per UTC day and fifty per Jakarta calendar month, subject to shared
capacity. The existing trusted runtime role checks allowance atomically with
daily limits and concurrency. Browser roles cannot read the quota tables or invoke
the admission RPC. A production Turnstile proof is bound to the verified account.
IP limits, the provider budget and the kill switch still apply.

Paid entitlement storage and the payment gateway are separate future work.

## Verification

Check the account page signed out, Google login, account reload in two browsers,
logout on one device, and ordinary trade browsing while signed out. Check that a
signed-out AI request returns `sign_in_required` and no work is admitted. The
repository's [SQL test](../supabase/tests/account_ai_admission.sql) checks daily and
monthly caps, lease behavior, and database role grants without modifying fixtures
outside its transaction.

### Hosted development verification

The account admission migration is recorded as `20261213080612` on the existing
development project. Its SQL is unchanged from the reviewed migration in PR #26.
The project had 95 regulatory documents and one trade release before and after
application. The existing table grants and RLS policy fingerprint matched.
The hosted SQL test passed inside a rolled-back transaction. It exercised
the five-per-day ceiling across IP identities, monthly exhaustion, the Jakarta
reset, denial before lease creation, and restricted browser role access.
