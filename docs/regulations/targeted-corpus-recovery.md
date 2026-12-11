# Task 13.1 targeted corpus recovery

Hosted development results on 9 December 2026, Jakarta time. The existing Ditjen PP adapter acquired seven enacted originals. The extraction worker recovered six previously held originals and promoted all thirteen through the existing development vector operator. The Supabase corpus tables retained RLS, `anon` had no document SELECT grant, and the Storage bucket remained private. The Pinecone production namespace and database production checkpoints both held zero records.

| Hosted measure | Before | After |
| --- | ---: | ---: |
| Unique original PDFs by SHA-256 | 85 | 92 |
| Indexed development documents | 61 | 74 |
| Extracted pages with usable text | 3,160 | 3,331 |
| Stored chunks including held extractions | 4,533 | 5,150 |
| Searchable chunks | 2,463 | 2,824 |
| Confirmed Pinecone development vectors | 2,463 | 2,824 |
| Verified legal relationships | 62 | 67 |
| Reviewed published annex tariff-line excerpts | 23 | 32 |
| Stored documents held for review | 24 | 18 |
| Original candidates quarantined before storage | 51 | 51 |
| Private Storage bytes | 111,258,911 | 185,194,564 |
| December shared E5 tokens reported | 576,279 | 659,237 |

The bulk operator logs recorded 82,453 passage embedding tokens across 27 embedding calls. The shared December ledger, including research queries, reserved 659,359 tokens, leaving 340,641 under the existing one-million-token cap. The corpus reached 74 indexed documents against the 100–200 target. Remaining growth depends on admissible signed originals and reliable table associations.

## Stored holds and discovery quarantine

Of the 24 stored holds, 15 had OCR or incomplete extraction warnings, 10 lacked machine-readable promulgation evidence, three had unreliable tables, one had conflicting gazette metadata, and one had conflicting signing dates. Warnings overlap. The coffee originals also had stale active registry labels that conflicted with the later signed repeal. Draft and original-identity rejections remained in the pre-storage set.

