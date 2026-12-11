# Ditjen PP regulatory ingestion

For routine operator runs, see [incremental regulatory updates](incremental-updates.md).

`https://peraturan.go.id/` is the primary acquisition candidate. JDIH
Kemenkeu is the secondary candidate for issuer evidence and financial
regulations. The operator defaults to an empty source list for ordinary runs.
BPK, Kemendag and Bea Cukai retain their existing access restrictions.
Ditjen PP development runs use the main Supabase project and the existing
Pinecone development namespace.
[Source feasibility](alternative-source-feasibility.md) ·
[Source access investigation](source-access-investigation.md)

## Permission inquiry draft

**To** admin@peraturan.go.id

**Subject** Permohonan konfirmasi akses dan pemanfaatan dokumen peraturan

Yth. Pengelola Database Peraturan Perundang-undangan Ditjen PP,

Kami mengembangkan aplikasi riset ekspor Indonesia untuk membantu pengguna
menelusuri peraturan yang relevan. Mohon konfirmasi apakah kami diizinkan
mengambil peraturan yang telah diundangkan dari halaman publik secara
otomatis dengan frekuensi rendah dan terjadwal, mengunduh serta menyimpan
PDF resmi, mengekstrak teks, dan membuat embedding untuk pencarian di
aplikasi komersial. Setiap temuan akan mencantumkan judul, nomor,
sumber Ditjen PP, dan tautan ke dokumen resmi.

Ruang lingkup yang diusulkan mencakup naskah peraturan yang diundangkan
beserta lampiran resminya. Artikel editorial, FAQ, dan materi grafis situs
berada di luar ruang lingkup. Kami memahami pengecualian hak cipta untuk
peraturan perundang-undangan dalam Pasal 42 UU Nomor 28 Tahun 2014 dan
memohon konfirmasi terpisah atas ketentuan akses situs dan penggunaan
yang kami usulkan.

Apabila tersedia, mohon arahkan kami ke API, umpan metadata atau paket
dokumen resmi yang dapat digunakan. Jika pengambilan melalui situs
diizinkan, mohon informasikan jalur yang disetujui, batas permintaan,
ketentuan atribusi, dan ketentuan penyimpanan atau penggunaan kembali.

Terima kasih atas arahan Bapak/Ibu.

