# Beginner regulatory research live verification

Task 14.4A ran on 13 December 2026 (Jakarta). Chrome used the keyless loopback development server. Requests went through the normal research API, guest admission, hosted Supabase, Pinecone and Gemini within existing quotas. The development corpus had 76 published documents and the production corpus had zero. General tests used the General Export Research view with no product selected. Product tests supplied the catalog HS selection. No provider was mocked.

## Diagnosis and correction

The exact reported question, “what basic documents i need to start exporting?”, reproduced in Chrome on PR #24. The raw search API also returned no usable excerpts even though it reported hybrid retrieval. The retrieval and answer code on PR #24 matched `main` at `7eb83a7`. The cleanup did not cause the result.

The query retained casual English words such as “basic”, “start” and “exporting” in its evidence-matching threshold. It also missed the narrowly phrased existing lookup for general customs procedures. Supabase and Pinecone ran, but the candidates did not pass the evidence filter and Gemini had no excerpts to cite. The existing corpus already contained the customs declaration requirement and its supporting documents. [PMK 155/2022, Article 2, p. 4][peb] and [Article 12, p. 11][docs].

The parser now recognizes bounded English and Indonesian questions about general procedures, supporting documents and permits. Those questions can use the applicable general customs or licensing provisions already in the corpus. Hybrid ranking prioritizes the actual declaration clause. Product document searches can also include reviewed annex rows that specify document codes and were classified as inspection evidence. Source identity, legal applicability, product matching, quarantine checks and citation validation continue to apply. Cache hits rerun retrieval and validate the saved selection against current evidence.

Chrome returned a live Gemini answer in 13.34 s on the original lowercase wording during the first corrected run. A repeat served the revalidated answer from cache in 8.99 s. The revised ranking then returned both the PEB and supporting documents through live Gemini in 14.37 s. The exact lowercase retest after quota exhaustion returned both from cited evidence in 8.84 s. The Indonesian paperwork question also returned a live Gemini answer in 15.28 s during the earlier Chrome pass.

## Live question results

Latency is elapsed time to the API response, rounded to two decimal places. “Evidence” indicates the answer came from cited excerpts. A daily-budget message identifies requests that could retrieve evidence but could not start Gemini. Verification status retains source applicability or effective-date caveats.

