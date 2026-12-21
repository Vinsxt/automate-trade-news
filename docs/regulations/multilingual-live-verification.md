# Multilingual regulatory research verification

Task 14.4B was evaluated on the hosted development corpus through localhost Chrome and the normal HTTP research endpoint on 13 December 2026 (Jakarta). The baseline was Task 14.4A commit `6126701`. All live cases used the existing admission, metering and evidence selection paths.

## Query processing

The existing pipeline already normalized queries, mapped common English terms, recognized identifiers and some export intents, and fused Supabase and Pinecone results. Before this change, each ask request was independent. The browser retained the latest answer for display and sent no prior subject to the server.

The browser now carries one bounded previous research question in memory. The server resolves known references before hybrid search, keeps the current question in the answer, and applies explicit language, date, product and destination changes. When the product form materially affects the answer, the server asks the user to identify it. The prior question is untrusted text and never supplies authorization or evidence.

For complex or contextual questions, one metered Gemini request can suggest an Indonesian semantic query and two keyword phrases. Structured output is validated locally. The server retains control of product, HS, date, jurisdiction, publication, quarantine and citation checks. There is one semantic lookup per current question and at most two additional keyword lookups. Straightforward questions and exact lookups use deterministic preparation. A compound answer gives separate cited coverage and identifies missing requirements. The answer cache still revalidates evidence and includes relevant query context. [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output?lang=node).

## Live comparison

Elapsed times are in seconds and include the API response. All successful rows used live hosted Supabase. “Hybrid” means the semantic query completed. The cached English answer came from Task 14.4A’s live Gemini run, and the new evidence-only answers were assembled from the official excerpts.

| Question | Task 14.4A baseline | Task 14.4B result |
| --- | --- | --- |
| Gimana sih cara mulai export? | Hybrid abstention, 9.60 | Chrome hybrid, 6.60. Indonesian PEB and supporting documents. [PMK 155/2022 Art. 2, p. 4][peb] and [Art. 12, p. 11][docs]. |
| Is that mandatory? | Standalone hybrid abstention, 7.43 | Chrome follow-up, hybrid, 10.04. The previous starter question carried forward. The answer gives the declaration and supporting documents with applicability caveats. [Art. 2][peb] and [Art. 12][docs]. |
| What documents, permits and taxes do I need to export coffee to Australia? | Hybrid abstention, 8.17 | Hybrid partial, 10.28. Indonesian export evidence supports the paperwork and the conditional licensing rule. A specific permit, duty and Australian import requirements remain unverified. [Art. 12][docs] and [Permendag 23/2023 Art. 2, p. 4][permits]. |
| Where can I get those documents? | Standalone hybrid abstention, 8.42 | Contextual hybrid partial, 9.18. The customs rule gives the PEB filing location. The cited evidence does not identify issuers for every supporting document. [Art. 2][peb] and [Art. 12][docs]. |
| How much does it cost? | Independent questions only | Contextual hybrid abstention, 8.66. The applicable paperwork was identified, but there was no verified fee in the selected evidence. |
| Does that apply to Australia too? | Independent questions only | Hybrid, 10.46. Preserved green coffee and changed the destination from Japan to Australia. Cited Indonesian customs and quarantine rules with a destination-scope caveat. [Art. 12][docs] and [Perbarantin 5/2025, annex p. 331][coffee]. |
| What if I export cocoa instead? | Hybrid abstention, 7.34 | With coffee as the prior product, asked which cocoa form in 0.44 s. “Cocoa powder instead” then switched to HS 180500 and returned the cited annex and paperwork in 9.75 s. [Perbarantin 5/2025, annex p. 359][cocoa] and [Art. 12][docs]. |
| Apakah dokumen itu masih berlaku? | Independent questions only | Contextual hybrid, 10.58. Identified the cited paperwork and kept the legal-status warning. The answer did not establish validity of a specific document. [Art. 2][peb] and [Art. 12][docs]. |
| Terus langkah selanjutnya apa? | Independent questions only | Contextual hybrid, 9.87. Gives the PEB step and supporting documents in Indonesian. [Art. 2][peb] and [Art. 12][docs]. |
| PMK 155/PMK.04/2022 Pasal 12 per tanggal 2023-10-17 | Existing exact lookup | Historical keyword, 3.10. Matched the exact Article 12 under the selected date and used no Pinecone query. [Art. 12][docs]. |
| HS 0901.11 | Existing exact lookup | Deterministic hybrid, 8.07. Retrieved the verified coffee tariff-line evidence and customs declaration. [Perbarantin 5/2025, annex p. 331][coffee] and [Art. 2][peb]. |
| What documents do I need to export moon rocks to Mars? | Correct hybrid abstention, 8.37 | Correct hybrid abstention, 7.99. No exhibits or assertions returned. |
| What are the import rules in Japan for green coffee? | Correctly scoped out in 14.4A | Correctly scoped out, 0.39. Retrieval skipped and no evidence cited. |
| What basic documents do I need to start exporting? | Live Gemini and hybrid, 14.37 | Hybrid with revalidated Gemini cache, 8.96. Retained the PEB and paperwork. [Art. 2][peb] and [Art. 12][docs]. |
| Dokumen apa saja yang diperlukan untuk ekspor? | Live Gemini and hybrid, 15.28 | Deterministic hybrid, 9.29. Indonesian evidence-only answer covers the declaration and supporting documents. [Art. 2][peb] and [Art. 12][docs]. |

A first compound retry received HTTP 503 at the metering boundary and a first issuer retry used keyword fallback. Both subsequently returned HTTP 200 through hybrid retrieval. The initial Chrome follow-up asked for clarification after the general procedure result. After linking the prior general procedure to the cited paperwork, the same browser flow returned evidence.

The four 14.4A carryover questions were retested through live hybrid. Green coffee (8.84 s) returned the reviewed Arabica quarantine row and customs paperwork. The English starter question (8.86 s) returned the declaration and documents. The universal-permit question (8.74 s) and the product-dependency question (9.25 s) returned the conditional licensing rule. All four used the evidence fallback. [Coffee annex, p. 331][coffee], [PMK 155/2022][docs] and [Permendag 23/2023][permits].

## Resource use and remaining verification

The 6 baseline requests each made one observed Pinecone query. The first 20-request 14.4B matrix included 16 Pinecone attempts, one per current in-scope search. Historical and skipped cases made none. The metering path recorded ten of ten shared Gemini calls already used for the UTC day. The new evaluation generated zero fresh Gemini calls or tokens. Interpretation attempts measured the reservation and fallback time, not Gemini generation latency. The existing cached Gemini answer remained available and was revalidated through hybrid search.

After the next quota window opens, rerun the compound question and a contextual Chrome follow-up with fresh Gemini, plus the four carryover questions. Compare source relevance with the recorded deterministic results and measure interpretation tokens and latency. The contribution of Gemini-generated retrieval hints remains unmeasured in the hosted environment. Issuance details, exact fees, and destination import rules still require applicable official evidence.

[peb]: https://peraturan.go.id/files/bn1115-2022.pdf#page=4
[docs]: https://peraturan.go.id/files/bn1115-2022.pdf#page=11
[permits]: https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf#page=4
[coffee]: https://peraturan.go.id/files/perbarantin-no-5-tahun-2025.pdf#page=331
[cocoa]: https://peraturan.go.id/files/perbarantin-no-5-tahun-2025.pdf#page=359
