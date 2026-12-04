# Task 09.5 document recovery and retrieval quality

We examined all 18 held versions using their hash-verified Supabase
originals. No government pages or PDFs were fetched again. We rendered
problem pages locally and used Apple Vision with Indonesian and English
recognition. We checked uncertain outputs against the visible pages and
the registry metadata. Tesseract was absent from the operator machine.
[Tesseract multilingual CLI reference](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html#using-multiple-languages)

The CLI still uses the existing extraction worker. Reviewed corrections
apply only to pinned original hashes. The original text stays intact.
Rendered signing dates supplement the legal evidence with a PDF page
reference. Where we could verify the separation between the signed body
and an unreliable annex, we indexed only the native-text body. The quality
report retains the omitted pages and search results report
`pdf_annex_unavailable`. OCR text from scanned commodity and tariff tables
did not become evidence or HS metadata.

| Original | Finding and treatment |
| --- | --- |
| PMK 155/PMK.04/2022 | Native text through the signing page 27 covers export declarations, documents and customs procedures. Scanned consolidator form withheld on pages 28–30. |
| PMK 125/PMK.02/2021 | Scanned fee annex withheld on pages 7–8. Signed body retained. |
| PMK 179/PMK.04/2019 | Scanned patrol vessel specifications withheld on pages 20–21. Signed body retained. |
| PMK 237/PMK.010/2020 | Scanned economic-zone annex withheld on pages 126–149. Signed body retained. |
| PMK 38/2024 | Confirmed 3 June 2024 and gazette number 294 on rendered signing page 10. Tariff annex withheld on pages 11–20. |
| PMK 4/2025 | Confirmed 3 February 2025 and gazette number 72 on rendered page 21. Annex form withheld on pages 22–23. |
| PMK 51/2026 | Confirmed 31 July 2026 and gazette number 531 on rendered page 22. |
| PMK 71/2023 | Scanned duty and commodity tables withheld on pages 5–14. Signed body retained. |
| PMK 96/2023 | Scanned parcel forms withheld on pages 54–128. Signed body retained. |
| Permendag 07/M-DAG/PER/2/2016 | Remains held. Signed PDF page 5 gives an enactment date of 4 February 2016, while registry metadata gives 4 January 2016. Promulgation evidence agrees on 10 February. |
| Permendag 10/M-DAG/PER/2/2016 | Unreliable mining-price table withheld on page 8. Signed body retained. |
| Permendag 19/2022 | Scanned origin annexes withheld on pages 9–31. Signed body retained. |
| Permendag 20/2023 | Scanned origin annexes withheld on pages 7–46. Signed body retained. |
| Permendag 26/2026 | Confirmed 29 October 2026 and gazette number 734 on rendered page 11. |
| Permendag 37/2022 | Scanned origin annexes withheld on pages 9–32. Signed body retained. |
| Permendag 46/2025 | Confirmed 22 December 2025 and gazette number 1105 on rendered page 7. |
| Permendag 5/2026 | Confirmed 26 March 2026 and gazette number 197 on rendered page 21. Annexes with unreliable tables and scanned pages withheld on pages 22–562. |
| PP 24/2026 | Corrected degraded text-layer year using the visible promulgation date of 20 May 2026 and gazette number 58 on page 7. |

[PMK 155 official original](https://peraturan.go.id/files/bn1115-2022.pdf) ·
[PMK 4/2025 signature appearance](https://peraturan.go.id/files/permenkeu-no-4+-tahun-2025.pdf) ·
[Conflicting 2016 original](https://peraturan.go.id/files/bn201-2016.pdf)

## Relationship verification

The starting 140 records included 2 verified edges and 138 unresolved
targets. We verified the operative amendment in PMK 111/2023 Pasal I,
PDF pages 2–3. It changes Pasal 76 of PMK 96/2023 and states 17 October
2023 as the effective date. Both target and source are present. We
updated the existing record and verified that the rebuilt extraction
also carries that page-backed evidence.

The PDF body also supports the revocation of PMK 199/PMK.010/2019 by
PMK 96/2023 and the scoped repeal of Pasal 2–4 of PMK 27/PMK.04/2008
by PMK 155/PMK.04/2022. Those target instruments remain outside the
corpus. The conflicting 2016 enactment date remains unresolved.
[PMK 111/2023 official original](https://peraturan.go.id/files/permenkeu-no-111-tahun-2023.pdf)

## Retrieval

PostgreSQL returned OR-term candidates, and the Pinecone top-K query
still returned candidates for unsupported questions. Rank fusion combines
those candidates. The previous cosine cutoff did not establish excerpt
support. The new gate uses exact identifiers, verified HS matches,
procedure or legal concepts, and coverage of meaningful query terms in
the cited excerpt. A supported semantic candidate can qualify without
a matching PostgreSQL result.

The same 19 questions ran before and after. The semantic service returned
20 raw candidates per question in both runs. The table counts evidence
that qualified after each retrieval path, with a maximum of five per path.
The 12 prior cases were reused. The seven added cases target customs
workflow, PEB documentation, licensing, exact customs law, a parcel
amendment, a duty exemption and an unsupported commodity scenario.

| Question | Keyword before → after | Hybrid before → after | Result |
| --- | --- | --- | --- |
| General export requirements | 5 → 1 | 5 → 5 | PMK 155 now appears. The first result concerns an aircraft-specific provision, so ranking still needs refinement. |
| Required export documents | 5 → 5 | 5 → 5 | UU 10/1995 and PMK 155 provide customs documentary evidence. |
| PEB | 5 → 5 | 5 → 5 | PMK 155 Pasal 2 leads with the declaration requirement. |
| Export licensing and registered exporters | 5 → 5 | 5 → 5 | Permendag 5/2026 Pasal 30 leads. Unavailable licensing annexes limit commodity-level answers. |
| Export duties | 5 → 5 | 5 → 5 | PMK 38/2024 Pasal 7 leads. Its annex remains unavailable. |
| Export restrictions | 5 → 4 | 5 → 5 | Permendag 23/2022 leads. Some lower results are general customs context. |
| PP 2/2026 Pasal 1 | 1 → 1 | 1 → 1 | Exact match, but the returned excerpt is explanatory. |
| UU 10/1995 Pasal 11A | 0 → 0 | 0 → 0 | Insufficient evidence for that exact article. |
| HS 090111 | 0 → 0 | 5 → 0 | Insufficient evidence. No verified HS match. |
| Amendment to Permendag 23/2023 | 0 → 3 | 0 → 3 | Permendag 5/2026 Pasal I leads. The base instrument is absent. |
| Surface area of Mars | 2 → 0 | 2 → 0 | Insufficient evidence. |
| Exporting moon rocks to Mars | 5 → 0 | 5 → 0 | Insufficient evidence. |
| Customs declaration workflow | 5 → 5 | 5 → 5 | PMK 155 Pasal 2 replaces UU 10/1995 as the lead citation. |
| PEB supporting documents | 5 → 3 | 5 → 4 | UU 10/1995 and PMK 155 both appear. |
| How to obtain Persetujuan Ekspor | 5 → 3 | 5 → 5 | Permendag 5/2026 supersedes the previously irrelevant origin certificate result. Annex-specific requirements remain unavailable. |
| PMK 155 Pasal 2 | 0 → 2 | 0 → 2 | Two exact article excerpts with official citations. |
| Amendment to PMK 96/2023 | 0 → 5 | 0 → 5 | PMK 111/2023 Pasal I leads hybrid search after the signed amendment was prioritized. |
| Duty exemption for research | 5 → 1 | 5 → 1 | PMK 86/PMK.04/2016 Pasal 2A provides the directly relevant evidence. |
| Duties for crystals from Jupiter | 5 → 0 | 5 → 0 | Insufficient evidence. |

## Indexing, quota and replay

Seventeen previously held documents were indexed. The development corpus
now has 29 indexed documents, 1,328 published vectors and 1,328 matching
Supabase checkpoints. All vector IDs were confirmed through the Pinecone
inventory. The 30 private originals and 30 versions were preserved.
Thirteen source annexes remain withheld.

The earlier per-document loop consumed 165,333 passage tokens before it
stopped, exceeding the 150,000 task budget by 15,333. Each command had a
separate meter. After the additional allowance was approved, one
development command with repeated `--document-id` flags, batch size 64,
and a shared 13,000-token budget indexed the last two documents using
12,641 tokens. Total passage usage was 177,974 tokens. The before,
intermediate, final and targeted retrieval evaluations used another 915
query tokens.

The earlier PMK 125 refresh error was recorded by the crawler. Hosted logs
showed the expected duplicate registration attempt and successful lookups,
but no PATCH reached the recorded API window. The underlying failure is
unconfirmed. The worker now retries a transient document-refresh request
once. Replaying the same timestamp and stored bytes reused the existing
version and original. A PMK 155 extraction replay kept the extraction ID.
A two-document index replay returned zero embedding requests and zero
upserts under a one-token budget.

The hosted `regulation_search` role still saw zero Ditjen PP references.
The results above were verified in the private development corpus.
