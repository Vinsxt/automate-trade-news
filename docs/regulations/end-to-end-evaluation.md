# Task 12 regulatory RAG end-to-end evaluation

Evaluated on 5 December 2026 against the private development application.
Supabase held 30 indexed documents, 1,398 published vector IDs, and 23
reviewed product excerpts. Three document versions remained held.
There was no corpus publishing or ingestion. Four of the 12 catalog
products have verified national tariff-line evidence with limited scope.
The other eight still have general export evidence only.

The API returns the main evidence status, cited takeaways, full excerpts,
source locators, dates, product applicability, separate generation and
retrieval modes, and missing information. Before this evaluation the
Task 11 median HTTP time was 10.6 seconds. Its observed fallbacks included
provider failures and invalid model selections.

## Live answers and fixes

Both comparison passes made the same 27 authenticated HTTP requests,
using two clients against the same corpus. All returned HTTP 200. The cases
included seven general questions, all 12 catalog products, and eight scope
and coverage controls. The baseline used 16 fresh Gemini answers, one
validated cache hit, eight insufficient responses and two excerpt
fallbacks with evidence. The retest used four fresh Gemini answers, 14
validated cache hits and nine insufficient responses. Across both passes,
the provider reported 51,516 input tokens and 2,864 output and thinking
tokens. No audit found an invalid citation reference, non-government
source, wrong product tariff mapping or future-dated historical citation.

| Beginner question | Baseline | Retest and limitation |
| --- | --- | --- |
| Bagaimana cara memulai ekspor dari Indonesia? | Cited PEB starting point | Retained the PEB starting point and exceptions caveat. |
| Apa saja dokumen yang diperlukan untuk ekspor? | Cited document list | Retained invoice, packing list, transport document and other applicable documents under Pasal 12. |
| Apakah saya perlu memiliki perusahaan untuk ekspor? | Retrieved special-zone and parcel rules | Abstained. Those provisions discuss regulated actors in particular settings. The answer explains that a general company requirement remains unverified. |
| Apa itu PEB dan bagaimana prosesnya? | Insufficient | Informal phrasing now retrieves Pasal 2 and supports a cited explanation of filing with the Customs Office, subject to exceptions. |
| Apa perbedaan invoice dan packing list? | Cited postal provisions | Cites the general customs document list in Pasal 12. The final response is partial and explains that the cited clause lists both documents separately. Document definitions remain missing. |
| Apakah semua produk memerlukan izin ekspor? | Insufficient | Remained insufficient. There was no universal permit determination. |
| Bagaimana cara mengetahui apakah produk terkena pembatasan ekspor? | Insufficient | Remained insufficient for the broad determination. A current tariff-line schedule is needed. |

### Coverage and abstention controls

- The foreign-only import question initially returned Indonesian export
  evidence. It now returns the destination-scope warning with zero
  citations. In the final focused recheck it skipped domestic retrieval,
  query embedding and Gemini. The endpoint took 0.48 s after request
  processing began, or 0.85 s measured by the client.
- The CPO rate question cites the reviewed historical schedule entry and
  explicitly identifies the missing current rate for the exact tariff line
  and shipment date. The missing national line 1511.90.99 returned general
  PEB evidence, with no palm duty row.
- Unsupported HS 854231 and the lunar-material question returned
  insufficient evidence. No restricted or permit-free conclusion was drawn.
- Coffee's disputed Permendag 109/2018 and the held Permendag
  07/M-DAG/PER/2/2016 were excluded from current claims. Official raw
  metadata conflicts remain recorded in the [coverage and recovery reports](product-coverage.md).
- The 1900 historical query returned insufficient evidence through
  PostgreSQL. It returned no contemporary rubber or general PEB provision.

### Representative source review

