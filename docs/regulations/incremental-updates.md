# Incremental regulatory updates

Run from the operator checkout with the existing hosted development Supabase credentials, Pinecone Starter development namespace and pinned E5 tokenizer. The command runs independently of Next.js.

```sh
npm run regulations:update
npm run regulations:update -- --instrument=10/2024 --instrument=23/2023
npm run regulations:update -- --topic="Keterangan Asal"
```

The default run uses official Ditjen PP registry searches, product aliases for the twelve supported products, the least recently checked stored references, and linked amendments or revocations. The 90-day window limits older, previously unknown results from general discovery. Known references, linked instruments, unknown dates, and dated amendments remain eligible. An explicit instrument or topic supports historical backfill without the default window. Source classification, transport restrictions and signed-original validation still apply.

## Limits and recovery

| Option | Default | Maximum |
| --- | ---: | ---: |
| `--window-days` | 90 | 730 |
| `--requests` | 120 | 200 |
| `--downloads` | 12 | 20 |
| `--max-file-mb` | 50 | 50 |
| `--recheck` | 8 | 30 |
| `--extracts` | 12 | 50 |
| `--vectors` | 500 | 5,000 |
| `--batch` | 16 | 32 |
| `--tokens` | 75,000 | 150,000 |

Use `--resume=<crawl-id>` from a partial run to resume its saved source frontier. Use `--process-only` to drain stored extractions and continue vector checkpoints without another crawl. A signed-original review recorded in code can be applied with `--process-only --reviewed-version=<version-id>`. Existing reviewed revisions and successful extractions stay in place on repeat. The operator uses the lesser of the configured monthly token limit and 1,000,000, together with the existing limits for upserts and verification reads. A bounded run can finish with pending work.

One atomic lock object in the existing private Storage bucket serializes updates across operator machines. Ctrl-C and SIGTERM let the active stage finish before releasing the lock. If a process is killed before it can release the lock, identify the run from its logs, confirm the process has ended on its execution host, and remove only `operator/incremental-update.lock` from the private `regulations` bucket through Supabase Storage. Then resume the saved crawl or use `--process-only`. Run the low-level acquisition, extraction, and vector repair commands separately from an update.

## Results and scheduling

Save the command output to inspect the final `regulation_update_finished` JSON and detailed events. The summary includes the crawl checkpoint, newly stored originals and versions, held extractions, indexing progress, recorded relationships, passage use, registered original bytes, and monthly headroom. The dashboard's physical Storage measurement also includes any incomplete uploads. Review holds and legal conflicts against signed sources before reprocessing. A complete document becomes searchable after its matching vectors are visible. Production publication and withdrawal remain separate operator decisions.

For a future weekly trigger, configure an existing authorized operator environment to invoke the same command. First verify the source owner's automation policy, the environment's scheduling and runtime allowances, the developer credentials, and the available provider budget. Retain the run output and inspect the summary before advancing incomplete work. No schedule is active.

## Hosted verification on 11 December 2026

The first bounded run verified unchanged Permendag 23/2023 and 22/2023 and acquired the official Permendag 10/2024 and 8/2022 originals. PP 29/2021 failed the existing original-selection gate. That run refreshed metadata on 38 vectors using the existing cache with zero passage calls. A competing update received `update_lock_unavailable`.

The signed Permendag 10/2024 review limited search to the body. The 2-vector run saved both checkpoints and kept the incomplete document out of search. The next run wrote the remaining four and made the document searchable. Repeating the two original URLs then produced two unchanged results and zero new files, versions, extractions, embeddings, or vector writes. [Signed original](https://peraturan.go.id/files/permendag-no-10-tahun-2024.pdf#page=3). A bounded resume reused the crawl ID, recognized Permendag 19/2021 as unchanged, and recorded one additional registry relationship without extraction or vector work.

The next backfill stored Permendag 11/2024, then the signed review verified the body through PDF p. 5. Both 2024 amendments began on 1 June and preserve their parent bodies with scoped amendments. Permendag 10/2024 changes Article 6 and the prohibition annex. Permendag 11/2024 changes Article 49 and replaces Annex I. The unreviewed table rows stay excluded. Permendag 21/2024 returned a rejected redirect, and Permendag 8/2022 remains held for OCR and legal-status reconciliation. [Signed export-policy amendment](https://peraturan.go.id/files/permendag-no-11-tahun-2024.pdf#page=3).

The paced loopback RAG checks returned HTTP 200 for all eight requests. PEB, IA-CEPA proof procedures, and the historical 10/2024 amendment returned grounded Gemini answers. Historical coffee, CPO duty, natural rubber and wooden furniture returned their expected official evidence. The current CPO permit question returned general customs citations and partial evidence without a permit identifier.

The current palm-oil permit, newest schedules, reference price and brand evidence, and admissible IA-CEPA product schedule still require verified originals. The older Permendag 23/2023 annexes still need reliable row recovery and competing amendment checks. The existing [twelve-product coverage matrix](targeted-corpus-recovery.md) retains the verified limits. Permendag 16/2026 remains quarantined.

The date-boundary search excluded Permendag 11/2024 on 31 May 2024 and returned its Article 49 on 1 June. The closing development inventory contained 95 unique original hashes and 95 Storage objects, 76 indexed documents, 3,835 extracted pages with a usable text layer, 2,837 searchable chunks and Pinecone vectors, 72 verified relationship rows, and 19 held originals. The 32 reviewed tariff-line excerpts remained unchanged. Private Storage totalled 208,998,523 bytes. The two signed reviews added 13 vectors with 3,092 passage tokens, leaving 337,313 under the shared cap at the last update snapshot. Production had zero publications and vectors.