- Recovered Permendag 8/2025, 22/2022, 30/2022, 38/2022, 109/2018 and 80/2019 from their stored originals. Scoped annex evidence to nine visually reviewed lines: five historical palm-oil lines and two coffee lines from each of the two historical coffee instruments. Kept the remaining image-only or uncertain tables out of search.
- Stored and indexed Permendag 22/2023, 23/2023, 6/2026, 19/2021, 32/2022, 63/2020 and 24/2018. This includes signed bodies of the base export-policy and prohibition instruments, three origin procedures, and the repeal of the coffee restrictions. The 33.17 MB Permendag 23/2023 PDF passed after raising the existing CLI file limit to 50 MB for that document. Its scanned annex starts on PDF p. 47 and remains withheld.
- Reviewed 37 old metadata rejects and 14 PDF identity rejects. No original quarantine entry was reinstated. The palm export regulation Permendag 16/2026 still has a draft-labelled attachment in each registry checked. Registry metadata reports Gazette 348 and 1 June 2026 but cannot validate that PDF. The older Permendag 26/2024 and 2/2025 approvals remain held given the newer repeal metadata and unresolved current applicability. [Ditjen PP attachment](https://peraturan.go.id/files/permendag-no-16-tahun-2026.pdf), [BPK attachment](https://peraturan.bpk.go.id/Download/415338/permendag-no-16-tahun-2026.pdf), [BPK status](https://peraturan.bpk.go.id/Details/351555/permendag-no-16-tahun-2026).
- The exact Ditjen PP routes for Permendag 30/2026 and 31/2026 returned rejected redirects. Kemendag's record for 30/2026 lacks checked promulgation particulars. The third export-policy amendment, Permendag 9/2025, is also a draft in the Ditjen PP attachment. Permendag 6/2026 establishes replacement of the prohibition annex as from 1 April 2026, while the rotated forestry tables are excluded pending row review. [Permendag 30/2026 issuer record](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-30-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-22-tahun-2023-tentang-barang-yang-dilarang-untuk-diekspor), [Permendag 31/2026 issuer record](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-31-tahun-2026-tentang-perubahan-keenam-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor), [Permendag 6/2026 PDF](https://peraturan.go.id/files/Peraturan+Menteri+Perdagangan+6+Tahun+2026.pdf#page=3).
- Permendag 35/2025 is the priority source for the reference-price methodology and brand-list workflow. The earlier Ditjen PP run failed PDF identity validation. The alternate BPK PDF was inaccessible during review, BPK's dates are inconsistent, and the issuer download returned an access rejection. The current shipment-specific price and brand decision still require independent signed evidence. [BPK record](https://peraturan.bpk.go.id/Details/332970/permendag-no-35-tahun-2025).
- The signed historical freight copies disagree with registry signing dates, including January versus June in Permendag 01/2014. Historical and out-of-scope material in the remaining holds includes older customs, tobacco, mining and import instruments. The current customs declaration procedure remains covered by PMK 155/PMK.04/2022.

## Coverage for the twelve products

**V** verified for the context stated, **P** partial, **H** historical evidence only, **M** missing, **C** unresolved source conflict. A missing cell establishes no exemption. The inspection column refers to product-specific inspection independent of the quarantine evidence. Every product has the general PEB baseline from [PMK 155/PMK.04/2022 PDF p. 11](https://peraturan.go.id/files/bn1115-2022.pdf#page=11). Current prohibition coverage is partial because the signed prohibition body is searchable, while current applicable schedules and national tariff-line associations are incomplete. Origin is partial in the corpus for all products. The proof procedures are indexed and the Australia PSRs below were checked with official sources outside the corpus.

| HS 2022 | Product | PEB | Permit | Duty | Restriction | Prohibition | Certification | Inspection | Quarantine | Origin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 090111 | Green coffee | V | H | M | H | P | P, ICO procedure | M | V, listed Arabica, Robusta and other lines | P |
| 180400 | Cocoa butter, fat and oil | V | M | M | M | P | M | M | V, 1804.00.00 | P |
| 180500 | Unsweetened cocoa powder | V | M | M | M | P | M | M | V, 1805.00.00 | P |
| 151110 | Crude palm oil | V | C | V, 1511.10.00 brackets | C | P, 2022 line also verified | M | M | V, 1511.10.00 | P |
| 151190 | Other palm oil and fractions | V | C | V, listed lines with conditions | C | P, four 2022 lines also verified | M | M | M | P |
| 400122 | Technically specified natural rubber | V | V, SIR producer registration | M | V, for SIR | P | V, SNI 1903:2017 for SIR | M | M | P |
| 401110 | Passenger-car tyres | V | M | M | M | P | Export obligation M. Domestic SNI scope V | M | M | P |
| 610910 | Knitted cotton T-shirts and vests | V | M | M | M | P | M | M | M | P |
| 620342 | Woven men's and boys' cotton trousers | V | M | M | M | P | M | M | M | P |
| 640399 | Leather-upper footwear | V | M | M | M | P | M | M | M | P |
| 640411 | Textile-upper sports footwear | V | M | M | M | P | M | M | M | P |
| 940360 | Other wooden furniture | V | M | M | P, forestry documentation for listed lines | P | V, reviewed V-Legal lines | M | V, 9403.60.90 only | P |

Green coffee's ETK evidence is historical. Permendag 109/2018 and 80/2019 used BTKI 2017 tariff lines and were both repealed from 15 November 2021 by Permendag 19/2021. Permendag 23/2023 subsequently repealed that general policy from 19 July 2023. The separate ICO certificate procedure is searchable in Permendag 24/2018, while the assignment of its old ICO annex lines to current subdivisions needs version reconciliation. [Coffee repeal PDF p. 49](https://peraturan.go.id/files/bn298-2021.pdf#page=49), [General export repeal PDF p. 45](https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf#page=45), [ICO original PDF pp. 6 and 16](https://peraturan.go.id/files/bn157-2018.pdf#page=16).

The signed 2022 palm ban started 28 April and ended on 23 May. For its five reviewed lines, Pasal 6 allowed exports with a PEB registration number obtained by 27 April. The separate current duty brackets still use the unchanged PMK 68/2025 original and fingerprint. The branded `ex 1511.90.36` duty row still requires net packaging weight at most 25 kg, the applicable reference price and brand evidence. [2022 ban annex PDF p. 7](https://peraturan.go.id/files/bn457-2022.pdf#page=7), [Repeal PDF p. 16](https://peraturan.go.id/files/bn505-2022.pdf#page=16), [Duty annex C PDF pp. 9–10](https://peraturan.go.id/files/permenkeu-no-68+-tahun-2025.pdf#page=9).

The confirmed quarantine excerpts are scope-limited. Cocoa butter and powder show KT-1, KT-2 or KT-4, green coffee rows show KT-1 or KT-2, and the furniture row covers only 9403.60.90. The passenger-tyre article addresses domestic marketing and leaves a separate export-specific standard unverified. [Quarantine annex](https://peraturan.go.id/files/perbarantin-no-5-tahun-2025.pdf#page=359), [Tyre scope PDF p. 6](https://peraturan.go.id/files/permenperin-no-9-tahun-2025.pdf#page=6).

## Preferential origin for Indonesia to Australia

IA-CEPA entered into force on 5 July 2020. Annex 4-C uses HS 2017. CC applies a change of chapter to non-originating materials and CTH applies a change of heading. QVC(40) is at least 40% qualifying value content under Article 4.5. Check shipment classification, the sourcing or production facts and the relevant origin provisions before claiming preference. [Entry into force](https://www.dfat.gov.au/trade/agreements/in-force/iacepa/indonesia-australia-comprehensive-economic-partnership-agreement), [Annex headnote and definitions](https://www.dfat.gov.au/trade/agreements/in-force/iacepa/iacepa-text/iacepa-annex-4-c-product-specific-rules-headnote).

| HS 2017 | Product-specific rule | Official annex |
| --- | --- | --- |
| 0901.11 | CC or QVC(40) | [p. 46](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=46) |
| 1804.00, 1805.00 | CTH or QVC(40) | [p. 63](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=63) |
| 1511.10, 1511.90 | CC or QVC(40) | [p. 57](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=57) |
| 4001.22 | CC | [p. 143](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=143) |
| 4011.10 | CTH or QVC(40) | [p. 145](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=145) |
| 6109.10 | CC or QVC(40) | [p. 250](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=250) |
| 6203.42 | CC or QVC(40), with cutting or knitting to shape and assembly in either or both parties | [p. 263](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=263) |
| 6403.99, 6404.11 | CTH or QVC(40) | [p. 291](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=291) |
| 9403.60 | CTH or QVC(40) | [p. 416](https://www.dfat.gov.au/sites/default/files/iacepa-product-specific-rules-of-origin-schedule.pdf#page=416) |

The official IA-CEPA schedule was confirmed outside the corpus. It is a separate treaty attachment without a stored approved source record in the existing pipeline. The IA-CEPA and ATIGA implementing bodies were indexed for their own proof procedures. ATIGA PSRs were not accepted from the scanned annex. The exact Ditjen PP routes for Permendag 56/2022 (RCEP) and 57/2022 (IK-CEPA) returned rejected redirects. [IA-CEPA Indonesian implementing regulation](https://peraturan.go.id/id/permendag-no-63-tahun-2020), [ATIGA Indonesian implementing regulation](https://peraturan.go.id/files/bn529-2022.pdf#page=6).

## Live verification

- The local guest session opened the existing research page in Chrome at a 390 px viewport. A product-specific Australia query used hybrid retrieval and returned insufficient evidence. HTTP requests naming Article 3 found Permendag 63/2020 PDF p. 6 for IA-CEPA and Permendag 32/2022 PDF p. 6 for ATIGA. The IA-CEPA official link returned HTTP 200. ATIGA returned source excerpts when Gemini timed out. The procedural excerpts identify certificates and declarations, with no cross-market origin claim.
- The successful general PEB prompt used hybrid retrieval and Gemini. The generated answer cited PMK 155/PMK.04/2022 Pasal 12 and named invoice, packing list and the transport document. Alternate wording returned insufficient evidence on the first browser run. The search check for the full PEB phrase also found the new Permendag 23/2023 body among its results.
- Historical coffee returned Permendag 80/2019 Annex I p. 9 and the exact 0901.11.10 line on 14 November 2021. The same evidence was absent on 15 November and the current query cited the current coffee quarantine scope. A separate historical Gemini request cited the signed repeal on p. 49 of Permendag 19/2021.
- The 1511.90.36 prohibition row appeared on 28 April and 22 May 2022 and was absent on 27 April and 23 May. The historical answer exposed the cited row and PEB exception. The PMK 38/2024 CPO bracket appeared on 21 October 2025, and the PMK 68/2025 replacement appeared on 22 October. Current CPO permit lookup returned general customs evidence and flagged missing product-specific evidence.
- The first 21-case battery hit the configured per-minute guest limit after ten HTTP 200 responses. All eleven passed HTTP on paced retry. Cocoa butter, cocoa powder, rubber, tyres and wooden furniture returned the expected scoped evidence. The tyre citation retained its domestic scope. The Australia and Malaysia product-specific origin questions and the leather-footwear permit question returned general or insufficient evidence. Across the 21 successful search checks, the eight date-specific checks used keyword retrieval and the other thirteen used hybrid retrieval.
