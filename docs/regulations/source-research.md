# Government data source research

Task 02 · Measured 2 December 2026 (Asia/Jakarta)

**Start with Database Peraturan BPK.** Bounded anonymous requests to public
search, detail, sitemap and PDF paths succeeded within its robots rules. Add
Bea Cukai for beginner guidance using a small seed list. Kemendag is the
preferred issuing authority for trade instruments, but its automated adapter
requires source-owner clearance for this project. These are the only three MVP
sources. JDIHN and BPHN were researched for API feasibility.

Direct HTTP observations below came from TLS-verified GET requests and
inspection of response bodies and selected headers. Indexed evidence is marked
separately. An HTTP 200 alone was insufficient to validate a route. For example,
the Bea Cukai search returned a 404 message inside a 200 response. No account,
CAPTCHA or access-control bypass was used.

## 1. Database Peraturan BPK

| Check | Findings |
| --- | --- |
| Structure and seed URLs | The home page links to browsing by subject, type, year and theme. The home page, central regulations type listing, search and detail routes returned HTML. Use the search and individual instrument relationships to narrow the corpus. [Home](https://peraturan.bpk.go.id/) · [Central regulation types](https://peraturan.bpk.go.id/Jenis/2) · [Export search](https://peraturan.bpk.go.id/Search?keywords=Ekspor) |
| Search and pagination | The live home form uses GET `/Search` with `keywords`. Its advanced fields are `tentang`, `nomor`, `tahun`, `entitas`, `jenis` and `tema`. The combined title, number and year request rendered the values back but failed to return the expected exact PMK in the result links. Exact filter semantics for those fields and the select fields remain unverified. Follow emitted pagination hrefs with `p`. A real `p=2` request returned a different result set from page 1. [Page 1](https://peraturan.bpk.go.id/Search?keywords=Ekspor) · [Page 2](https://peraturan.bpk.go.id/Search?keywords=Ekspor&p=2) · [Advanced probe](https://peraturan.bpk.go.id/Search?tentang=Ketentuan+Kepabeanan+di+Bidang+Ekspor&nomor=155%2FPMK.04%2F2022&tahun=2022) |
| Sitemaps | The advertised XML index returned 83 child URLs at the time of the check. The static child returned 11 URLs and the 2026 child returned 5,664. The index contains `lastmod` for year partitions. Use it as a refresh hint and fetch only relevant partitions. [Index](https://peraturan.bpk.go.id/sitemap.xml) · [Static child](https://peraturan.bpk.go.id/sitemap-static.xml) · [2026 child](https://peraturan.bpk.go.id/sitemap-peraturan-2026.xml) |
| Robots, terms, login and limits | Robots returned 200. The wildcard rules exclude `/Admin/`, `/Identity/`, `/Account/`, `/Manage/`, `/health` and `/Error`. The tested public search, detail and download routes were outside those exclusions and worked anonymously. The site's footer describes public dissemination and advises confirming discrepancies with the issuing agency. No separate crawling terms or numeric rate limit surfaced in the pages or official documentation reviewed. The measured requests establish a bounded public read path. Legal permission for additional reuse or bulk access was outside the verified scope. [Robots](https://peraturan.bpk.go.id/robots.txt) · [Website footer](https://peraturan.bpk.go.id/#) |
| Detail records and rendering | Raw HTML includes a stable numeric detail ID and descriptive slug, title, abstract, metadata, files and legal status. Observed fields include document type, issuing body (T.E.U.), number, form and abbreviation, year, place and date of enactment, promulgation date, effective date, gazette reference, topic, status, language, location and aliases where populated. PDF preview can have its own rendering, while the download href and core metadata are in the raw detail. [Customs detail](https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022) · [Amendment detail](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026) |
| Status, relationships and freshness | The PMK record identifies full and partial revocations, including article numbers in prose, and lists separate enactment, promulgation and effective dates. The Permendag 12/2026 record links to the base regulation with `Mengubah`. Capture linked targets and prose separately and verify scope and commencement in the text. The two sampled HTML detail responses exposed neither ETag nor Last-Modified, and no explicit update timestamp was found in the main records. Both PDF responses supplied ETag and Last-Modified. Treat those and sitemap timestamps as technical signals, with separate fields for legal dates and crawl time. [PMK record](https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022) · [Base Permendag record](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) |
| Files, APIs and bulk access | The details exposed direct PDF download links with filename suffixes. Two representative files passed the direct download and extraction checks below. An extensionless PDF endpoint for BPK was unverified. No eligible public regulation API, JSON listing or official bulk archive was identified. The XML sitemap lists detail-page URLs and can support bounded discovery. |

**Discovery strategy.** Use CheerioCrawler for bounded search and the selected
detail pages. A one-request CheerioCrawler 3.18.2 smoke test with robots checks
and TLS validation enabled extracted the effective-date label and PDF link
from the live PMK detail page. Seed the customs and export-policy records, follow first-degree
amendment and revocation edges, then verify relevant chains before publication.
Use public sitemap changes to find candidates and targeted searches to fill
topic gaps. Use the detail ID and instrument identity for deduplication. A
slug or attachment filename may change independently of the law. Preserve
distinct source fields and compare file digests.

## 2. JDIH Kementerian Perdagangan

| Check | Findings |
| --- | --- |
| Structure and candidate seeds | Indexed pages show the home, regulation listing, detail pages and thematic or status collections. The listing returned a ministry request-rejection page to the web research tool. The listing and regulatory records below are indexed reference seeds and remain disabled for the worker. [Home](https://jdih.kemendag.go.id/) · [Regulation listing](https://jdih.kemendag.go.id/peraturan) · [Export policy](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Export prohibition amendment](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-6-tahun-2026-tentang-perubahan-keempat-atas-peraturan-menteri-perdagangan-nomor-22-tahun-2023-tentang-barang-yang-dilarang-untuk-diekspor-2) |
| Search, pagination and sitemap | Indexed listings demonstrate URLs with `search` and `page` together, and with `groupreg` or `tematik` filters. The parameters and example URLs are observed. Live search submission, page-to-page result changes, filter values and authenticated features remain unverified. Robots advertised a sitemap. Its body and any child files were unverified because direct automated probing stopped after the robots review. [Indexed search page](https://jdih.kemendag.go.id/peraturan?page=8&search=2023) · [Indexed group page](https://jdih.kemendag.go.id/peraturan?groupreg=59&page=76) · [Advertised sitemap](https://jdih.kemendag.go.id/sitemap.xml) |
| Robots, terms, login and limits | Robots returned 200 with a wildcard exclusion for `/cms/` and full-site exclusions for named AI crawlers and scrapers, including ChatGPT-User and GPTBot. Treat those rules and the observed rejection as barriers for this AI ingestion project. Seek a permitted route or written clearance from the ministry before enabling automated access. Live anonymous download behavior from the worker, authentication requirements for any restricted pages, site reuse terms and request thresholds remain unverified. Indexed public records alone establish neither permission nor reliable access. [Robots](https://jdih.kemendag.go.id/robots.txt) · [Official portal description, indexed](https://jdih.kemendag.go.id/pages/tentang-aplikasi-jdih) |
| Detail metadata and dates | Indexed regulation pages show separate metadata and attachment sections, with title, issuer, document number and type, enactment place, enactment and promulgation dates, gazette reference, subjects, status, language, location, field and theme. Indexed amendment pages show a labelled relationship such as `MENGUBAH`. Effective dates are visible in instrument commencement clauses in the indexed PDF evidence. A consistent effective-date field, update timestamps and direct response validators were unverified. Raw HTML extraction and whether any required content needs JavaScript were also unverified. [Third amendment metadata](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-9-tahun-2025-tentang-perubahan-ketiga-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Fifth amendment detail](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-12-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) |
| Files, APIs and bulk access | Indexed evidence includes filename PDFs and extensionless `/peraturan/download/…` and `/peraturan/stream/…` paths. The fifth amendment's extensionless link previously returned a rejection page. Direct Kemendag PDF downloading, MIME behavior, redirects and annex completeness were unverified. No public regulation API, JSON listing or bulk archive was verified. [Indexed base PDF](https://jdih.kemendag.go.id/pdf/Regulasi/2023/Permendag%2023%20Tahun%202023%20%281%29.pdf#page=1) · [Indexed extensionless PDF and commencement clause](https://jdih.kemendag.go.id/peraturan/download/3312/2#page=20) · [Rejected fifth amendment route](https://jdih.kemendag.go.id/peraturan/download/3352/2) · [Indexed stream PDF](https://jdih.kemendag.go.id/peraturan/stream/1728/2#page=1) |

**Discovery strategy.** Use permitted BPK copies and instrument links for
export-policy coverage while Kemendag automation is pending. Keep the
Kemendag details as issuer references. If the ministry provides a permitted
route, begin with the export-policy and prohibited-exports chains and their
annexes. Test static HTML first and use Playwright only for approved pages whose
main content requires rendering.

## 3. Direktorat Jenderal Bea dan Cukai

| Check | Findings |
| --- | --- |
| Structure and seed URLs | The home page has export services and references in its navigation. The human-readable Peta Situs lists services. The export guidance, FAQ, registration guide, PEB supporting-document page and customs-law landing page returned text/html via direct GET. Use these known seeds and related export links rather than crawling the site's news or service portals. [Home](https://www.beacukai.go.id/) · [HTML site map](https://www.beacukai.go.id/peta-situs) · [Export guidance](https://www.beacukai.go.id/tata-laksana-ekspor) · [Export FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) · [Registration](https://www.beacukai.go.id/registrasi-kepabeanan) · [Supporting documents](https://www.beacukai.go.id/mandatory-upload-dokap-peb) |
| Search, pagination and XML sitemap | The raw homepage JSON-LD advertised GET `/search?q=…`. The tested query returned HTTP 200 with an error page and no search results. A usable site search and pagination remain unverified. Conventional `sitemap.xml` returned HTTP 200 and the body `null`, which did not parse as XML. No other machine-readable sitemap was verified. [Search probe](https://www.beacukai.go.id/search?q=ekspor) · [XML probe](https://www.beacukai.go.id/sitemap.xml) |
| Robots, terms, login and limits | The main host robots file returned 200 with a single newline and no rules. The agency attachment host's robots response was empty. Sample guidance and the PDF were anonymous. The website terms require permission for commercial use of site material. Keep DJBC production use gated on the intended use and any required permission. No numeric rate limit, bulk access allowance or public guidance-edition API was found. Login-based customs portals are outside the adapter. [Main robots](https://www.beacukai.go.id/robots.txt) · [File host robots](https://onewebfile.beacukai.go.id/robots.txt) · [Terms](https://www.beacukai.go.id/syarat-dan-ketentuan) · [Disclaimer](https://www.beacukai.go.id/disclaimer) |
| Detail HTML and metadata | Raw guidance includes title, headings, legal basis, procedural steps and links. The FAQ questions and answer text are present in the response, including duplicate questions, without JavaScript. The sampled pages lacked confirmed record-level legal status, amendment edges, publication/effective dates and revision timestamps. A shared footer build timestamp is site-wide. Both samples declared the homepage in `rel=canonical`, so deduplicate using normalized fetched guidance URLs and content hashes. Preserve FAQ heading locators, original URL and check time. [Guidance](https://www.beacukai.go.id/tata-laksana-ekspor) · [FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) |
| Files and extensionless URLs | The customs-law page embeds an official, extensionless PDF URL in a raw HTML iframe. An anonymous GET to the linked agency file host returned valid PDF bytes. Permit only the exact vetted agency attachment host and official document links. This attachment host belongs to the Bea Cukai source. [Customs-law landing page](https://www.beacukai.go.id/undang-undang-pabean) · [Verified attachment](https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90) |

**Discovery strategy.** Use CheerioCrawler on the verified service seeds and
separately classify indexed HTML as guidance. Strip navigation and footer
content, retain section headings, and deduplicate repeated FAQ sections. Use the
legal basis block to find instruments by exact number in BPK. The listed
thresholds for a parcel exception differ between the procedure page and FAQ.
Flag the conflict and verify the applicable parcel instrument, scope and date
before generation. [Procedure](https://www.beacukai.go.id/tata-laksana-ekspor) · [FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) · [Parcel base](https://peraturan.bpk.go.id/Details/269778/pmk-no-96-tahun-2023) · [Parcel amendment example](https://peraturan.bpk.go.id/Details/313252/pmk-no-4-tahun-2025)

## Download and extraction checks

Each file below returned HTTP 200 and `application/pdf` with a `%PDF-`
signature. PDF.js extracted the expected text on one page of each sample. It
emitted standard font data warnings during the check. Extraction quality across
all pages, scans and tariff annexes remains unverified.

| File | Sample result |
| --- | --- |
| BPK PMK 155/PMK.04/2022 | 895,442 bytes, 30 physical pages, and Pasal 3 located on physical page 5. [PDF](https://peraturan.bpk.go.id/Download/247836/155_PMK.04_2022.pdf) |
| BPK Permendag 12/2026 | 5,429,505 bytes, 500 physical pages, and instrument number extracted on physical page 1. This is a fixture for large annexes. [PDF](https://peraturan.bpk.go.id/Download/415082/permendag-no-12-tahun-2026.pdf) |
| DJBC Customs Law attachment | 1,497,391 bytes, 98 physical pages, and customs title text extracted on physical page 1. The URL has no file extension. [PDF](https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90) |

## Government API feasibility

| Candidate | Documentation, access and data | MVP decision |
| --- | --- | --- |
| JDIHN centralized service | BPHN publishes a member guide for the periodic JSON synchronization feed in ILDIS. The guide describes a publicly readable file on a member host and registration by the member in JDIHN. The feed schema has metadata, detail links and abstract URLs. The documented download fields are currently placeholders, and the schema supplies no full text or documented amendment graph. A live feed for any of the three approved sources, central public REST/search or JSON listing, and public bulk dataset were unverified. Anonymous readability of a member feed does not establish third-party reuse terms. The JDIHN development-site terms require permission for commercial use or redistribution. An API fee schedule, external developer onboarding and sufficient coverage were unverified. [ILDIS synchronization guide](https://ildis.bphn.go.id/v4/integrasi/jdihn/) · [JDIHN terms](https://dev-jdihn.bphn.go.id/prasyarat) · [BPHN integration update](https://bphn.go.id/berita-utama/fgd-teknis-pengembangan-sistem-jdihn-tahun-2026-perkuat-integrasi-dan-kualitas-layanan-informasi-hukum-nasional) | Keep out of ingestion scope. |
| BPK and Kemendag | Official documentation reviewed did not establish a supported government open-data API, public regulation REST API, JSON listings, sync API or bulk dataset for either. Developer authorization, authentication, fees, legal metadata and document coverage for any such API are unverified. BPK HTML and XML provide observed public discovery, while Kemendag's sitemap is an advertised candidate. | Use bounded BPK HTML and XML. Wait for a permitted Kemendag path. |
| Bea Cukai OneWeb and CEISA 4.0 | CEISA is a documented host-to-host service for authorized customs-service users. DJBC describes using a CEISA account, with an NIB prerequisite for registering. Its published operations cover filing, status responses and operational reference data. The checked documentation did not establish regulation listings, PDF URLs, legal metadata or a public bulk corpus. Fees for CEISA API access were unverified. OneWeb preview or file routes do not establish an authorized general-purpose API. [Developer portal](https://openapi.beacukai.go.id/portal/) · [Official CEISA API description](https://onewebfile.beacukai.go.id/cdn/download/file/685a4669846e515ab1d90c72#page=4) | Use verified public HTML routes and permitted linked PDFs. |

No suitable official regulatory discovery API was verified. Proceed with
Crawlee for the approved public paths. Revisit an API only if an approved
agency documents external access and provides a permitted, reliable listing with
PDF or detail URLs and sufficient coverage.

## Topic probes and reference-led discovery

All 23 requested terms were submitted individually to BPK's live
`keywords` search and returned HTML result pages. The result order includes
historical, regional and unrelated records. These observations document discovery
signals and limits. They do not certify regulatory applicability.

| Terms probed | Finding and follow-up |
| --- | --- |
| Ekspor, Eksportir, Kebijakan dan Pengaturan Ekspor, Persetujuan Ekspor, Eksportir Terdaftar, Perizinan Berusaha | Broad export searches returned historical instruments and business licensing included local records. The policy search surfaced predecessor rules. Anchor discovery to the 23/2023 chain and the linked fifth amendment. [Policy search](https://peraturan.bpk.go.id/Search?keywords=Kebijakan+dan+Pengaturan+Ekspor) · [Base record](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) · [Amendment](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026) |
| Pemberitahuan Ekspor Barang, PEB, Kepabeanan Ekspor, Dokumen Ekspor, Ekspor Barang Kiriman, Tata Laksana Ekspor | Exact PEB and procedural terms returned mixed titles. Start with the Bea Cukai guidance and customs records, and resolve their numbered citations, including the implementing Perdirjen instruments where BPK copies are available. The parcel query returned the PMK 96/2023 and PMK 4/2025 records. [Customs search](https://peraturan.bpk.go.id/Search?keywords=Kepabeanan+Ekspor) · [Parcel search](https://peraturan.bpk.go.id/Search?keywords=Ekspor+Barang+Kiriman) · [Guidance legal basis](https://www.beacukai.go.id/tata-laksana-ekspor) |
| Bea Keluar, Larangan Ekspor, Pembatasan Ekspor, Larangan dan Pembatasan, Lartas, HS Code | Export duty yielded the current corpus candidate PMK 106/PMK.04/2022 and older instruments. Abbreviations and HS terms produced noise. Follow the cited controls instrument and the prohibited-exports chain, then check annex tariff lines and conditions. [Export duty record](https://peraturan.bpk.go.id/Details/216366/pmk-no-106pmk042022) · [Controls record](https://peraturan.bpk.go.id/Details/148018/pmk-no-141pmk042020) · [Prohibited-exports amendment](https://peraturan.bpk.go.id/Details/347246/permendag-no-6-tahun-2026) |
| Surat Keterangan Asal, SKA, Certificate of Origin, Laporan Surveyor, Karantina | Full origin terms and the English equivalent surfaced origin-related instruments. SKA and Laporan Surveyor surfaced unrelated regional or surveying records. Karantina surfaced agency rules, which still require commodity and applicability checks. Match instrument numbers and annex terms inside the approved corpus. Coverage of specific origin forms, surveyor obligations and commodity quarantine rules remains unverified. [Origin search](https://peraturan.bpk.go.id/Search?keywords=Surat+Keterangan+Asal) · [Quarantine search](https://peraturan.bpk.go.id/Search?keywords=Karantina) |

Reference-led discovery added UU 10/1995 and UU 17/2006 from the DJBC legal
basis. Both titles use *Kepabeanan* without export-specific search phrases.
PMK 155/PMK.04/2022 supplied additional full and partial revocations. The fifth
trade amendment supplied a direct link to its base instrument. Record the
direction, source and scope of each edge. Submit discovered instruments to the
same review as keyword results. [Customs law](https://peraturan.bpk.go.id/Details/46201/uu-no-10-tahun-1995) · [Customs law amendment](https://peraturan.bpk.go.id/Details/40189/uu-no-17-tahun-2006) · [Customs revocations](https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022) · [Trade amendment relationship](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026)

## Implementation priority and remaining gaps

1. **BPK first.** Start with BPK's public paths and a small, repeatable
   discovery run. Recheck robots on the worker host. Use one in-flight request
   per host and a starting delay of at least one second as local settings.
   Observe response sizes and latency, honor Retry-After, and stop on explicit
   access blocks. Treat the proposed delay as an operator setting, since
   publisher limits were unverified.
2. **DJBC second.** Start from the two export guidance seeds and their vetted
   links. Permit the verified file host only for linked official files.
   Confirm the usage terms for the intended deployment, and use a comparison
   between the HTML guidance and its governing instruments in the pilot.
3. **Kemendag conditional.** Keep automated requests disabled until site
   access for the worker is cleared. Use verified BPK copies from the approved
   source set to make progress on licensing, restrictions and amendment
   chains. Keep issuing-authority attachment and annex coverage marked
   incomplete while direct access is pending.

Remaining gaps include completeness of the 30–50 document pilot, consolidated
or partially amended provisions, page-level annex extraction, commodity
licensing and exceptions, SKA forms, surveyor rules, tariff edition, and
quarantine applicability. Record these gaps per question and source. Keep
publication, effective dates, last successful checks and file change signals
distinct. This audit establishes repeatable public routes and representative
fixtures. It leaves ongoing worker operation and full corpus accuracy to the
implementation phase.

## Task 05 discovery and coverage report

The adapter checks replayed official responses permitted during Task 02. Listing
candidates are pages to examine. Eligibility for article-level citations
requires the detail record, main legal PDF, applicable provisions and amendment
review. [Crawler runbook](crawler.md)

### Extraction results

| Source | Verified result |
| --- | --- |
| BPK | Eight captured searches yielded 61 distinct BPK detail IDs after deterministic relevance filtering and deduplication. The adapter read the next numbered page links from result markup and selected the trade and finance branches from the category listing. The Permendag 23/2023 detail supplied five linked amendments, including Permendag 12/2026. The replay confirmed the fifth amendment's reverse link, the main legal download, and a separate PMK partial-revocation observation with no fabricated target URL. The abstract modal and downloads outside the legal-file block are excluded from primary PDF selection. [Base record](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) · [Fifth amendment](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026) · [Customs record](https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022) |
| Kemendag JDIH | Indexed records verified the metadata labels, `MENGUBAH` direction, source issuer, separate enactment and promulgation dates, and the existence of annexes embedded in regulatory PDFs. A semantic fixture reconstructed the indexed rows because permitted raw detail HTML was unavailable. The parser distinguishes explicitly labelled annex links and excludes abstract and evaluation links. Standalone annex selectors and availability remain unverified in live responses. The indexed fifth amendment and BPK mirror reconcile on issuer, type, number and year. BPK supplies the available overlapping legal text. [Indexed base](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Indexed fifth amendment](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-12-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor) · [Indexed annex reference](https://jdih.kemendag.go.id/peraturan/download/3312/2#page=20) |
| DJBC | Full capture replay extracted seven procedure sections and six legal-reference entries, 32 distinct export FAQ question-answer pairs, five registration sections, and eight supporting-document questions. The customs-law landing page exposed the verified extensionless PDF. The parser preserves guidance headings, questions, answers and official body links, while excluding menus, footers and the promotional FAQ block. Publication and update dates stayed null on the sampled pages. The worker records retrieval time independently. [Procedure](https://www.beacukai.go.id/tata-laksana-ekspor) · [FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) · [Registration](https://www.beacukai.go.id/registrasi-kepabeanan) · [Supporting paperwork](https://www.beacukai.go.id/mandatory-upload-dokap-peb) · [Customs-law attachment](https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90) |

### Topic coverage

| Requested topics | Scope of the evidence |
| --- | --- |
| General procedure and exporter registration | DJBC guidance captures cover the procedure and access registration. They provide explanatory guidance with links or references to the legal basis. [Procedure](https://www.beacukai.go.id/tata-laksana-ekspor) · [Registration](https://www.beacukai.go.id/registrasi-kepabeanan) |
| Export licensing, NIB and business registration | The export-policy base instrument and amendments are candidates. The registration guide covers the customs-access workflow. Verify NIB and business licensing applicability for the shipment and exporter. [Export policy](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) · [Registration](https://www.beacukai.go.id/registrasi-kepabeanan) |
| PEB, commercial invoices, packing lists and supporting documents | The procedure, FAQ and supporting-document page cover PEB and its attachments. Consolidate filing timing and exceptions against the governing instruments before answering. [FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) · [Supporting paperwork](https://www.beacukai.go.id/mandatory-upload-dokap-peb) |
| Export duties, prohibitions and restrictions | The BPK captures give duty and customs-control instrument candidates. Product exemptions, preferential rates and tariff-line applicability need provision-level checks. [Export duty record](https://peraturan.bpk.go.id/Details/216366/pmk-no-106pmk042022) · [Customs controls](https://peraturan.bpk.go.id/Details/148018/pmk-no-141pmk042020) |
| Commodity-specific permits, SKA and Certificate of Origin | Export policy amendments and the SKA search identify review candidates. Specific commodity permits, applicable origin form and agreement conditions remain unverified. [Export-policy base](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) · [SKA search](https://peraturan.bpk.go.id/Search?keywords=Surat+Keterangan+Asal) |
| Inspection, surveyor and HS requirements | The DJBC procedure includes physical inspection. Surveyor coverage and individual HS annex rows need additional approved-source evidence. [Procedure](https://www.beacukai.go.id/tata-laksana-ekspor) |
| Amendments and transitional provisions | BPK verifies the linked amendment chain on the sampled records. Commencement and transitional clauses still require review of the actual legal text. [Base regulation](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) |

### Access and conflicting records

The Task 04 worker received an explicit BPK access denial during its robots.txt
request and stopped. The Task 05 replay used the earlier permitted responses.
A fresh 20-candidate live run remains unverified. Kemendag's earlier probes of
`/peraturan` and the fifth amendment's `/peraturan/download/3352/2` returned
the ministry's **Request Rejected** page. The HTTP status was unavailable from
the web tool. No further automated probes were sent to those endpoints. The
Kemendag and DJBC worker gates remain in place. [Kemendag robots](https://jdih.kemendag.go.id/robots.txt) · [Previously rejected download](https://jdih.kemendag.go.id/peraturan/download/3352/2) · [DJBC terms](https://www.beacukai.go.id/syarat-dan-ketentuan)

Source references preserve separate observations and attachment URLs. Conflicting
known status or effective-date values on a shared document are flagged with
the peer source and URL. An identity mismatch on an already bound URL keeps
both observations and leaves the existing reference attached to its original
document. Identical titles with different identities are review candidates
that remain separate. Missing values do not create conflict flags.
