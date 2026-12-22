# Owner testing · Offline regulation research

From the prepared product worktree, run `npm run dev:rag-offline`.
Open [the local research page](http://127.0.0.1:3142/regulations) and check for
**Local evaluation · Evaluasi lokal**. Stop if the banner is missing or the page
requests sign-in. Keep this listener off tunnels, proxies and shared networks.

## First-time preparation on a fresh checkout

Use a separate worktree without environment files, Node 24, npm and a regular
non-root user with writable temporary storage. Run `npm ci`. The launcher
reuses PostgreSQL 17 binaries and the pg driver in the ignored local directory.
For a new Apple silicon Mac without this cache, prepare it once with

```sh
npm install --prefix .deploy/rag --no-save pg@8.23.1 @embedded-postgres/darwin-arm64@17.12.0-beta.19
```

On other Unix systems install just pg under that prefix and set PGBIN to the
absolute directory containing initdb, pg_ctl and postgres. No running database,
connection string, account, tokenizer or API key is required.

## Five-minute check

- [ ] Choose a product or leave general research selected. Ask a question in your
  own words in Indonesian or English. Click **Ask about regulations** or press
  Ctrl/⌘ + Enter. Avoid personal data.
- [ ] Read the status and limitations. Follow a numbered link to the article,
  expand the original passage and check the page. Official links leave the
  app and require internet access.
- [ ] Use **Ask a follow-up** or **Ajukan pertanyaan lanjutan**. Add a destination,
  correct a product and check which facts survive. Only the last resolved
  question is retained in memory. Changing the selector clears prior context.
- [ ] Try something outside the available evidence. Check for honest uncertainty.
- [ ] Click **New research** to clear the question, selection, answer and context.
  Try a different topic independently.

Press Ctrl+C in the launch terminal to close Next and remove the temporary
socket-only cluster. For an already-running background session, verify the
listener with `lsof -nP -iTCP:3142 -sTCP:LISTEN` and its command with
`ps -p PID -o command=`. Send `kill -TERM PID` only to the confirmed owner
server. Replace PID with its process number.

## Scope and troubleshooting

- Free-form questions run through the application parser, PostgreSQL keyword
  retrieval, ranking, applicability checks and deterministic citation logic.
  No vector search, live AI, account quota, artificial daily limit or chat history.
  Other application APIs are disabled. Answers may differ from hosted research.
- The [reviewed passages](source-verification-14-11c.md) replace older rows for
  the same two instruments in the [expanded snapshot](rag-quality-evaluation.md).
  The reference date is 21 December 2026. Local test records represent a limited
  review. No conditional eligibility override is used. Even an active status is
  specific to this snapshot. Verify current amendments, exceptions, tariff lines
  and destination rules separately. Coverage is incomplete, especially for
  licensing and shipment-specific requirements.
- If startup fails, check the worktree, cached packages, free port 3142 and
  whether another Next dev server holds this worktree. Stop your other server
  first. Keep credential files in their own checkout. Use exactly the linked
  numeric address. Restart after changing the worker or evidence.
- If a request fails, check the terminal and reload. For missing evidence,
  try a precise article or tariff code and record the original miss below.

## Feedback per case

| Field | Notes |
| --- | --- |
| Question and preceding turns | |
| Actual response and source IDs | |
| Expected behavior | |
| Answer relevance | |
| Answer completeness | |
| Ease of understanding | |
| Citation usefulness | |
| Follow-up correctness | |
| Problem severity (minor, major, blocking) | |
| Additional notes, language and device | |

## Batch E retest

Paste the numeric URL directly in the address bar if a link is denied.
The server rejects the localhost hostname and cross-site requests.
Try your own wording for a first export, document functions in either order,
a product correction and a cost estimate. Use **New research** between
independent cases. Record your observations before reading the
[internal replay and limitations](owner-feedback.md).
