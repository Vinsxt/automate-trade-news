# Phase 14.11E · Owner feedback

## Criteria fixed before replay

Run `node tests/rag/owner/replay.mjs` against the dedicated local launcher.
One turn per case except explicit parent IDs. Never send labels or expected evidence.
Count useful only for relevant, traceable content or a specific actionable
question or next step that addresses the actual gap. A status, generic caution,
link or an unexplained excerpt alone earns no credit. For comparisons require
at least one grounded function and disclosure of unresolved dimensions.
Check beginner orientation for declaration and/or supporting documents.
Check clarification for missing facts only. Count each named entity once per
turn, separately for recognition and linked explanatory coverage. Check every
section link against a returned passage and official URL. Review all supported
results for scope and retain previously justified complete answers. Record
median and p95 HTTP wall time including local PostgreSQL. These are internal
checks, not independent owner ratings.

## Baseline at 704314d

[Diagnostic trace](../../tests/rag/owner/baseline.json) pairs the interactive
HTTP responses with an instrumented replay of the same worker against a
fresh cluster. Candidate keys are SQL hits before hydration. General PMK
and product rows may also enter directly. Ranked triples give the inventory
key, current-law eligibility and warnings. Empty ranking precedes composition.
The selected rows link the displayed section IDs to their provision.

- 01 treated prior personal experience as a historical lookup. Conversational
  words defeated the overview allowlist too. B3 missed the exporter synonym.
- 02, A3 and A4 expanded both aliases but exposed only PEB to procedure
  consumers. The all-concepts-per-passage check rejected the filing clause
  before ranking. A2 had zero SQL hits. Batch C documented the NPE text but
  neither expanded nor clause validation rows supplied the passage to the
  interactive cluster. Group D supplies declaration and checklist passages,
  without the conditional Group B status override. A1, B1 and B2 reached them.
- 03 surfaced general filing, checklist, unverified licensing and quarantine
  context. No Japan-specific or complete permit decision was established.
  04 recognized powder but dropped Japan and the task on correction, then
  displayed only excerpts. 05 had no evidence of total fees or elapsed days
  and gave no practical way to verify either.

## After the changes

With the [offline launcher](owner-manual-testing.md) running, use these commands
in a separate terminal in the product checkout.

```sh
node tests/rag/owner/replay.mjs > /tmp/owner-feedback.jsonl
node --conditions=react-server --import tsx tests/rag/owner/score.ts /tmp/owner-feedback.jsonl
```

Only 04 follows 03 in the first twelve. Two further cases supply missing
shipment facts after a beginner prompt. The other cases start fresh.
[Replay inputs](../../tests/rag/owner/cases.json) and
[scorer](../../tests/rag/owner/score.ts) stay outside the product bundle.

| Case | At 704314d | After | Grounding and limit |
| --- | --- | --- | --- |
| 01 First export | Insufficient | Partial | PMK 155 Art. 2(1) and 12(4). Ask product and destination. |
| 02 PEB, NPE and use | Insufficient | Verify | Separate cited functions. No automatic sequence or guaranteed issuance time. |
| 03 500 kg coffee to Japan | Partial | Partial | General filing and paperwork retained. HS 090111 is catalog context. National quarantine options and licensing require verification. No Japanese import decision. |
| 04 Change to cocoa powder | Verify | Partial | Keeps Japan, switches to HS 180500 and row 505. No assumption of identical permits. |
| 05 Total fees and time | Insufficient | Insufficient | Request an itemized quote and processing time from each issuer. No estimate invented. |
| A1 PEB | Supported | Supported | Retains the filing provision and exception caveat. |
| A2 NPE | Insufficient | Verify | Article 1 point 24, explanatory context only. |
| A3 PEB versus NPE | Insufficient | Verify | Both functions, PEB first. |
| A4 NPE versus PEB | Insufficient | Verify | Same sources, NPE first. |
| B1 Export documents | Supported | Supported | Filing and transport paperwork retained. |
| B2 How to start | Partial | Partial | Adds targeted shipment questions to the overview. |
| B3 Becoming an exporter | Insufficient | Partial | Customs orientation, no blanket business eligibility claim. |

### Evidence boundaries

