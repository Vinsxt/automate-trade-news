# Task 09.2B — Alternative regulatory source feasibility

Measured 3 December 2026, Asia/Jakarta. **Recommended primary candidate**
is the Ditjen PP national regulation registry. **Recommended secondary
candidate** is JDIH Kementerian Keuangan for customs, export duty, and export
proceeds. Both recommendations are conditional on source-access review.

The Ditjen PP test reused the repository's Crawlee, HTTPS and PDF validation
code with a temporary read-only parser. A source-specific adapter would be
needed after approval. The results support reusing the current architecture.
Kemenkeu was assessed from public government documentation and indexed
official records. Its local robots preflight timed out and its commercial
reuse terms require source-owner review.

## Access and source comparison

| Check | Ditjen PP `peraturan.go.id` | JDIH Kemenkeu |
| --- | --- | --- |
| Public access | Anonymous homepage, search, details and a sample gazette PDF returned HTTP 200. | Official homepage, regulation listing, detail pages and PDF evidence are publicly viewable. The ministry describes free public dissemination. Availability from the worker remains unverified. |
| Robots and crawl policy | Live HTTP 200. Wildcard and Googlebot groups have empty `Disallow` values. No crawl-delay or ban on the tested public paths was found. No explicit automation allowance, stable rate limit, or bulk permission was found in the reviewed public pages. | Publicly rendered robots content advertises a wildcard allow with exclusions for `/api/auth`, `/api/health` and `/pdfjs`. No crawl-delay is listed. Local TLS preflight timed out with no HTTP response. The worker requires a successful check from its own environment. |
| Terms and commercial reuse | The official homepage, search, sample details and agency directory were reviewed. No registry-specific terms or published commercial/editorial reuse policy was found. Obtain owner confirmation of the proposed recurring automated use and scope. | The published terms reserve termination for unauthorized or harmful access and require Biro Hukum permission for commercial use of site materials. The FAQ's free public reading and copying statement establishes public service access. Commercial crawler and reuse scope still requires confirmation. |
| Lists and search | Category listings such as `/permen` and `/pp`. Public HTML form sends GET `/cariglobal` with `PeraturanSearch[idglobal]`. Advanced GET `/cari` exposes title, number, year, type, issuer and status fields. Basic search was exercised. Advanced filtering semantics were not tested. | The public [ministerial regulation listing](https://jdih.kemenkeu.go.id/search?bentuk=Peraturan+Menteri&order=desc&teu=Kementerian+Keuangan) renders results. Official instructions cover keyword and instrument identifier queries and filters for type, status, issuer, subject, number and year. |
| Pagination | Verified the emitted `li.next` link. Search term persisted, `page=2` changed, and the second page supplied different results. | Public result view advertised 4,701 matches and displayed a subset. The page-two mechanism remains unverified. No internal endpoints were probed. |
| Details and PDFs | Static HTML `/id/…` with labelled tables and same-host PDF anchors under `/files/…`. Examples include literal `+` in filenames. Sixteen detail pages emitted sixteen distinct PDF URLs. One discovered PDF passed byte and parser checks. | Public `/dok/…` records, with overview and files views. Individual official files are published under `/api/download/…`. Distinguish labelled full text from abstracts, editorial summaries and consolidations. |
| Legal metadata and relationships | Sampled rows had issuer, number, year, enactment date, promulgation date, gazette number when present, and reported status. Explicit effective-date fields were not observed in the sampled rows. Relationship blocks cover amendment, repeal and legal basis. Some reverse links are missing. | Overview includes enactment, promulgation and effective-date fields, gazette source and issuer. Document history supplies directed edges, dates and sometimes article locators. Related-product suggestions can include topically similar but unrelated instruments. Treat an open interval ending at repeal as a date range. |
| APIs and bulk distribution | No documented third-party regulation API or downloadable bulk package verified. The advertised XML sitemap returned HTTP 500 and is unsuitable as the initial discovery path. | No documented third-party corpus API or bulk package verified. Public PDF delivery URLs do not establish a documented integration API. Kemenkeu confirms JDIHN integration, and the advertised sitemap remains unverified. |

Sources for the comparison. [Ditjen PP registry](https://peraturan.go.id/) ·
[Ditjen PP search](https://peraturan.go.id/cariglobal) ·
[Ditjen PP agency portal](https://djpp.kemenkum.go.id/) ·
[Kemenkeu terms](https://jdih.kemenkeu.go.id/prasyarat) ·
[Kemenkeu search instructions](https://jdih.kemenkeu.go.id/bantuan) ·
[Kemenkeu FAQ](https://jdih.kemenkeu.go.id/faq) ·
[Kemenkeu document files](https://jdih.kemenkeu.go.id/dok/155-pmk-04-2022/files)

## Actual HTTP evidence

These observations used anonymous GETs with TLS validation, the declared
`TradeRegulationsCrawler/1.0` identity, no challenge handling, and no retries
after a restriction. Crawlee used the existing Node HTTPS transport.
The table separates direct network evidence from public web evidence.

| Probe | Observed result |
| --- | --- |
| [Ditjen PP robots](https://peraturan.go.id/robots.txt) | HTTP/1.1 **200**, `text/plain`, 226 bytes, ETag `"e2-5fe4f805cf340"`, Last-Modified 17 June 2023 08:58:13 UTC. No redirect observed. Also returned 200 on the worker's own preflight. |
| [Ditjen PP homepage](https://peraturan.go.id/) and [search HTML](https://peraturan.go.id/cariglobal) | HTTP/1.1 **200**, `text/html; charset=UTF-8`, 74,928 and 51,201 bytes respectively. No redirect observed. |
| [Ditjen PP sitemap](https://peraturan.go.id/sitemap.xml) | HTTP/1.1 **500**, `application/xml; charset=UTF-8`, 464 bytes. XML reported a PHP memory-limit failure. One probe only. |
| [Ditjen PP search page one](https://peraturan.go.id/cariglobal?PeraturanSearch%5Bidglobal%5D=ekspor) and [page two](https://peraturan.go.id/cariglobal?PeraturanSearch%5Bidglobal%5D=ekspor&page=2) | Worker received HTTP/1.1 **200** for both, `text/html; charset=UTF-8`, at 17:55:57 and 17:55:58 WIB as reported by server timestamps. |
| [Ditjen PP discovered PDF sample](https://peraturan.go.id/files/permenkeu-no-68+-tahun-2025.pdf) | HTTP/1.1 **200**, `application/pdf`, 1,798,470 bytes, 14 pages. Signature, EOF and PDF.js checks passed. SHA-256 `8ce0423fc9fc0b00d50ec713f64f2c7b4fc8fbbbc1f7cbc133d9e230d9da73d0`. No redirect observed. |
| [Kemenkeu robots](https://jdih.kemenkeu.go.id/robots.txt) | Local curl exit 28, SSL connection timeout, 0 bytes and no HTTP status, headers or redirect. The public web evidence separately rendered the robots directives below. The transport failure leaves the local access outcome unknown. |

Ditjen PP publishes empty `Disallow` directives for `Googlebot`,
`googlebot-image`, `googlebot-mobile` and `*`, and advertises
`https://peraturan.go.id/sitemap.xml`. The Kemenkeu public robots text reads
`User-Agent: *`, `Allow: /`, `Disallow: /api/auth`,
`Disallow: /api/health`, `Disallow: /pdfjs`, and advertises
`https://jdih.kemenkeu.go.id/sitemap.xml`.
[Ditjen PP robots](https://peraturan.go.id/robots.txt) ·
[Kemenkeu robots](https://jdih.kemenkeu.go.id/robots.txt)

## Bounded Crawlee discovery

The Ditjen PP run started from the public search form's `ekspor` query.
It used Crawlee 3.18.2 `CheerioCrawler`, the existing policy transport and
in-memory queue, one in-flight request, a configured 2.1-second delay,
zero retries, a 20-request ceiling, and a 16-candidate ceiling. The
temporary parser selected at most six relevant detail links per page and
read only the first emitted next-page link. It read document PDF anchors
and followed bounded explicit relationship links.

- **19 outbound requests** covered one robots file, two search pages,
  twelve direct search-result detail pages and four related details.
  All returned HTTP 200. Zero crawler failures. The run stopped at the
  document ceiling with five queued jobs remaining.
- Each search page exposed 20 result links, including 17 matching the
  provisional export-title filter. The twelve selected URLs across the
  two pages were distinct.
- The parser found **16 official detail pages, 16 official PDF URLs and
  27 raw relationship links**. The four related details reached via
  links were PMK 38/2024, Permendag 26/2024, Permendag 8/2023 and PMK 96/2023.
  Related status and topic were reviewed before inclusion as candidates.
- A separate two-request sample check fetched robots and one discovered
  PDF into memory through the existing downloader. The PMK 68/2025 gazette
  PDF contains the enacted title and signing and promulgation text. The
  registry's HTML title still includes the word `Rancangan`. Kemenkeu's
  record shows the enacted title and dates. This is a concrete reason to
  confirm draft-labelled results against the gazette or issuing authority.
  [PMK 68/2025 issuer record](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025)
- Kemenkeu discovery was deferred after the local robots timeout and review
  of its commercial use terms. No crawler requests to its listing, details
  or PDFs were made during the discovery test.

## Candidate export regulations

A verified URL means the official detail response was read directly or
through documented public page evidence. A PDF-link check verifies the
published URL. The byte check was limited to the indicated sample and the
earlier PP 2/2026 smoke test. Source status labels are observations and
require provision-level review before current-law use.

| Instrument | Why it matters | Official detail | Official PDF |
| --- | --- | --- | --- |
| PP 2/2026 | Export proceeds, second amendment and prior live smoke document | [Ditjen PP](https://peraturan.go.id/id/pp-no-2-tahun-2026) | [PDF link](https://peraturan.go.id/files/pp-no-2-tahun-2026.pdf) |
| PP 21/2026 | Export proceeds, third amendment | [Ditjen PP](https://peraturan.go.id/id/pp-no-21-tahun-2026) | [PDF link](https://peraturan.go.id/files/pp-no-21-tahun-2026.pdf) |
| PP 24/2026 | Strategic natural-resource export governance | [Ditjen PP](https://peraturan.go.id/id/pp-no-24-tahun-2026) | [PDF link](https://peraturan.go.id/files/pp-no-24-tahun-2026.pdf) |
| PMK 51/2026 | Customs transit of import or export goods | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-51--tahun-2026) | [PDF link](https://peraturan.go.id/files/permenkeu-no-51+-tahun-2026.pdf) |
| Permendag 16/2026 | Palm oil export policy | [Ditjen PP](https://peraturan.go.id/id/permendag-no-16-tahun-2026) | [PDF link](https://peraturan.go.id/files/permendag-no-16-tahun-2026.pdf) |
| Permendag 15/2026 | Coal export policy | [Ditjen PP](https://peraturan.go.id/id/permendag-no-15-tahun-2026) | [PDF link](https://peraturan.go.id/files/permendag-no-15-tahun-2026.pdf) |
| PMK 68/2025 | Export duty goods and rates amendment, verified gazette bytes | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-68--tahun-2025) | [PDF link](https://peraturan.go.id/files/permenkeu-no-68+-tahun-2025.pdf) |
| Permendag 2/2025 | Palm derivative export amendment | [Ditjen PP](https://peraturan.go.id/id/permendag-no-2-tahun-2025) | [PDF link](https://peraturan.go.id/files/permendag-no-2-tahun-2025.pdf) |
| Permendag 10/2025 | Mining export benchmark amendments | [Ditjen PP](https://peraturan.go.id/id/permendag-no-10-tahun-2025) | [PDF link](https://peraturan.go.id/files/permendag-no-10-tahun-2025.pdf) |
| PMK 4/2025 | Customs rules for export parcels, second amendment | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-4--tahun-2025) | [PDF link](https://peraturan.go.id/files/permenkeu-no-4+-tahun-2025.pdf) |
| PMK 80/2025 | Gold export duties, enacted title cross-checked with Kemenkeu | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-80--tahun-2025) | [PDF link](https://peraturan.go.id/files/permenkeu-no-80+-tahun-2025.pdf) |
| Permendag 35/2025 | Agriculture and forestry export benchmarks | [Ditjen PP](https://peraturan.go.id/id/permendag-no-35-tahun-2025) | [PDF link](https://peraturan.go.id/files/permendag-no-35-tahun-2025.pdf) |
| PMK 38/2024 | Base export duty tariff instrument | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-38--tahun-2024) | [PDF link](https://peraturan.go.id/files/permenkeu-no-38+-tahun-2024.pdf) |
| Permendag 26/2024 | Base palm derivative export rules | [Ditjen PP](https://peraturan.go.id/id/permendag-no-26-tahun-2024) | [PDF link](https://peraturan.go.id/files/permendag-no-26-tahun-2024.pdf) |
| Permendag 8/2023 | Historical mining export benchmarks, registry reports revoked | [Ditjen PP](https://peraturan.go.id/id/permendag-no-8-tahun-2023) | [PDF link](https://peraturan.go.id/files/bn146-2023.pdf) |
| PMK 96/2023 | Base customs, excise and tax rules for parcels | [Ditjen PP](https://peraturan.go.id/id/permenkeu-no-96-tahun-2023) | [PDF link](https://peraturan.go.id/files/permenkeu-no-96-tahun-2023.pdf) |
| Permendag 23/2023 | Base export policy and licensing | [Ditjen PP](https://peraturan.go.id/id/permendag-no-23-tahun-2023) | [PDF link](https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf) |
| Permendag 5/2026 | Fourth export-policy amendment | [Ditjen PP](https://peraturan.go.id/id/permendag-no-5-tahun-2026) | [PDF link](https://peraturan.go.id/files/Peraturan+Menteri+Perdagangan+5+Tahun+2026.pdf) |
| Permendag 12/2026 | Fifth export-policy amendment | [Ditjen PP](https://peraturan.go.id/id/permendag-no-12-tahun-2026) | [PDF link](https://peraturan.go.id/files/permendag-no-12-tahun-2026.pdf) |
| PMK 155/PMK.04/2022 | Export customs and PEB | [Issuer](https://jdih.kemenkeu.go.id/dok/155-pmk-04-2022) | [Indexed official PDF](https://jdih.kemenkeu.go.id/api/download/ee16c00e-e189-41e3-ab54-3a432ebe7f4c/155~PMK.04~2022.pdf) |
| PMK 106/PMK.04/2022 | Historical export duty collection, issuer records repeal | [Issuer](https://jdih.kemenkeu.go.id/dok/106-pmk-04-2022/view) | [Indexed official PDF](https://jdih.kemenkeu.go.id/api/download/51516b87-ae77-4b24-b730-7cd589d2344b/106_PMK.04_2022Per.pdf) |

### Overlap and source disagreements

Direct Ditjen PP requests for Permendag 23/2023, 5/2026 and 12/2026
returned HTML HTTP 200 (23,430, 23,394 and 23,359 bytes). They match the
instrument identities in the BPK chain and Kemendag's issuer listings.
Their PDF links were extracted from the records. Byte equivalence across
sources and completeness of the amendment chain remain unverified.
For example, the Ditjen PP base 23/2023 detail shows revocation and
implementation links, while BPK also lists the five amendments.
[BPK base record](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) ·
[BPK fifth amendment](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026) ·
[Kemendag fifth amendment](https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-republik-indonesia-nomor-12-tahun-2026-tentang-perubahan-kelima-atas-peraturan-menteri-perdagangan-nomor-23-tahun-2023)

Kemenkeu supplies the issuer copy of BPK's PMK 155/2022 and an older duty
instrument, PMK 106/2022. Its copies of PP 2/2026 and PP 21/2026 give
commencement dates and explicit links to PP 36/2023, absent from the
corresponding Ditjen PP pages in this run. Its PMK 80/2025 record confirms
the enacted gold-duty title and dates, while the Ditjen PP listing
described it as `RPMK`. Retain distinct source references and compare
gazette identity before treating copies as the same version.
[BPK PMK 155/2022](https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022) ·
[Kemenkeu PP 2/2026](https://www.jdih.kemenkeu.go.id/dok/pp-2-tahun-2026/overview) ·
[Kemenkeu PP 21/2026](https://jdih.kemenkeu.go.id/dok/pp-21-tahun-2026/overview) ·
[Kemenkeu PMK 80/2025](https://jdih.kemenkeu.go.id/dok/pmk-80-tahun-2025)

## API feasibility, permission and decision

BPHN documents scheduled member publication of ILDIS JSON metadata for
JDIHN to pull. This does not establish a third-party distribution service.
The official guide's sample download fields are placeholders, and
JDIHN's development portal conditions commercial reuse or redistribution
on official permission. Confirm whether either source owner offers a
supported, licensed metadata and PDF delivery route, including identifiers,
annexes, amendment history, quotas and refresh frequency.
[ILDIS integration guide](https://ildis.bphn.go.id/v4/integrasi/jdihn/) ·
[JDIHN development portal terms](https://dev-jdihn.bphn.go.id/prasyarat)

UU 28/2014 Pasal 42(b) excludes enacted legislation from copyright.
Commercial display of editorial text, site graphics, FAQs, translations or
annotated documents requires a separate rights assessment. The legislative
exclusion does not resolve contractual access terms, automated collection
conditions, or handling of mixed-content copies. Keep the proposed corpus
to gazetted texts and enacted annexes pending administrator or legal
review. [BPK law record](https://peraturan.bpk.go.id/Details/38690) ·
[WIPO Lex law text](https://www.wipo.int/wipolex/en/legislation/details/15600)

1. **Ditjen PP first.** Ask `admin@peraturan.go.id` to confirm periodic
   automated acquisition and intended processing and display, preferred
   rates, and whether a verified manifest is available. After review, reuse
   the existing crawler with an adapter for public search HTML, details,
   PDF selectors and explicit relationships. Include draft-title conflicts
   and missing reverse amendment links in its normalization checks.
2. **Kemenkeu second.** Ask Biro Hukum for written confirmation covering
   recurring robotic access and commercial use of the specified full-text
   regulatory PDFs and metadata. Request a documented feed or authorized
   package where possible. Confirm worker-side robots, listing pagination
   and PDF access before an adapter is enabled.
3. Keep the existing approved sources and prior ingested corpus in place
   through review. Proof of technical crawlability covers the measured
   requests. Production authorization, ongoing access and full corpus
   coverage remain open.

This investigation changed documentation only. The tests used no database,
object storage, vector indexing, or answer generation.
