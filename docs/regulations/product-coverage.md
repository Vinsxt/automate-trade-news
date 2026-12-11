# Product-specific regulatory coverage

Development verification on 4 December 2026 covered the 12 HS 2022 products in the trade catalog. Four products have verified evidence for at least one Indonesian national tariff line. The other eight returned general customs procedures only. The line matches still require legal-validity review before they can support a statement of current law. [Bea Cukai BTKI 2022](https://www.beacukai.go.id/btki-dan-tarif)

## Discovery and ingestion

The Ditjen PP dry run read 48 listing/search pages and reached its cap of 75 requests with 18 regulation records, 9 related pages and 5 pending links. The listing requests included the exact and dotted spelling of every catalog HS code, Indonesian aliases and export terms. The first pass queued too many terms to reach detail pages. Capping the initial query batch allowed detail and related links to be visited. Results were concentrated in palm oil, rubber and coffee. The search results are leads, including older records and instruments whose titles mention a sector even where their operative text does not cover the product.

`--product-hs=all` is a dry run. Use `--product-hs=<catalog code>` for focused discovery with supported Indonesian and English aliases, abbreviations, broader categories and terms for permits, duties, restrictions, origin, quarantine and certification. Live writes for this task used three bounded development runs with narrower, reviewed search topics. The targeted rubber run rechecked the existing amendment and stored its base law. The two coffee PDFs were stored and extracted for review. The palm run quarantined the Permendag 16/2026 download because it could not confirm the PDF identity.

```sh
npm run ingest:regulations -- --source=ditjen_pp --product-hs=all --dry-run --limit=30 --requests=75 --retries=0 --delay-ms=2200
```

| Verified original | Development result | SHA-256 |
| --- | --- | --- |
| [Permendag 1/2026](https://peraturan.go.id/files/permendag-no-1-tahun-2026.pdf) | New private object, 65 indexed chunks including 18 reviewed product excerpts | `b292a552838705c8cac0d37f76f6bc706e5c13ed0e11d13da2b72ebaa3c81f7a` |
| [Permendag 80/2019](https://peraturan.go.id/files/BN+1291-2019.pdf) | New private object, 10 extracted chunks held for review, scanned annex on pages 9–12 | `93c23f10aa3f1d96de4c4372448ab25be5efa9f86063d29dc82d5f10fccae61e` |
| [Permendag 109/2018](https://peraturan.go.id/files/bn1647-2018.pdf) | New private object, 34 extracted chunks held for review, scanned pages 13, 14 and 17 in annexes | `34fae785311379b1f4b526080fb6269f90f37cd487a32b5dfc68882d21b05eca` |
| [PMK 38/2024](https://jdih.kemenkeu.go.id/dok/pmk-38-tahun-2024/files) | Reused original, three reviewed palm duty entries appended to indexed body | `1aae39738025e45c5a2020417f54e36eff0b936b4d1ef92f18aefa42a23479aa` |
| [Permendag 5/2026](https://peraturan.go.id/files/permendag-no-5-tahun-2026.pdf) | Reused original, two reviewed V-Legal entries appended to indexed body | `de630d8b40fd4316f72f5e2bf5d3813ffac3ca81114408e8b914d3d53981d1f1` |

Live verification found 33 stored document versions, 30 indexed documents and 23 reviewed product excerpts. The scoped indexing run wrote 70 new vectors in two embedding batches with a configured maximum batch size of 64. Pinecone billed 13,043 passage tokens. The unchanged replay used zero tokens and wrote zero vectors. All 1,398 published vector IDs matched Pinecone’s 1,024-dimensional development namespace and Supabase’s publication records. The existing Storage bucket remained private. The public research role could read zero Ditjen PP product excerpts.

## Coverage matrix

The **General PEB** column refers to [PMK 155/PMK.04/2022 Pasal 2–5](https://peraturan.go.id/files/bn1115-2022.pdf). “Gap” means no verified product-specific provision for that question. “Partial” records a verified row or clause with unresolved coverage, scope or currency.

| HS 2022 | Trade product | Discovered leads and verified indexed sources | General PEB | Licensing | Duty | Restrictions | Certification | Withheld evidence, relationships and gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 090111 | Green coffee | Permendag 109/2018 and 80/2019 stored and held; 41/2009 and 10/2011 leads | Yes | Gap | Gap | Gap | Gap | Current product evidence unavailable. Registry labels the 2018/2019 rules active while the [Kemendag catalog](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-80-tahun-2019-tentang-perubahan-atas-peraturan-menteri-perdagangan-nomor-109-tahun-2018-tentang-ketentuan-ekspor-kopi) records revocation. The [repealing text, PDF p. 48](https://jdih.kemendag.go.id/peraturan/download/2166/2#page=48) names both instruments. Scanned forms and current origin/inspection rules need verification. |
| 180400 | Cocoa butter, fat and oil | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Cocoa-bean duty provisions use a different HS heading. Product-specific origin, inspection and other annex evidence remain unverified. |
| 180500 | Unsweetened cocoa powder | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Cocoa-bean duty provisions do not establish requirements for powder. Product-specific origin, inspection and other annex evidence remain unverified. |
| 151110 | Crude palm oil | PMK 38/2024 indexed; Permendag 22/2022 and 16/2026 leads; older programs reviewed as leads | Yes | Gap | Partial | Gap | Gap | PMK 38 Annex C p. 15, row 6, `1511.10.00`. [PMK 68/2025](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025/summary) changed Annex C. Current rate, reference price, export approvals and restrictions remain unverified. |
| 151190 | Other palm oil and fractions | PMK 38/2024 indexed; [Permendag 26/2024](https://peraturan.go.id/id/permendag-no-26-tahun-2024) and its reported amendment Permendag 2/2025 are leads | Yes | Gap | Partial | Gap | Gap | PMK 38 Annex C p. 16, rows 18 and 23. The `ex 1511.90.36` proof is restricted to branded packaging of net weight ≤25 kg. Other subdivisions, current rates and the effect of the trade amendment remain unverified. |
| 400122 | Technically specified natural rubber | [Permendag 1/2026](https://peraturan.go.id/files/permendag-no-1-tahun-2026.pdf) and [Permendag 26/2026](https://peraturan.go.id/files/permendag-no-26-tahun-2026.pdf) indexed | Yes | Partial | Gap | Gap | Partial | Pasal 2, 4 and 7 map six tariff lines to producer registration, SNI 1903:2017, registration documents and the PEB attachment. The `ex 4001.22.90` proof applies to SIR LoV. The amendment changes Pasal 13 exceptions and adds Pasal 35A. The full certification annex, dates/transitions and case-specific restrictions still require verification. |
| 401110 | Passenger car tyres | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Rules for natural rubber do not establish requirements for finished tyres. Product-specific permits, inspections and annex rows remain unverified. |
| 610910 | Knitted cotton T-shirts and vests | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | General textile and origin instruments are insufficient to establish exact tariff-line requirements. |
| 620342 | Woven cotton trousers for men and boys | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Woven apparel tariff rows, permit and origin schedules require independent verification. |
| 640399 | Leather-upper footwear | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Industry-wide search results do not establish product-specific export or origin requirements. |
| 640411 | Textile-upper sports footwear | No verified product-specific lead or indexed proof | Yes | Gap | Gap | Gap | Gap | Textile-upper sports footwear needs its own tariff-line evidence. The exact subdivision and schedules are unverified. |
| 940360 | Other wooden furniture | Permendag 5/2026 indexed | Yes | Gap | Gap | Gap | Partial | Annex III PDF p. 510, rows 383–384, `9403.60.10` and `9403.60.90`, links the listed national lines to V-Legal. Other timber annex requirements and the consolidated effect of amendments need review. |

## Annex review

| Previously excluded annex | Review outcome |
| --- | --- |
| PMK 38/2024, pp. 11–20 | Recovered three rows from Annex C with the table heading and the qualifying packaging condition. Rate columns stay withheld because PMK 68/2025 changed the schedule. |
| Permendag 5/2026, pp. 22–562 | Recovered two rows with the Annex III heading and the V-Legal requirement. Remaining tables and scanned pages stay withheld. |
| PMK 71/2023, pp. 5–14 | Older duty schedule. Withheld scanned rows and did not use this predecessor as a current duty source. |
| Permendag 19/2022, pp. 9–31 | Origin annex. No verified product row recovered. |
| Permendag 20/2023, pp. 7–46 | Origin annex. No verified product row recovered. |
| Permendag 37/2022, pp. 9–32 | Origin annex. No verified product row recovered. |
| PMK 155/PMK.04/2022, pp. 28–30 | Customs consolidation form withheld. The body still covers general PEB procedures. |
| PMK 96/2023, pp. 54–128 | Parcel forms withheld. No verified priority-product tariff row. |
| PMK 4/2025, pp. 22–23 | Form withheld. No verified priority-product tariff row. |
| PMK 125/PMK.02/2021, pp. 7–8 | Fee annex withheld. No verified priority-product tariff row. |
| PMK 179/PMK.04/2019, pp. 20–21 | Patrol vessel specifications. No priority-product scope. |
| PMK 237/PMK.010/2020, pp. 126–149 | Economic-zone annex. No verified priority-product tariff row. |
| Permendag 10/M-DAG/PER/2/2016, p. 8 | Mining-price table. No priority-product scope. |

These excerpts preserve the tariff code as printed, normalized code and classification edition, document and version, page, article or annex, row, description and conditions. The verified rows are pinned to the SHA-256 of the downloaded original. Permendag 1/2026’s technical annex on pp. 20–39 is also withheld. Indexing used the signed body and reviewed provisions from that original.

## Retrieval and evaluation

The existing search accepts `productHs`, `product`, `hsCode`, `productCategory`, `jurisdiction: "ID"` and `asOf`. The trade product page carries its known HS directly into research. Exact tariff codes and reviewed parent mappings constrain product results after validity checks. Broader terms and category names are useful for discovery. Industry references and isolated product mentions supply no verified scope. Special cases such as `ex` lines retain their written conditions. Incomplete codes such as `0901.11.xx` trigger a coverage warning. For known products, general PEB evidence remains available alongside reviewed national-line excerpts. Product research currently renders cited extracts through the evidence-only path.

For each of the 12 products, the live matrix ran seven contextual questions and three searches without a preselected product. The commodity aliases and English product names were taken from the application. The question templates were:

1. Dokumen apa yang diperlukan untuk ekspor {Indonesian alias}?
2. Does Indonesia require a special export permit for {English product}?
3. Apakah ada pembatasan ekspor {Indonesian alias}?
4. Do Indonesian export duties apply to {English product}?
5. Peraturan Indonesia apa yang mengatur ekspor {Indonesian alias}?
6. Peraturan apa yang mengubah ketentuan ekspor {Indonesian alias}?
7. What evidence is missing for exporting {English product}?
8. HS {dotted HS6}
9. Apa syarat ekspor {Indonesian alias}?
10. What are the requirements to export {English product}?

All 120 product queries and six controls reached live Pinecone hybrid retrieval with no unrelated specialized excerpt marked applicable. All 12 exact-code searches and all 24 natural-language searches resolved to the intended products. The general procedure source appeared for all 12 exact HS codes. Specific duty queries matched the two palm groups. The rubber permit and document queries returned the reviewed SIR requirements. Its amendment query identified Permendag 26/2026 by name and linked to its signed evidence. The furniture documents query matched V-Legal. No product-specific restrictions were verified in this matrix. The product evidence should be read with its status and conditions, and the matrix establishes neither a current payable duty nor a complete set of legal requirements.

Two additional PostgreSQL historical searches for rubber and furniture on 1 December 2024 returned general procedures only. The initial historical check surfaced a later regulation with no resolved effective date. The resolver now uses known promulgation or enactment dates to rule out a future instrument when its effective date is unresolved. The live matrix used 2,183 billed query tokens per pass, with two passes including the amendment citation correction.

| Control | Live result |
| --- | --- |
| `HS 1511.90.36` | Only the reviewed `ex` palm row and general procedures |
| `HS 4001.22.90` | Reviewed SIR LoV provisions and general procedures |
| `HS 1511.90.99` | General procedures with product coverage limitation |
| `HS 0901.11.xx` | Insufficient evidence and incomplete-code warning |
| `HS 854231` | Insufficient evidence |
| `Berapa luas permukaan planet Mars?` | Insufficient evidence |