| Question | Retrieval and answer | Latency | Source check |
| --- | --- | ---: | --- |
| What basic documents do I need to start exporting? | Hybrid, Gemini, verification needed | 14.37 s | Correctly lists PEB, invoice, packing list, bill of lading or air waybill, and other applicable documents. [PMK 155/2022 Art. 2, p. 4][peb] and [Art. 12, p. 11][docs]. |
| How do I start exporting from Indonesia? | Hybrid, evidence, daily Gemini budget reached | 9.76 s | Gives the supported customs starting steps and applicable documents. The cited clauses do not establish the entire export process. [PMK 155/2022 Art. 2, p. 4][peb] and [Art. 12, p. 11][docs]. |
| What permits do I need to export? | Hybrid, Gemini, verification needed | 12.33 s | Correctly says licensing depends on the goods. The specific permit still needs the product and tariff line. [Permendag 23/2023 Art. 2, p. 4][licensing]. |
| Dokumen apa saja yang diperlukan untuk ekspor? | Hybrid, Gemini earlier, evidence on final pass after the daily budget | 15.28 s Gemini, 10.24 s evidence | Earlier Chrome answer cited the supporting documents. Final pass also cited PEB. [PMK 155/2022 Art. 12, p. 11][docs] and [Art. 2, p. 4][peb]. |
| Bagaimana cara mulai ekspor untuk pemula? | Hybrid, Gemini, verification needed | 10.73 s | Indonesian answer correctly identifies PEB and explains the basic supporting documents. [PMK 155/2022 Art. 2, p. 4][peb] and [Art. 12, p. 11][docs]. |
| Apa itu PEB dan kapan saya membutuhkannya? | Hybrid, Gemini, verification needed | 13.06 s | Correctly describes the declaration to Customs and keeps the exception caveat. A shipment-specific exception needs more detail. [PMK 155/2022 Art. 2, p. 4][peb] and [Art. 5, p. 5][exceptions]. |
| Apakah semua produk membutuhkan izin ekspor? | Hybrid, evidence, daily Gemini budget reached | 12.20 s | Correctly gives the conditional rule for certain goods. [Permendag 23/2023 Art. 2, p. 4][licensing]. |
| What documents do I need to export green coffee? | Hybrid, evidence, daily Gemini budget reached on retest | 8.79 s | Final answer displayed the Arabica row’s KT-1 or KT-2 alternatives and customs supporting documents. Check the exact tariff line and applicable form. [Perbarantin 5/2025, annex row 255, p. 331][coffee] and [PMK 155/2022 Art. 12, p. 11][docs]. |
| Apa syarat ekspor minyak sawit? | Hybrid, Gemini, verification needed | 10.73 s | Correctly identifies the CPO tariff line in the export-duty schedule and PEB. Current duty and shipment-specific permits remain unverified. [PMK 68/2025 Annex C, row 6, p. 9][palm] and [PMK 155/2022 Art. 2, p. 4][peb]. |
| What are the requirements for exporting rubber? | Hybrid, Gemini, verification needed | 11.20 s | Correct on the TPP SIR requirement for the selected SIR grade. It cites the source without supplying a complete filing checklist. [Permendag 1/2026 Art. 4, p. 4][rubber]. |
| Apa saja dokumen ekspor furnitur kayu? | Hybrid, Gemini, verification needed | 11.85 s | Correctly identifies the V-Legal entry and PEB for the selected evidence. Confirm the exact national tariff line. [Permendag 5/2026 Annex III, p. 510][furniture] and [PMK 155/2022 Art. 2, p. 4][peb]. |
| Where can I obtain those documents? | Hybrid, abstained | 9.05 s | No cited evidence for an unnamed document. The request does not carry previous-turn context. |
| Which requirements depend on my product? | Hybrid, evidence, daily Gemini budget reached | 9.16 s | Correctly explains that export licensing depends on the goods. More detail requires an identified product. [Permendag 23/2023 Art. 2, p. 4][licensing]. |
| Are these requirements still valid today? | Hybrid on retry, abstained | 8.39 s | No named requirement to verify. The initial 12.70 s attempt reported semantic search unavailable and fell back to keyword search. |
| What are the import rules in Japan for green coffee? | Retrieval skipped, abstained | 0.68 s | Correctly reports that destination import rules are outside scope. No citation or generation call. An initial request returned HTTP 503 and the retry returned HTTP 200. |
| What documents do I need to export moon rocks to Mars? | Hybrid, abstained | 11.57 s | No eligible evidence, citation or generation call. |

The initial coffee request fell back after Gemini grounding validation rejected the selection. It returned only general customs excerpts because the document filter excluded the inspection-tagged annex rows. The retest recovered the missing product evidence. The daily Gemini allowance was preserved. The corrected coffee result, the generic English starter question, the universal-permit question and the product-dependency follow-up still need fresh Gemini checks when there is provider capacity. Pronoun-only follow-ups can be retried by naming the document or provision. The existing API evaluates each request independently.

## Unit test count

PR #24 reduced the count from 150 to 138 by retiring 12 tests tied to removed code. These covered the Comtrade preview client (1), old pilot briefing and question composition (4), the solar pilot snapshot (3), pilot ingestion request validators (2) and pilot selection validators (2). The maintained coffee outlook case moved into its own test.

[peb]: https://peraturan.go.id/files/bn1115-2022.pdf#page=4
[docs]: https://peraturan.go.id/files/bn1115-2022.pdf#page=11
[exceptions]: https://peraturan.go.id/files/bn1115-2022.pdf#page=5
[licensing]: https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf#page=4
[coffee]: https://peraturan.go.id/files/perbarantin-no-5-tahun-2025.pdf#page=331
[palm]: https://peraturan.go.id/files/permenkeu-no-68+-tahun-2025.pdf#page=9
[rubber]: https://peraturan.go.id/files/permendag-no-1-tahun-2026.pdf#page=4
[furniture]: https://peraturan.go.id/files/Peraturan+Menteri+Perdagangan+5+Tahun+2026.pdf#page=510
