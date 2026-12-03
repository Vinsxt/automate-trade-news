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

## Controlled batch after source clearance

1. Confirm the owner-approved acquisition and reuse scope and record a
   non-secret authorization reference. The intended hosted `ditjen_pp`
   source row already exists. Enable it only after review and configure
   `REGULATIONS_APPROVED_SOURCES=ditjen_pp` in the operator environment.
2. Review up to five candidates against the gazette and issuing authority.
   Select only authentic enacted originals whose identity matches the
   registry, including their complete binding annexes. Confirm the PDF
   SHA-256 from the reviewed bytes and the metadata SHA-256 from a current
   dry run. Capture an authoritative gazette citation and confirmed
   commencement date when available. Leave mismatches quarantined. A page
   or filename that says draft remains quarantined until the source
   metadata or original file selection can be resolved.
3. Prepare a private local JSON file with `approvalReference` and a
   `documents` array of up to five objects. Each object has
   `registryUrl`, `pdfUrl`, `metadataSha256`, `pdfSha256`,
   `gazetteUrl`, and optional ISO `effectiveOn`. Run the explicit write
   command below. The worker limits the frontier to those registry URLs,
   requires the enabled hosted source, and rechecks the metadata, exact
   PDF URL, original SHA-256, PDF structure, and first-page legal heading
   before attaching metadata or uploading originals. The receipt recovery
   path only reuses bytes with the approved hash. Resume with the same
   reviewed batch contents.
4. Extract, index, and verify each approved version through the existing
   workers. Compare canonical document IDs, original receipts and bytes,
   pages, chunks, Pinecone checkpoints, publication and usage. Inspect
   pending and failed operations and report unresolved amendments. Repeat
   the approved batch and compare document and version counts and
   embedding requests. Expand toward 20–30 only in reviewed batches
   after the initial five pass.

```sh
REGULATIONS_APPROVED_SOURCES=ditjen_pp npm run ingest:regulations -- \
  --source=ditjen_pp --reviewed-batch=/absolute/private/ditjen-reviewed.json \
  --limit=5 --downloads=5 --requests=20 --retries=0
```

The shared extraction worker can use `--version=<uuid>`; use
`regulations:embed -- --document-id=<uuid>` for the approved document only.
[Storage and receipts](downloads.md) · [Extraction](extraction.md) ·
[Vector indexing and metering](vectors.md)

## Verification on 3 December 2026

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
