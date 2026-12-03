# Ditjen PP regulatory ingestion

`https://peraturan.go.id/` is the primary acquisition candidate. JDIH
Kemenkeu is the secondary candidate for issuer evidence and financial
regulations. Source activation and document approval are independent.
The operator approves no sources by default. Existing BPK, Kemendag and
Bea Cukai adapters remain available for explicitly approved runs. No
hosted source settings were changed, including the pre-existing enabled
BPK database row and the disabled Ditjen PP row from the earlier smoke test.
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
means the registry fields passed the automated metadata checks. Approval
requires human review of the original and gazette evidence. Draft titles,
abstract or working-copy filenames, conflicting or missing metadata, and any
uncertain main PDF are quarantined. Unavailable commencement dates remain
unset.

## Authorization and validation

| State | Current evidence or control |
| --- | --- |
| Technical accessibility | The anonymous search and PDF paths succeeded in the bounded feasibility run. Recheck robots at the start of each run. |
| Automated access policy | Public wildcard robots rules have no disallow for the tested paths. No explicit permission or prohibition for the proposed recurring access was found. Stop on challenge or access denial. |
| Copyright and reuse | Pasal 42(b) excludes enacted legislation from copyright. Access controls and any applicable terms are separate. Editorial materials, FAQs and graphics are outside the development corpus. |
| Internal development authorization | The operator records an assessment of the applicable policies and permitted scope in `REGULATION_DEV_ACCESS_REFERENCE`. This is an internal reference. Government source-owner permission remains unconfirmed. |
| Production authorization | The development decision cannot enable production. Ditjen PP writes in ordinary operator mode remain disabled. Recurring collection and public commercial publication need a separate access and reuse review. |
| Document validation | Routine validation is automatic. Ambiguity goes to the manual review queue. |

Kemenkeu is an issuer evidence source only. Its terms require Bureau of Law
permission for commercial use of site materials. The existing BPK, Kemendag
and Bea Cukai gates still apply. The inquiry above is a draft for optional
outreach. [Access investigation](source-access-investigation.md) ·
[Kemenkeu terms](https://jdih.kemenkeu.go.id/prasyarat)

## Isolated five-document development batch

1. Review the applicable source policies for bounded internal use. Record
   the assessment reference in the operator environment. Configure
   `REGULATION_DEV_SUPABASE_URL` and
   `REGULATION_DEV_SUPABASE_SERVICE_ROLE_KEY` for a separately migrated
   hosted development project or local stack. Retain the normal app URL
   as the comparison target. The runner rejects an identical project or
   reused application service credential. Initialize and enable the
   `ditjen_pp` source row in the development database only. It has source
   type `legal_repository` and base URL `https://peraturan.go.id/`.
2. Run bounded development acquisition. The example allows five
   successful documents and explicitly budgets up to ten PDF attempts to
   allow for quarantine. It prefers distinct topic categories for the
   first five when no custom topic is supplied. The existing operator
   credentials and source enables remain separate from the development
   environment.
3. The generated manifest joins events using registry URL. It includes
   candidates and metadata checks, officially resolved PDF URLs, hashes,
   byte counts, quarantines, saved document IDs and run totals. The
   worker verifies PDF structure and first-page identity before document
   writes, creates immutable versions only for changed bytes and retains
   official source references. Known status or date conflicts go to
   quarantine. Manual review can compare ambiguous records with the
   gazette. Fetch only authorized sources for that comparison.
4. Find the stored version UUID for each reported document in the development
   database. Run extraction on each version. It checks signed
   promulgation evidence, available date and gazette conflicts, OCR and
   table quality. Versions with unresolved warnings stay in the isolated
   review queue. Development indexing checks the document's version states
   before embedding and requires an explicit document ID. Vectors go to
   a separate namespace derived from the isolated project. Existing
   indexes are reused. Keep the isolated project out of HTTP deployments.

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
the isolated run. Expand toward 20–30 documents only after the first batch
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

The dev access reference and separate development Supabase credentials were
absent in this workspace. The write command rejected both configurations
before database access. A fresh public read-only run completed four requests,
found one candidate and wrote a mode-0600 manifest. No five-document
write, vector usage or multi-document ranking was claimed for this task. The preceding read-only
manifest remains the candidate pool while authorization and isolation are
being arranged.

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
| Extraction, indexing and retry verification | Zero new pages, chunks, vectors, embedding tokens, or hosted relationship rows. Live write and unchanged-ingestion verification await clearance. |

The [candidate manifest](ditjen-pp-candidate-manifest.json) preserves the
actual read-only results, including seven off-topic records for audit.
PMK 68/2025 and PMK 80/2025 have draft-labelled registry titles and
contrary issuer evidence. Preserve that discrepancy and the exact
PDF evidence. All access approvals are pending.
