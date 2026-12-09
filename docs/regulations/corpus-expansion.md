# Development regulatory corpus expansion

See [Task 13.1 targeted recovery](targeted-corpus-recovery.md) for the later hosted results.

This run used the existing Ditjen PP development adapter, private regulatory Storage, extraction worker, and Pinecone Starter development namespace. Source and document checks retained their existing behavior. Ditjen PP requests used the repository's declared crawler identity, one download at a time, a delay of at least 2.2 seconds, and bounded retries. The audit retained the raw registry observations and SHA-256 of the original bytes. The development operator used the monthly passage embedding ledger and an absolute ceiling of 1,000,000 tokens including existing usage.

## Hosted results on 7 December 2026

| Metric | Before | After |
| --- | ---: | ---: |
| Unique private originals by SHA-256 | 33 | 85 |
| Indexed development documents | 30 | 61 |
| Extracted pages with a usable text layer | 1,254 | 3,160 |
| Stored chunks, including held extractions | 2,394 | 4,533 |
| Searchable published chunks | 1,398 | 2,463 |
| Physical Pinecone development vectors | 1,398 | 2,463 |
| Verified registry relationship records | 5 | 62 |
| Reviewed tariff-line annex excerpts | 5 | 23 |
| Stored documents awaiting extraction review | 3 | 24 |
| Private Storage bytes | 42,908,198 | 111,258,911 |
| Provider-reported passage embedding tokens for the month | 306,459 | 576,279 |
| Production publications and vectors | 0 | 0 |

The 26 crawl batches made 654 requests. Fifty-one distinct registry candidates remain quarantined before storage. All 31 newly validated and eligible documents advanced to the development index, and none remained in the extraction queue. The 18 new tariff-line excerpts represent 14 source table rows. The passenger-tyre scope excerpt comes from an article. Passage embedding consumed 269,820 provider-reported tokens, independently of the guest research quotas used for live checks.

The corpus reached 61 indexed documents against the 100–200 target. The final discovery checkpoint retained one historical palm permit item after a source timeout. Additional current coverage depends on signed official copies and verified annex rows.

## Reviewed annexes and legal status