[Kontak Ditjen PP](https://peraturan.go.id/id/permendag-no-23-tahun-2023#) ·
[UU Nomor 28 Tahun 2014](https://peraturan.bpk.go.id/Details/38690)

## Discover and review candidates

Run an explicit dry run for a bounded read-only assessment of public
metadata. The shared transport checks robots with the declared identity.
The adapter uses the public HTML search form, follows at most two pages
per keyword, selects up to six relevant results per listing, and preserves
explicit relationships. It prefers amendment, repeal, and replacement
links and follows only selected foundational references. The shared queue
also bounds traversal depth. A missing link leaves the relationship
unresolved. The sitemap is outside the discovery path.

```sh
REGULATIONS_APPROVED_SOURCES=ditjen_pp npm run ingest:regulations -- \
  --source=ditjen_pp --dry-run --limit=40 --requests=85 --retries=0 --delay-ms=2200
```

Use `--topic` for one search term from the same form. The default seed set
includes general export policy, customs, PEB and documentation, approvals
and exporter registration, duties, restrictions, origin certificates,
export proceeds and parcels. The worker emits NDJSON. Each candidate includes
identifiers, topic categories, gazette and date observations, file links,
relationships, and a metadata fingerprint. A status of `metadata_checked`
means the registry fields passed the automated metadata checks. The write
worker validates the original automatically. Draft titles,
abstract or working-copy filenames, conflicting or missing metadata, and any
uncertain main PDF are quarantined. Unavailable commencement dates remain
unset.

## Authorization and validation

| State | Current evidence or control |
| --- | --- |
| Technical accessibility | The anonymous search and PDF paths succeeded in the bounded feasibility run. Recheck robots at the start of each run. |
| Automated access policy | Public wildcard robots rules have no disallow for the tested paths. No explicit permission or prohibition for the proposed recurring access was found. Stop on challenge or access denial. |
| Copyright and reuse | Pasal 42(b) excludes enacted legislation from copyright. Access controls and any applicable terms are separate. Editorial materials, FAQs and graphics are outside the development corpus. |
| Development access | The explicit `--source=ditjen_pp --development` command selects bounded collection for internal verification. Task 09.4 authorizes this bounded development run in the main project. Source-owner permission for recurring access or commercial use remains unconfirmed. |
| Production authorization | Ditjen PP writes in ordinary operator mode remain disabled. The [scoped source-use decision](production-eligibility.md) permits publication of individually reviewed enacted extracts through the existing operator workflow. Recurring collection still requires a separate access review. |
| Document validation | Routine validation is automatic. Ambiguity goes to the manual review queue. |

Kemenkeu is an issuer evidence source only. Its terms require Bureau of Law
permission for commercial use of site materials. The existing BPK, Kemendag
and Bea Cukai gates still apply. The inquiry above is a draft for optional
outreach. [Access investigation](source-access-investigation.md) ·
[Kemenkeu terms](https://jdih.kemenkeu.go.id/prasyarat)

## Run a bounded development batch

1. Use the [existing Supabase operator settings](database.md) and
   [Pinecone configuration](vectors.md). Set the operator's
   `PINECONE_NAMESPACE` to `indonesia-export-regulations-dev` and configure
   the pinned E5 tokenizer. Confirm the main project has its existing
   `ditjen_pp` source row. Apply the
   [development visibility migration](../../supabase/migrations/20261203141757_regulation_development_visibility.sql)
   before writing from the shared project. It keeps registry evidence out of
   HTTP search and keeps review-required registry chunks out of the
   embedding queue. Leave the ordinary crawler source disabled.
2. Start with five documents and a bounded PDF budget. For small runs without
   a custom topic, the worker prefers distinct topic categories. The optional
   manifest records candidates, validation outcomes, download hashes,
   quarantines and stored IDs. The worker compares PDF identity and metadata
   and stores a new version only when its bytes change. Review ambiguous
   records against permitted official evidence before indexing.
3. Read the version UUID for each stored document and pass it to extraction.
   Inspect extraction quality before indexing the corresponding document ID.
   The development vector command requires the existing development
   namespace and reuses the existing index. Use a separate namespace in
   HTTP deployment configuration.

```sh
npm run ingest:regulations -- --source=ditjen_pp --development \
  --limit=5 --downloads=10 --requests=85 --delay-ms=2200 --retries=0 \
  --manifest=/absolute/private/ditjen-development-run.json

npm run extract:regulations -- --development --version=<uuid>
npm run regulations:embed -- --development --document-id=<uuid>
npm run regulations:hybrid -- --development --query="Persetujuan Ekspor"
```

Use a fresh manifest filename per run. Run one development worker at a
time. An authorized repeat validates current contents and reuses the stored
version when the hash matches. Expect zero new embeddings for unchanged
published chunks. Verify originals, version identities, pages, chunks,
vectors, relationship rows, processing failures and embedding usage from
the development run. Expand toward 20–30 documents only after the first batch
and its repeat pass.

### Retrieval verification cases

Run the semantic and hybrid CLI modes with `--development` and a
representative query for each category. Verify results against official
citations and use at least one known absence in the selected corpus.

| Case | Example |
| --- | --- |
| General export policy | Kebijakan dan Pengaturan Ekspor |
| Export licensing | Persetujuan Ekspor |
| Export duty | Penetapan barang ekspor yang dikenakan Bea Keluar |
| Documentation | Pemberitahuan Ekspor Barang |
| Export restrictions | Barang yang dilarang untuk diekspor |
| Commodity requirements | Ketentuan ekspor produk turunan kelapa sawit |
| Exact instrument | Pasal I Permendag 12/2026 |
| Amendment | Perubahan PP 36/2023 tentang Devisa Hasil Ekspor |
| Outside corpus | Izin impor kopi ke Kanada |

Check exact-law matches, supporting provisions and missing evidence.
A loosely related semantic match alone is insufficient. The development
command uses the existing retrieval engine and does not enable Gemini.

### Task 09.3A verification

A fresh public read-only run completed four requests, found one candidate
and wrote a mode-0600 manifest. At the time, a separate development database
and an internal policy reference blocked write verification. The current
workflow uses the main project. The preceding manifest remains the candidate
pool for subsequent runs.

## Prior read-only verification on 3 December 2026

| Measure | Result |
| --- | --- |
| Bounded discovery | 60 requests, 19 search pages including four page-two results, 40 distinct candidate detail records, zero crawler failures |
| Curated review pool | 33 candidates after seven out-of-scope matches, covering export policy, customs, documentation, licensing, duties, restrictions, proceeds and parcels |
| Quarantine | Eight quarantines across all discoveries, including seven in the review pool. Triggers included draft labels, missing gazette evidence and uncertain type or identity. |
| Relationship evidence | 116 observations. Eight without a target URL. The manifest retains linked targets outside the sampled corpus and title-derived links. |
| Focused relationship run | 14 requests and 12 detail records, including nine reached as related pages. The broad legal-basis links observed in that run prompted tighter foundational traversal. Regression tests cover the updated traversal. |
| PDF check | PP 2/2026 bytes from the earlier verified live smoke test passed the updated first-page identity check. The manifest separately records the gazette cross-check of the draft-labelled PMK 68/2025. |
| Production approval/download/storage | Zero approved, zero downloaded in the new discovery runs, zero new originals or bytes stored |
| Extraction, indexing and retry verification | Zero new pages, chunks, vectors, embedding tokens, or hosted relationship rows. No batch writes or repeat-ingestion verification were performed in that assessment. |

The [candidate manifest](ditjen-pp-candidate-manifest.json) preserves the
actual read-only results, including seven off-topic records for audit.
PMK 68/2025 and PMK 80/2025 have draft-labelled registry titles and
contrary issuer evidence. Preserve that discrepancy and the exact
PDF evidence. Permission for recurring collection and commercial publication remains unconfirmed.

## Task 09.4 live development results on 3 December 2026

Task 09.4 authorized this development run in the existing project. The
[visibility migration](../../supabase/migrations/20261203141757_regulation_development_visibility.sql)
is applied. A hosted read under the `regulation_search` role returned zero
Ditjen PP references. The originals bucket is private and the ordinary
Ditjen PP crawler is disabled. All 585 published chunk IDs had an indexed
checkpoint in Supabase, matching the Pinecone namespace count.

| Measure | Result |
| --- | ---: |
| Distinct candidate pages across the acquisition passes | 60 |
| Successfully validated PDF responses | 30 |
| New private originals, versions and extractions | 29 each |
| Total stored originals including the earlier smoke test | 30 |
| Candidate quarantines during acquisition | 16 |
| New pages processed | 1,380 |
| New chunks persisted | 1,333 |
| Documents held at extraction review | 18 |
| Searchable documents including the smoke test | 12 |
| New Pinecone vectors | 555 |
| Total published Pinecone vectors | 585 |
| Relationship records | 140 total, 2 verified |
| Passage embedding tokens | 99,840 |
| Evaluation query embedding tokens | 334 |
| Total bytes in the regulatory originals bucket | 37,259,286 |

The pilot stored five originals and all five needed extraction review.
The bounded replacement pass validated and indexed two documents. The
crawler then resumed from the checkpoint and a focused search added the
general customs export regulation. Of 60 distinct candidate pages, 37
also appeared in the earlier discovery manifest. Eleven candidates failed
registry metadata validation and five failed PDF identity confirmation.
Among the 18 held originals, overlapping warnings included 10 for OCR,
eight for promulgation and three for tables.

The [PMK 4/2025 original](https://peraturan.go.id/files/permenkeu-no-4+-tahun-2025.pdf)
shows the printed promulgation date and gazette number on page 21 in
signature appearances. The parser extracted the underlying template glyphs.
[PMK 155/PMK.04/2022](https://peraturan.go.id/id/permenkeu-no-155-pmk-04-2022-tahun-2022)
is stored with 30 processed pages and 77 chunks, pending OCR review. The
20-document searchable minimum remains unmet.

### Retrieval comparison

The semantic column counts raw Pinecone candidates. Keyword and hybrid
count evidence returned by the existing search engine. The retrieval limit
was five evidence items per request.

| Query | Semantic | Keyword | Hybrid | Finding |
| --- | ---: | ---: | ---: | --- |
| General export requirements | 20 | 5 | 5 | Led with origin rules and included customs evidence. It did not establish a general checklist. |
| Required export documents | 20 | 5 | 5 | The lead citation was UU 10/1995 Pasal 28 on customs documents. |
| Pemberitahuan Ekspor Barang | 20 | 5 | 5 | Retrieved customs provisions. The general export procedure in PMK 155 remains in review. |
| Persetujuan Ekspor and registered exporters | 20 | 5 | 5 | The lead result concerned certificate-of-origin issuance. Export licensing coverage remains weak. |
| Export duties | 20 | 5 | 5 | Led with a duty exemption in PMK 86/PMK.04/2016 Pasal 2A. |
| Export restrictions | 20 | 5 | 5 | Led with Permendag 23/2022 on prohibited exports. |
| PP 2/2026 Pasal 1 | 20 | 1 | 1 | The exact citation resolved to an explanatory excerpt. |
| UU 10/1995 Pasal 11A | 20 | 0 | 0 | Insufficient evidence for that exact article. |
| HS 090111 | 20 | 0 | 5 | Zero verified HS matches. Hybrid returned unrelated customs excerpts. |
| Amendment to Permendag 23/2023 | 20 | 0 | 0 | Insufficient evidence. The downloaded fourth amendment remains in review. |
| Surface area of Mars | 20 | 2 | 2 | Both retrieval paths returned irrelevant customs excerpts. |
| Exporting moon rocks to Mars | 20 | 5 | 5 | Both retrieval paths returned irrelevant Indonesian export excerpts. |

[UU 10/1995](https://peraturan.go.id/id/uu-no-10-tahun-1995) ·
[PMK 86/PMK.04/2016](https://peraturan.go.id/id/permenkeu-no-86-pmk-04-2016-tahun-2016) ·
[Permendag 23/2022](https://peraturan.go.id/id/permendag-no-23-tahun-2022)

### Repeat verification

The repeat crawl confirmed five unchanged PDFs and created zero new
originals or versions. One other validated response stopped at the
document-refresh step. Hosted counts for the seven sampled documents
confirmed one version, one original and one extraction per document.
Reprocessing the two indexed replacement documents produced the same
extraction IDs and used zero embedding tokens and zero upserts. New
source observations can still record later retrieval timestamps.

See the [Task 09.5 recovery report](recovery.md) for the subsequent private corpus and retrieval results.