- **PEB and documents.** The answer points the exporter to the Customs
  Office and preserves the exceptions caveat. The document checklist
  reflects Pasal 12(4), including additional documents when required.
  Pasal 12 lists invoice and packing list separately, which supports the
  narrower comparison answer. [Pasal 2, PDF p. 4](https://peraturan.go.id/files/bn1115-2022.pdf#page=4) · [Pasal 12, PDF p. 11](https://peraturan.go.id/files/bn1115-2022.pdf#page=11)
- **Natural rubber.** The cited wording requires the producer-exporter to
  hold TPP SIR for the grade shown in the excerpt. The output preserved the
  link to exceptions and verification status. The source identifies the
  covered grades and the amendment changes Pasal 13. [Permendag 1/2026, PDF p. 4](https://peraturan.go.id/files/permendag-no-1-tahun-2026.pdf#page=4) · [Permendag 26/2026](https://peraturan.go.id/files/permendag-no-26-tahun-2026.pdf)
- **Palm.** The answer identifies a listed CPO tariff line, withholds a
  current numeric rate and directs readers to the amended schedule. The
  original lists CPO under 1511.10.00. The reviewed fractions include an
  `ex` qualifier for branded packages of net weight no greater than 25 kg.
  [PMK 38/2024](https://jdih.kemenkeu.go.id/dok/pmk-38-tahun-2024/files) · [PMK 68/2025](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025/summary)
- **Wooden furniture.** The answer ties the V-Legal requirement to the
  reviewed national tariff lines. The PDF table contains rows 383 and 384.
  The answer preserves the unresolved status and annex caveat.
  [Permendag 5/2026 Annex III, PDF p. 510](https://peraturan.go.id/files/permendag-no-5-tahun-2026.pdf#page=510)

These comparisons used the original PDFs or their verified page captures.
The answer differentiates a quoted obligation from the recommendation to
check eligibility, scope, exceptions, or a newer official schedule.

## Product coverage matrix

General PEB evidence was returned for every catalog question. The four
partial rows contain verified tariff-line evidence. The classifications
reflect limited annex and legal-date coverage. A dash means insufficient
product-specific evidence for that dimension.

| HS 2022 and product | General PEB | Licence | Restrictions | Duty | Certification | Verified support, missing annexes and answer limitation |
| --- | --- | --- | --- | --- | --- | --- |
| 090111 Green coffee | Yes | — | — | — | — | General only. The 2018 and 2019 coffee rules remain held because official sources disagree on status. Current origin, inspection and coffee-specific documents remain missing. |
| 180400 Cocoa butter | Yes | — | — | — | — | General only. The inspection question lacks a verified product row. Cocoa-bean rules cannot establish cocoa-butter requirements. |
| 180500 Unsweetened cocoa powder | Yes | — | — | — | — | General only. Certification and origin annex rows remain unverified. |
| 151110 Crude palm oil | Yes | — | — | Partial | — | Partial. PMK 38/2024 Annex C p. 15 row 6. Current rates, reference price, and the amended annex remain unverified. Permendag 16/2026 is held for PDF identity. |
| 151190 Other palm oil and fractions | Yes | — | — | Partial | — | Partial. PMK 38/2024 Annex C p. 16 rows 18 and 23. The `ex` package condition remains explicit. PMK 68/2025 and the current trade restrictions require review. |
| 400122 Technically specified natural rubber | Yes | Partial | — | — | Partial | Partial. Permendag 1/2026 Pasal 2, 4 and 7 and Permendag 26/2026. The technical annex and transition dates remain unverified. The exception reference is available, with no blanket exemption. |
| 401110 Passenger car tyres | Yes | — | — | — | — | General only. Export restrictions remain unverified for finished tyres. The SIR rule was excluded. |
| 610910 Knitted cotton T-shirts and vests | Yes | — | — | — | — | General only. Tariff-line origin, licence and inspection evidence remain missing. |
| 620342 Woven cotton trousers | Yes | — | — | — | — | General only. No product-specific permit finding. Origin schedules and tariff-line restrictions need review. |
| 640399 Leather-upper footwear | Yes | — | — | — | — | General only. No verified inspection provision or reconciled origin annex for this product. |
| 640411 Textile-upper sports footwear | Yes | — | — | — | — | General only. Industry-level search leads need exact tariff-line evidence. |
| 940360 Other wooden furniture | Yes | — | — | — | Partial | Partial. Permendag 5/2026 Annex III, PDF p. 510, rows 383–384. Other timber annex requirements and the consolidated amendment chain remain unverified. |

## Grounding and provider reliability

Unit checks reject nonexistent IDs, unsupported text attached to valid
IDs, fabricated effective dates, universal permit claims, and wording
that removes an approved exceptions caveat. A mixed selection keeps its
valid section. Official citations remain server-built.

Six controlled HTTP probes used real hosted retrieval with provider
faults injected only in a local server. The local fixture intercepted
answer quota and cache calls, so injected results never entered hosted
answer usage or cache tables.

| Probe | Observed behavior |
| --- | --- |
| Gemini timeout | HTTP 200 with excerpts and retry available. Gemini stage stopped at 12.0 s. |
| Gemini HTTP 503 | HTTP 200 with excerpts and retry available. |
| Invalid structured output | HTTP 200 with excerpts and an invalid-output classification. |
| Valid ID with unsupported claim | HTTP 200 with excerpts and a grounding rejection. |
| Mixed valid and unsupported sections | Only the independently grounded section survived. |
| Pinecone timeout | PostgreSQL returned three citations via keyword fallback and the response disclosed that mode. |

The live frontend check used a narrow phone viewport. It opened the
preselected rubber question, submitted it, observed loading, opened
the official citation and expanded the excerpt, then selected green
coffee and asked the foreign-only question. That second answer displayed
the scope limitation and preserved the selected product. Excerpt-only
results are labeled and, when generation actually failed, include a retry
button that reuses the form. Generated sections link to the expandable
source evidence without repeating the full quote above it.

## Performance

These figures use the matched 27-case passes before the last foreign-only
fast path, which was measured separately. P95 uses nearest rank. PostgreSQL
request durations overlap and can exceed elapsed retrieval time.

| Stage | Baseline median / P95 | Retest median / P95 |
| --- | ---: | ---: |
| Query processing | — | 1.3 / 6.1 ms |
| Query embedding | 336 / 612 ms | 338 / 557 ms |
| Pinecone query | 2.23 / 2.63 s | 2.23 / 2.43 s |
| PostgreSQL retrieval requests, cumulative | — | 7.51 / 18.97 s |
| End-to-end retrieval | 6.88 / 9.33 s | 6.68 / 9.14 s |
| Evidence construction | 0.6 / 2.4 ms | 0.7 / 1.2 ms |
| Gemini generation | 3.78 / 5.20 s | 2.95 s median, 4 samples |
| Grounding validation | — | 0.5 / 22.8 ms |
| Total server HTTP | 10.83 / 15.01 s | 7.13 / 12.13 s |

In the retest the four fresh Gemini responses had a client median of
11.13 s. Fourteen cached responses had a 7.10 s median. Nine insufficient
responses had a 6.72 s median. The injected Gemini timeout took 22.67 s
overall before returning excerpts. Its provider error and validation
fallbacks took 7.77–8.71 s. These fault timings are controlled measurements,
with a real retrieval path.

Retrieval remained the largest normal stage. The observed query itself took
about 2.2 s, and the rest included publication, legal validity and evidence
reads. The existing model and index metadata checks now overlap because
they are independent. The retrieval improvement was small in this sample.
The total improvement also reflects the greater number of cache hits.
The foreign-only path avoids both costly provider calls entirely.

## Next corpus expansion

1. Recover the signed PMK 68/2025 Annex C and official shipment-date
   reference-price instruments. Verify the current CPO and fractions rates
   only when the exact tariff line, qualifying conditions and period align.
   [PMK 68/2025](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025/summary)
2. Reconcile the Permendag 23/2023 permit-policy chain through the
   signed fifth amendment. Prioritize the exporter and approval definitions
   and exact Annex I, IV and V product rows. Pair it with the current
   prohibition annex before answering questions about all permits or
   restricted goods. [Fifth amendment](https://peraturan.go.id/files/permendag-no-12-tahun-2026.pdf) · [Prohibition annex amendment](https://www.peraturan.go.id/files/permendag-no-6-tahun-2026.pdf)
3. Find applicable exporter eligibility, registration and supporting-document
   definitions in national rules and vetted Bea Cukai guidance before giving
   incorporation or invoice-versus-packing-list advice. Reconcile guidance
   citations with the signed customs rules. [Bea Cukai registration](https://www.beacukai.go.id/registrasi-kepabeanan) · [PEB supporting documents](https://www.beacukai.go.id/mandatory-upload-dokap-peb)
4. Reconcile the official revocation chain for the coffee rules and locate
   current coffee-specific origin and inspection guidance. Verify exact HS
   rows for cocoa butter and powder, apparel, tyres and footwear as separate
   products. Resolve the SIR certification annex and furniture exceptions
   before extending those answers. [Coffee status record](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-80-tahun-2019-tentang-perubahan-atas-peraturan-menteri-perdagangan-nomor-109-tahun-2018-tentang-ketentuan-ekspor-kopi)

## Corpus regression fixtures

The two skipped tests require external captures via
`REGULATION_TEST_SAMPLES`. The extraction test also requires the pinned
`REGULATION_E5_TOKENIZER`. The original files were absent locally.
This evaluation recovered the four documented official captures after
checking access policies. The BPK and Ditjen PP copies of the signed
fifth amendment matched byte-for-byte. Both fixture tests passed with
the actual tokenizer. The captures stayed outside the repository.

## Final verification

Lint, typecheck, and the production Webpack build passed. All 126 unit and
corpus tests passed with zero skips. All 12 Chrome checks passed across
phone, tablet, and desktop, including keyboard, accessibility, retry and
narrow-layout checks. The live browser and provider fault probes passed
separately. Pinecone independently reported 1,398 vectors at 1,024
dimensions in the existing development namespace.