The [Batch C review](source-verification-14-11c.md) documented two sources
that were absent from the pooled interactive inventory. The local supplement adds
an abridged [PER-9/BC/2023 Article 1 point 24, page 4](https://jdih.kemenkeu.go.id/api/download/190002a9-b48e-4666-8190-8731bbef4b29/PER_9_BC_2023.pdf)
and [Aceh Customs guidance](https://kanwilaceh.beacukai.go.id/mandatory/invoice-packing-list.html).
The former explains the note. The [registry history](https://jdih.kemenkeu.go.id/dok/per-9-bc-2023)
requires review of partial repeals. No commencement, blanket current-law
status or service time was inferred. The latter explains commercial versus
physical details and is guidance only. Ellipses identify omitted text.
Neither is published. The earlier clause snapshot stays frozen.
The [PMK 155 filing and checklist text](https://peraturan.go.id/files/bn1115-2022.pdf)
does not resolve product permits. A checklist naming two documents also
does not establish their distinct functions.

A combined query puts entity aliases first within the existing SQL term
budget. Candidate ranking reserves an explanatory passage per entity where
available, then includes context and exceptions. The established direct
selection and outcome checks still control full support. No extra semantic
or model request is used to split a question.

### Internal measurements

| Measure | Before | After |
| --- | ---: | ---: |
| Useful under the task-specific rubric | 10/42 | 42/42 |
| Supported | 5/42 | 5/42 |
| Partial | 4/42 | 20/42 |
| Verification required | 2/42 | 12/42 |
| Clarification classification | 1/42 | 1/42 |
| Insufficient, excluding clarification | 30/42 | 4/42 |
| Targeted clarification checks | 1/19 | 19/19 |
| Linked functions in multi-entity requests | 0/21 | 19/21 |
| Resolved explanatory section links | 15/15 | 69/69 |
| Local HTTP median / p95, ms | 3 / 7 | 4 / 8 |

The parser recognized all 26 labeled entity mentions. Both missing functions
were SKA in different comparisons. The previous scalar cannot express the
same entity list. All 131 final citation entries included text and an official
URL. Link checks verify references and URL structure, not live availability.
Five expected supported cases survived, with zero unexpected supported
classifications. Usefulness includes a targeted next action, such as checking
processing time or destination rules. It does not measure legal correctness.
Case-specific assertions were implemented after the baseline from the initial
rubric. This small internal set needs independent owner review. Latencies are
one local run, not a performance guarantee.

Group B passed six modes with 19/19 eligible positives and 47/53 points
in the disabled mode. Group C passed its existing checks. Group D retained
14/14 development and 6/6 held-out positives. The initial Group B D05 failure
caught loss of joint checklist context and was corrected without changing
expectations. Desktop, tablet and phone Chrome passed keyboard, comparison,
source expansion, reset, isolation and accessibility checks. The local
consolidated regression passed 185 with two unavailable PDF captures skipped.
Lint and typecheck passed. Production isolation uses the unchanged launcher
guard and Batch D route check, with the production build delegated to CI.

### Actual local excerpts

**01** Saya belum pernah melakukan ekspor sebelumnya, apa saja yang harus saya persiapkan kalau ingin mulai ekspor barang dari Indonesia?

> Prosedur — Mulai dengan Pemberitahuan Pabean Ekspor (PEB). Ketentuan ini mengarahkan pemberitahuan barang ke Kantor Pabean. Periksa pengecualian yang berlaku. [S1]
>
> Dokumen yang diperlukan — Siapkan invoice, packing list, dan bill of lading atau airway bill. Sertakan dokumen lain yang diwajibkan oleh aturan ekspor untuk barang Anda. [S3]
>
> Produk apa yang ingin Anda ekspor dan ke negara mana? Cukup jelaskan produknya terlebih dahulu.

**02** Apa itu PEB dan NPE? Apa perbedaan keduanya dan kapan saya membutuhkannya?

> PEB · Pemberitahuan Ekspor Barang — Mulai dengan Pemberitahuan Pabean Ekspor (PEB). Ketentuan ini mengarahkan pemberitahuan barang ke Kantor Pabean. Periksa pengecualian yang berlaku. [S1]
>
> NPE · Nota Pelayanan Ekspor — Pasal 1 angka 24 menjelaskan nota untuk pemasukan barang ekspor ke kawasan pabean dan/atau pemuatan ke sarana pengangkut. Konfirmasikan dampak pencabutan sebagian aturan ini kepada Bea Cukai. [S2]
>
> Sumber belum memastikan urutan atau waktu penerbitan untuk kiriman Anda. Konfirmasikan prosedurnya kepada Bea Cukai.

**05** Berapa total biaya yang harus saya keluarkan untuk mengurus seluruh perizinan ekspor kopi dan berapa hari sampai semuanya selesai?

> Ketentuan khusus produk yang terverifikasi untuk pertanyaan ini.
> Minta rincian tarif dan waktu layanan setiap izin dari instansi penerbit. Sumber belum memastikan total biaya atau lama pengurusan.

**A1** Apa itu PEB?

> Prosedur — Mulai dengan Pemberitahuan Pabean Ekspor (PEB). Ketentuan ini mengarahkan pemberitahuan barang ke Kantor Pabean. Periksa pengecualian yang berlaku. [S1]
>

**A2** Apa itu NPE?

> NPE · Nota Pelayanan Ekspor — Pasal 1 angka 24 menjelaskan nota untuk pemasukan barang ekspor ke kawasan pabean dan/atau pemuatan ke sarana pengangkut. Konfirmasikan dampak pencabutan sebagian aturan ini kepada Bea Cukai. [S1]
>

**A3** Apa perbedaan PEB dan NPE?

> PEB · Pemberitahuan Ekspor Barang — Mulai dengan Pemberitahuan Pabean Ekspor (PEB). Ketentuan ini mengarahkan pemberitahuan barang ke Kantor Pabean. Periksa pengecualian yang berlaku. [S1]
>
> NPE · Nota Pelayanan Ekspor — Pasal 1 angka 24 menjelaskan nota untuk pemasukan barang ekspor ke kawasan pabean dan/atau pemuatan ke sarana pengangkut. Konfirmasikan dampak pencabutan sebagian aturan ini kepada Bea Cukai. [S2]
>
> Sumber belum memastikan urutan atau waktu penerbitan untuk kiriman Anda. Konfirmasikan prosedurnya kepada Bea Cukai.

**B3** Saya ingin menjadi eksportir, harus mulai dari mana?

> Prosedur — Mulai dengan Pemberitahuan Pabean Ekspor (PEB). Ketentuan ini mengarahkan pemberitahuan barang ke Kantor Pabean. Periksa pengecualian yang berlaku. [S2]
>
> Dokumen yang diperlukan — Siapkan invoice, packing list, dan bill of lading atau airway bill. Sertakan dokumen lain yang diwajibkan oleh aturan ekspor untuk barang Anda. [S3]
>
> Produk apa yang ingin Anda ekspor dan ke negara mana? Cukup jelaskan produknya terlebih dahulu.