| Official instrument | Verified development evidence | Remaining evidence |
| --- | --- | --- |
| [PMK 68/2025, Annex C PDF pp. 9–10](https://peraturan.go.id/files/permenkeu-no-68+-tahun-2025.pdf#page=9) | Seven source rows, eleven tariff-line excerpts. Includes all seventeen price brackets, units in US$/MT, and the separate branded RBD palm olein row for net weight of 25 kg or less. Pasal I and II establish the replacement of PMK 38/2024 Annexes B and C and the effective date of 22 October 2025. | A payable amount still depends on the shipment date, applicable reference price, exact line, and any applicable brand listing. [Finance Ministry publication record](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025) |
| [Perbarantin 5/2025, Plant Quarantine Annex III.B](https://peraturan.go.id/files/perbarantin-no-5-tahun-2025.pdf#page=303) | Seven verified export rows on PDF pp. 331, 358, 359, and 397. Each excerpt carries the national tariff line, row number, description and available document codes. The annex applies from 28 February 2025. | The exact document to obtain depends on the shipment. The [customs implementation decision](https://jdih.karantinaindonesia.go.id/document/6e3564de-71b9-4650-9e60-2b30fd7aed7a/detail) and the [enforcement postponement listing](https://jdih.karantinaindonesia.go.id/document/peraturan?bentuk_peraturan=KEPMEN) require separate review before asserting customs enforcement dates. |
| [Permendag 12/2026, PDF pp. 3–7](https://peraturan.go.id/files/permendag-no-12-tahun-2026.pdf#page=3) | Signed body recovered. Pasal I inserts 51B and 51C and records replacements of Annexes I, IV and V effective 29 April 2026. | Excluded pp. 8–500 from search as unreconciled tables. Kemendag lists [Permendag 31/2026](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-31-tahun-2026-tentang-perubahan-keenam-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) as a sixth amendment and lists Permendag 30/2026 as a fifth amendment to the prohibited-export schedule. The bounded Ditjen PP searches yielded zero candidates for both. [Kemendag amendment index](https://jdih.kemendag.go.id/simplifikasi/detail/2026/mengubah) |
| [Permendag 109/2018, PDF pp. 11–12](https://peraturan.go.id/files/bn1647-2018.pdf#page=11) | Signed text records repeal of the 2009 coffee rule and its 2011 amendment from 12 January 2019. The resolver excludes the stored 2011 amendment from current responses even though the registry still reports it active. | The 2018 and 2019 originals remain held due to incomplete OCR and conflicting registry status. The later signed repeal identifies both in [Permendag 19/2021, PDF p. 48](https://jdih.kemendag.go.id/peraturan/download/2166/2#page=48). Use the new quarantine annex for the covered green coffee lines. |
| [Permendag 26/2024 and amendment](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-26-tahun-2024-tentang-ketentuan-ekspor-produk-turunan-kelapa-sawit-1) | Both originals were stored. The earlier annex identifies CPO and RBD palm oil or olein approvals by tariff line and program, including the 25 kg net-weight condition for the relevant olein line. | Withheld the old permit rows from current search. The newer [Permendag 16/2026 registry attachment](https://peraturan.go.id/files/permendag-no-16-tahun-2026.pdf) is marked `RANCANGAN` in the PDF itself. The signed permit rules and operative annex for the latest regime still require an admissible original. |
| [Permenperin 9/2025, Pasal 2, PDF pp. 5–6](https://peraturan.go.id/files/permenperin-no-9-tahun-2025.pdf#page=6) | The two listed provisions identify the passenger-car tyre line `ex 4011.10.00`, SNI 98:2019 and the domestic marketing scope. Permenperin 24/2026 updated the certification scheme and other provisions while leaving Pasal 2 intact. [Signed amendment](https://peraturan.go.id/files/permenperin-no-24-tahun-2026.pdf) | A separate export certificate or destination standard still needs a source that applies to exports. |

The old Finance Ministry duty annex and the new duty rows are subject to the same date and applicability checks. A browser review and the two historical HTTP controls verified that HS 1511.10.00 returned PMK 38/2024 on 21 October 2025 and PMK 68/2025 on 22 October 2025.

## Product coverage

The general baseline is the [PEB procedure in PMK 155/PMK.04/2022](https://peraturan.go.id/files/bn1115-2022.pdf). A product can have scoped evidence for one requirement and only general guidance for another. Absence of an indexed row establishes no exemption.

| HS 2022 | Product | Verified scope | Outstanding evidence |
| --- | --- | --- | --- |
| 090111 | Green coffee | Quarantine rows 255–257 for unroasted, non-decaffeinated Arabica, Robusta and other listed lines. KT-1 or KT-2. The old licence amendment is excluded from current law. | Current shipment-specific certificate and any destination-specific origin or permit rules. |
| 180400 | Cocoa butter, fat and oil | Quarantine row 504 for 1804.00.00. KT-1, KT-2 or KT-4. | Verified duties and permits for cocoa butter itself. Cocoa-bean duty rules cover another heading. |
| 180500 | Unsweetened cocoa powder | Quarantine row 505 for 1805.00.00. KT-1, KT-2 or KT-4. | Verified duties and permits for cocoa powder itself, plus any destination-specific requirements. |
| 151110 | Crude palm oil | Amended duty row 6 and quarantine row 492 for 1511.10.00. | Shipment-specific reference price, fee distinction and the signed current trade-permit annex. |
| 151190 | Other palm oil and fractions | Amended duty rows 10, 11, 19, 20, 21 and 25 for the listed national lines. | Applicable brand list, signed current permit annex, and exact quarantine scope for these fractions. |
| 400122 | Technically specified natural rubber | Previously verified SIR clauses for producer registration, SNI 1903:2017 and the PEB attachment. | Full certification annex, grade-specific exceptions and current rules for the particular shipment. |
| 401110 | Passenger-car tyres | General PEB and the product-specific domestic marketing scope of Permenperin 9/2025 Pasal 2. | A distinct export certificate or permit for this HS line requires evidence that addresses exports. |
| 610910 | Knitted cotton T-shirts and vests | General PEB. | Current destination-specific origin rules and exact export annex rows. |
| 620342 | Woven men's and boys' cotton trousers | General PEB. | Current destination-specific origin rules and exact export annex rows. |
| 640399 | Leather-upper footwear | General PEB. | Verified origin criteria or product-specific export conditions for the precise national line. |
| 640411 | Textile-upper sports footwear | General PEB. | Verified origin criteria or product-specific export conditions for the precise national line. |
| 940360 | Other wooden furniture | Previously reviewed V-Legal rows plus quarantine row 784 for 9403.60.90. | Current consolidated timber annex and scope for other furniture subdivisions or destination conditions. |

The sampled origin annexes for D-8, Indonesia–Japan and Indonesia–Mozambique were rendered to check the scope of the withheld pages. They contain agreement-specific definitions or certificate procedures. The Indonesia–Japan annex refers to a separate Annex 2 for the classification-specific rules. The sampled pages do not establish an origin threshold for any of the four textile and footwear tariff lines. [D-8 PDF p. 9](https://peraturan.go.id/files/bn436-2022.pdf#page=9) · [Indonesia–Japan PDF p. 20](https://peraturan.go.id/files/permendag-no-20-tahun-2023.pdf#page=20) · [Indonesia–Mozambique PDF p. 9](https://peraturan.go.id/files/bn544-2022.pdf#page=9)

## Live research checks

- Chrome submitted the CPO tariff question with a keyless guest session. HTTP 200 returned hybrid retrieval, Gemini and the PMK 68/2025 p. 9 citation. The official registry link returned HTTP 200.
- The RBD palm olein answer returned the amended PDF p. 10, including the exact `ex 1511.90.36` packaging case in the evidence. The cocoa butter answer returned the plant quarantine row on p. 359 and general PEB procedure. Both used hybrid retrieval and Gemini.
- The passenger tyre answer returned the domestic marketing clause with the general PEB provision. The Permendag 12/2026 question surfaced the signed amendment. Both returned HTTP 200 and used the evidence-only response after Gemini was unavailable.
- The 12-product HTTP search matrix initially hit three timeouts and one keyword fallback. All three timed-out products succeeded on bounded follow-up checks. The later HTTP checks found the correct plant-quarantine rows for coffee, cocoa butter, cocoa powder, CPO and wooden furniture.
- Early vector readback failures recovered through smaller, cache-backed batches and a final retry of the tyre amendment. One failed extraction and one stalled extraction completed on retry and remained held for OCR review. The final Pinecone count matched the published development chunk count.
- The local production build returned HTTP 200 for browsing and HTTP 503 for search and answers with public AI disabled. Supabase RLS remained enabled on the corpus tables, anonymous SELECT remained denied and the original-file bucket remained private.
- Lint, typecheck, all 149 tests and the production build passed.
