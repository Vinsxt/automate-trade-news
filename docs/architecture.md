# Publishing a BPS export release

The operator batch reads BPS’s full HS code list, country master, and monthly
export endpoint. It requests the HS 2022 tariff lines under each of the 12
catalog codes. It checks available months against BPS’s monthly HS chapter 09
series. Inputs are immutable and keyed by the digest of the source rows.
Historical checkpoints avoid repeated BPS read calls.

The batch aggregates FOB value and net weight to HS6, destination, and month
and publishes the full product catalog in a single Supabase transaction. A
release includes input references, covered trade months, and a publication
timestamp. Next.js reads the published product series through the public reader.
Ranking and comparison are computed from that pinned series. Raw rows and input
identifiers are private.

The green coffee POST route uses the same BPS release as the UI. Gemini receives
normalized finding categories and returns evidence IDs. The app validates those
IDs and renders statements from the pinned data. The cache key includes the
evidence, prompt version, and model. BPS and legacy reservations share the
operator quota. Earlier BPS analyses can be dated fallbacks. The client owns the
minimum loading display.

The pre-BPS import rankings are retired. The two-market green coffee comparison
reads annual all-supplier imports from the last published UN Comtrade coffee
snapshot. BPS rankings continue to use BPS releases. The former ranking URLs
resolve to their corresponding product or destination views when available.

The comparison POST route sends only anonymous BPS signals and structured
shipment context to Gemini. Import observations stay in the comparison UI.
The comparison uses the coffee analysis cache and daily quota, with its own
prompt version and a deterministic fallback for the exact pair and scenario.

The freight quote reviewer parses the pasted text in the browser. The POST
endpoint accepts bounded line numbers and charge categories and returns a
validated priority. It uses the shared Gemini quota. Quote text and amounts
stay in the browser. Confirmed freight totals and optional delivery details
persist with the plan.

The buyer offer check uses the same shared quota for anonymous issue codes.
The browser retains the pasted offer and locally compares confirmed fields
with the draft and the freight quote. It previews the existing budget
calculation and saves the confirmed buyer amounts and terms the seller applies.

The readiness review derives its checklist from the current local draft,
including the freight-exclusion confirmation and available cash. Gemini
selects an issue from anonymous codes using the shared quota. The browser
computes and retains the cash figures and renders the action.
