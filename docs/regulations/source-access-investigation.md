# Task 09.2A — Government source access investigation

Verified on 3 December 2026, Asia/Jakarta. **VERIFIED** identifies a direct
observation, repository behavior, or a statement in official material.
**INFERRED** identifies an explanation or proposed acquisition route supported
by evidence. **UNKNOWN** identifies a question the available evidence leaves
open. Public page observations are point-in-time and client-specific.

## Previous failures and configuration

The local desktop worker uses Node 22.23.4 on macOS arm64, Crawlee 3.18.2
`CheerioCrawler` with a custom `PolicyCrawler` and Node HTTPS transport, and
one in-flight request. The worker declares `TradeRegulationsCrawler/1.0`,
validates TLS, checks robots before page or PDF requests, and stops on access
denials. The default local approved-source list was BPK. A read-only hosted
check found BPK enabled and Kemendag and DJBC disabled, with zero persisted
ingestion runs for these three sources. Dry runs precede any acquisition
writes and do not create hosted run rows.
[Worker runbook](crawler.md) ·
[Transport](../../src/lib/regulations/crawler/transport.ts) ·
[Source gate](../../src/lib/regulations/crawler/operator.ts) ·
[Task 09.2 results](live-verification.md)

| Observation | Exact URL and method | Response and redirect evidence | Execution, outcome and cause |
| --- | --- | --- | --- |
| **VERIFIED** BPK Task 09.2, 2 Dec | **INFERRED** Wire request was `GET https://peraturan.bpk.go.id/robots.txt` from the one-attempt count and the transport's initial robots check. The queued URL was `https://peraturan.bpk.go.id/Search?keywords=Kebijakan+dan+Pengaturan+Ekspor`. | **UNKNOWN** Historical status, headers, response body and redirect were omitted from the log. | **VERIFIED** Local Node/Crawlee dry run reported `source_access_denied` with one attempt and zero candidates. No search request was established. The Task 04 runbook independently records a denial during the robots check. |
| **VERIFIED** BPK traced reproduction, 3 Dec at 17:43:55 WIB | `GET https://peraturan.bpk.go.id/robots.txt` | **VERIFIED** HTTP 403 from Cloudflare with `cf-mitigated: challenge`. No Location header. The transport discarded the non-200 body, so its title and text are **UNKNOWN**. The selected headers are below. | **VERIFIED** TLS and HTTP reached the site's Cloudflare edge. Origin receipt is **UNKNOWN**. The custom robots preflight stopped the worker with `source_access_denied`. The queued search URL produced the event but was never sent. No parsed robots directive caused the skip. |
| **VERIFIED** Kemendag historical listing rejection | Public web research attempted `https://jdih.kemendag.go.id/peraturan`. The wire method is **UNKNOWN** in the retained web evidence. | **VERIFIED** Returned a page titled `Request Rejected`, rather than listing HTML. Status, headers and redirect are **UNKNOWN**. | **VERIFIED** This was a public web research probe, outside Crawlee. **INFERRED** The rejection is consistent with a site security layer. The device, rule and origin receipt are **UNKNOWN**. |
| **VERIFIED** Kemendag historical attachment rejection | Public web research attempted `https://jdih.kemendag.go.id/peraturan/download/3352/2`. The wire method is **UNKNOWN** in the retained web evidence. | **VERIFIED** Ministry request-rejection page, with the observed wording beginning “The requested URL was rejected”. Status, headers and redirect are **UNKNOWN**. | **VERIFIED** No Crawlee error for this probe. **INFERRED** Security rejection is distinct from both robots exclusions and the project's approval gate. Exact filter and origin receipt are **UNKNOWN**. |
| **VERIFIED** Kemendag worker gate, 3 Dec | No outbound method or URL. First configured seed would be `https://jdih.kemendag.go.id/peraturan`. | Status, headers, body and redirect are inapplicable because no connection was attempted. | **VERIFIED** Local dry run returned `source_rejected` / `source_not_enabled_or_approved` before creating Crawlee. The project requires owner clearance given the robots exclusions and historical rejections. |
| **VERIFIED** Bea Cukai worker gate, 3 Dec | No outbound method or URL. First configured seed would be `https://www.beacukai.go.id/peta-situs`. | Status, headers, body and redirect are inapplicable because no connection was attempted. | **VERIFIED** Local dry run returned `source_rejected` / `source_not_enabled_or_approved` before creating Crawlee. The project gate concerns commercial reuse permission. |
| **VERIFIED** Bea Cukai historical search probe | `GET https://www.beacukai.go.id/search?q=ekspor` | HTTP 200 with a body displaying a 404 error. Response headers and redirect are **UNKNOWN**. | **VERIFIED** Anonymous direct GET from the earlier research environment. The public HTTP path responded, while the search produced no results. This is a route or application failure, independent of the adapter gate. |

The BPK reproduction used the existing worker identity, CA trust-store
support with TLS verification on, trace-only instrumentation, and zero
retries. It exited after one outbound request. The transport discards
non-200 response bodies before logging the error. Cloudflare documents
`cf-mitigated: challenge` as the signal for a challenge response. The
historical code alone could indicate HTTP 401, HTTP 403, or a challenge.
The fresh response confirms the challenge for this reproduction and makes
the same explanation for the historical run **INFERRED**.
[Cloudflare response detection](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/)

```http
GET https://peraturan.bpk.go.id/robots.txt
HTTP/1.1 403
date: Thu, 03 Dec 2026 10:43:55 GMT
content-type: text/html; charset=UTF-8
content-length: 5578
server: cloudflare
cf-mitigated: challenge
cf-ray: a641f91ffecefce6-SIN
```

**VERIFIED** A separate direct robots diagnostic returned BPK's real
`robots.txt` just before the worker trace. This shows that the host and file
were publicly reachable by at least one request. The diagnostic and worker
used different HTTP implementations and identities. **UNKNOWN** Which
properties triggered the challenge, whether the same worker would be
challenged on individual content paths, and whether the origin received the
request. DNS, TLS, and local transport failure do not explain the traced
403. No further worker request was made after the challenge.

## Robots files

**VERIFIED** One HTTPS GET per endpoint at about 17:43 WIB used a descriptive
diagnostic user-agent, certificate validation, and no redirects. Header
values below are selected from the actual responses. There were no observed
`Location`, `Retry-After`, or challenge headers in these four 200 responses.

| URL | Status | Selected headers | Body |
| --- | --- | --- | --- |
| [BPK robots](https://peraturan.bpk.go.id/robots.txt) | HTTP/2 200 | `text/plain`, length 177, `server: cloudflare`, `etag: "1dd41043f615131"`, last modified 10 Sep 2026 09:10:39 UTC | Below |
| [Kemendag robots](https://jdih.kemendag.go.id/robots.txt) | HTTP/1.1 200 | `text/plain`, length 732, `etag: "2dc-65ba7e63588f6"`, last modified 17 Sep 2026 06:29:00 UTC | Below |
| [Bea Cukai robots](https://www.beacukai.go.id/robots.txt) | HTTP/1.1 200 | `text/plain;charset=ISO-8859-1`, length 1 | One LF byte, no directives |
| [Bea Cukai attachment-host robots](https://onewebfile.beacukai.go.id/robots.txt) | HTTP/1.1 200 | `text/plain;charset=UTF-8`, length 0 | Empty, no directives |

BPK body

```text
User-agent: *
Disallow: /Admin/
Disallow: /Identity/
Disallow: /Account/
Disallow: /Manage/
Disallow: /health
Disallow: /Error

Sitemap: https://peraturan.bpk.go.id/sitemap.xml
```

Kemendag body

```text
User-agent: *
Disallow: /cms/

Sitemap: https://jdih.kemendag.go.id/sitemap.xml

# Block AI crawlers and scrapers
User-agent: GPTBot
Disallow: /

User-agent: ChatGPT-User
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Claude-Web
Disallow: /

User-agent: Anthropic-ai
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Cohere-ai
Disallow: /

User-agent: Diffbot
Disallow: /

User-agent: FacebookBot
Disallow: /

User-agent: Meta-ExternalAgent
Disallow: /

User-agent: Amazonbot
Disallow: /

User-agent: Omegabot
Disallow: /

User-agent: ImagesiftBot
Disallow: /

User-agent: img2dataset
Disallow: /
```

**VERIFIED** None of the files includes a `Crawl-delay` directive. BPK's
wildcard rules leave search, details, public HTML, and PDF downloads outside
the listed exclusions. Kemendag's wildcard rule excludes `/cms/`, leaving the
public listing and detail paths and `/peraturan/download/`, `/peraturan/stream/`
and `/pdf/` outside that group’s exclusion. The named groups exclude all
paths, including guidance and attachments. The project worker name is not
listed. **INFERRED** The comment and exclusions indicate opposition to
some forms of AI crawling. Whether the ministry permits this project's
specific acquisition and reuse is **UNKNOWN**. Bea Cukai's blank files
supply no exclusion for search, guidance or its file host. Website terms
still apply. An unreadable robots file leaves the site's directives unknown.
The worker suspends in that situation.

## Public routes and acquisition options

### BPK

- **VERIFIED** The official homepage offers category browsing and search.
  The [public listing](https://peraturan.bpk.go.id/Jenis/2) and
  [Permendag 23/2023 detail](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023)
  publish regulatory metadata and five amendment links. The detail advertises
  [the official PDF](https://peraturan.bpk.go.id/Download/317197/no-23-tahun-2023.pdf).
  The web evidence tool did not retrieve bytes for that file in this
  investigation, so current reachability under the worker remains **UNKNOWN**.
  [BPK homepage and contact](https://peraturan.bpk.go.id/)
- **VERIFIED** Task 02 direct GETs reached public search and distinct
  pagination results, the advertised XML sitemap and child indexes, and two
  regulatory PDFs. The current challenge stopped the worker before these
  routes. The earlier programmatic path is historical evidence only.
  [Search](https://peraturan.bpk.go.id/Search?keywords=Ekspor) ·
  [Search page two](https://peraturan.bpk.go.id/Search?keywords=Ekspor&p=2) ·
  [XML index](https://peraturan.bpk.go.id/sitemap.xml) ·
  [Prior HTTP and PDF results](source-research.md#1-database-peraturan-bpk)
- **UNKNOWN** A documented public or registered developer API for this
  legislation service, a third-party JDIHN feed, an open-data corpus export,
  a bulk PDF service, and any agreed rate or access arrangement. The sitemap
  publishes URLs, rather than document packages. Public abstracts and
  metadata should be treated separately from regulation text for reuse.
- **INFERRED next action** Ask the JDIH BPK secretariat or PPID to confirm the
  supported programmatic path and acceptable rate. Include the timestamp,
  worker identifier, exact robots URL and Cloudflare Ray ID so the operator
  can diagnose the rejection. Ask whether BPK can supply a regulation manifest
  and official PDF links if the crawler path is unavailable. Resume with a
  bounded run only after BPK confirms an approved path.
  [JDIH contact](https://peraturan.bpk.go.id/#) ·
  [BPK information-request standard](https://www.bpk.go.id/assets/files/storage/2024/12/file_storage_1733194620.pdf#page=20)

### JDIH Kemendag

- **VERIFIED** The ministry describes its portal as open access for legal
  documents. Public indexed material includes regulations, translations,
  monographs and legal articles. An indexed fourth-amendment PDF and
  other ministry PDFs establish publication, while direct worker
  compatibility and permission remain **UNKNOWN**. The robots file
  advertises an XML sitemap. Its contents were not fetched for this audit.
  [Portal description](https://jdih.kemendag.go.id/pages/tentang-aplikasi-jdih) ·
  [Portal and contact](https://jdih.kemendag.go.id/) ·
  [Indexed amendment PDF](https://jdih.kemendag.go.id/peraturan/download/3312/2#page=20)
- **VERIFIED** Satu Data Perdagangan publishes statistical data, releases
  and dashboards. HERO offers support and information requests.
  **UNKNOWN** A documented third-party JDIH developer API, an authorized
  Kemendag JDIHN feed, a complete bulk legal dataset, or a redistribution
  arrangement. The observed extensionless file and preview links are
  website routes. [Satu Data Perdagangan](https://satudata.kemendag.go.id/) ·
  [HERO help centre](https://hero.kemendag.go.id/)
- **INFERRED next action** Ask `jdih@kemendag.go.id` or file a HERO ticket
  requesting a documented feed, supported document distribution, or written
  clearance for the named crawler, paths, and rate. Specify legislation,
  amendments and annexes, and separately describe storage, extraction,
  indexing and commercial display. A PPID request can ask for a bounded
  package if no supported feed exists. Confirm reuse conditions with the
  source owner before enabling the adapter.
  [Ministry contact](https://jdih.kemendag.go.id/portal) ·
  [PPID procedure](https://ppid.kemendag.go.id/standar-layanan/prosedur-permohonan/permohonan-informasi)

### Bea Cukai

- **VERIFIED** The HTML site map, export procedures, FAQs, and customs-law
  landing page are publicly viewable. Task 02 anonymous GETs reached
  guidance and an agency-hosted extensionless official customs PDF
  (HTTP 200, `application/pdf`, 1,497,391 bytes). The earlier
  `/sitemap.xml` returned HTTP 200 with `null` rather than XML. A
  working XML sitemap and current attachment availability beyond those
  observations are **UNKNOWN**. [HTML site map](https://www.beacukai.go.id/peta-situs) ·
  [Export guidance](https://www.beacukai.go.id/tata-laksana-ekspor) ·
  [FAQ](https://www.beacukai.go.id/faq-tatalaksana-ekspor) ·
  [Customs law](https://www.beacukai.go.id/undang-undang-pabean) ·
  [Earlier PDF](https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90)
- **VERIFIED** The site's June 2025 terms state that commercial use of site
  material requires the operator's permission. The site contains distinct
  classes of material, including enacted legislation, official PDF copies,
  editorial articles, explanatory procedures, FAQs and site graphics.
  A signed legal instrument or its enacted annex is a different reuse
  question from a government infographic, an annotated copy, a third-party
  attachment or a web FAQ. The agency's position on automated extraction
  of the text from its own legal PDF copies is **UNKNOWN**.
  [Terms](https://www.beacukai.go.id/syarat-dan-ketentuan) ·
  [Disclaimer](https://www.beacukai.go.id/disclaimer)
- **VERIFIED** CEISA has a documented onboarding route for authorized
  customs-service integrations and describes NIB/registration requirements.
  Its documented purpose is operational customs exchange. DJBC's PPID site
  provides requests for public information and published statistical
  information. **UNKNOWN** A regulatory-corpus API, supported JDIHN
  distribution for this project, or a bulk PDF download service.
  [CEISA developer portal](https://openapi.beacukai.go.id/) ·
  [Customs registration](https://www.beacukai.go.id/registrasi-kepabeanan) ·
  [DJBC public information requests](https://www.beacukai.go.id/permintaan-informasi)
- **INFERRED next action** Ask DJBC or its PPID for written permission
  covering the specific guidance, FAQ excerpts, downloads, processing and
  commercial display the project needs. Ask separately for an authorized
  route to official legal texts and annexes. Keep the production gate until
  the approved scope is clear.

## Shared API and bulk-data feasibility

**VERIFIED** BPHN documents a scheduled member-hosted ILDIS JSON feed
pulled by JDIHN, with fields for enactment date, promulgation date,
regulation number and detail links. The example's download fields are
placeholders. Official BPHN material also describes member API integration
and 2026 interoperability work. The development portal's terms state that
commercial use or redistribution requires official permission.
**UNKNOWN** Which of these three institutions exposes an appropriate
production feed, whether an external commercial client qualifies, whether
PDFs and change history are included, and what terms, quotas or fees apply.
Ask BPHN and each owner for a published interface and permission.
[ILDIS synchronization guide](https://ildis.bphn.go.id/v4/integrasi/jdihn/) ·
[BPHN integration update](https://bphn.go.id/berita-utama/bphn-perkuat-interoperabilitas-jdihn-untuk-dukung-perumusan-kebijakan-berbasis-data) ·
[JDIHN development-portal terms and contact](https://dev-jdihn.bphn.go.id/prasyarat)

**VERIFIED** Satu Data Indonesia is a public government data catalogue.
The searches for the three institutions did not establish an equivalent
regulatory corpus with full text, annexes and a usable update mechanism.
Availability of such a dataset is **UNKNOWN**. An information request or
sharing arrangement can ask for a curated release of gazetted PDFs and
machine-readable metadata. Approval, availability and cadence are **UNKNOWN**.
[National open data catalogue](https://data.go.id/)

## Copyright and reuse

**VERIFIED** UU 28/2014 Pasal 42(b) excludes laws and regulations from
copyright protection. For authentic enacted text, commercial use does not
introduce copyright in the legislation under that exclusion. Verify whether
an annex forms part of the enacted instrument. A separately authored
translation, summary, annotation, compilation, FAQ, article, illustration
or graphic requires its own analysis. Other provisions such as Pasal 43
have distinct conditions. Public availability alone leaves permission for
commercial reuse of those materials **UNKNOWN**.
[BPK official registry](https://peraturan.bpk.go.id/Details/38690) ·
[WIPO Lex law text](https://www.wipo.int/wipolex/ar/legislation/details/15600)

**VERIFIED** The observed access controls and site terms govern a separate
question from whether copyright subsists in enacted text. Pasal 42 excludes
the cited works from copyright protection and does not confer crawler
access or authority to bypass a challenge. **UNKNOWN** How the sites'
specific terms apply to commercial collection of faithfully reproduced
legislation, mixed-content PDFs, specific annexes, original file
redistribution, and reuse of a curated metadata collection. Administrator
or Indonesian legal review should resolve those questions before
production acquisition. [Bea Cukai terms](https://www.beacukai.go.id/syarat-dan-ketentuan) ·
[JDIHN development-portal terms](https://dev-jdihn.bphn.go.id/prasyarat)

## Source access matrix

| Dimension | BPK | JDIH Kemendag | Bea Cukai |
| --- | --- | --- | --- |
| Public browser-accessible content | **VERIFIED** Public homepage, listing, detail and linked amendments in public page evidence. | **VERIFIED** Public portal and indexed issuer records. Some requests returned rejections. | **VERIFIED** Public site map, guidance, FAQ and law landing page. |
| Programmatic HTTP | **VERIFIED** Task 02 anonymous GETs succeeded. Current worker robots GET challenged. | **VERIFIED** Robots GET succeeded. Historical listing/file requests returned rejection HTML. | **VERIFIED** Prior anonymous guidance and PDF GETs succeeded. |
| PDF reachability | **VERIFIED** Earlier PMK and amendment PDFs downloaded. **UNKNOWN** Current link reachability from worker. | **VERIFIED** Ministry PDF URLs are indexed. **UNKNOWN** Authorized automated retrieval. | **VERIFIED** Prior official customs-law PDF received on attachment host. |
| Robots and sitemap | **VERIFIED** Public path rules and advertised XML. Worker challenged on robots fetch. | **VERIFIED** Wildcard `/cms/` rule, named full-site exclusions and advertised XML. | **VERIFIED** Blank main and file-host robots. HTML sitemap works. **UNKNOWN** Working XML feed. |
| Explicit automation restrictions | **VERIFIED** Cloudflare challenge on worker robots request. **UNKNOWN** General automation policy or exact trigger. | **VERIFIED** Named automation exclusions. **UNKNOWN** Scope for this worker. | **UNKNOWN** Explicit automation-specific policy. **VERIFIED** Project gate on reuse. |
| Commercial reuse restrictions | **UNKNOWN** Express BPK permission for collection or editorial reuse. | **UNKNOWN** Express commercial reuse permission for JDIH editorial material. | **VERIFIED** Website material generally requires operator permission for commercial use. **UNKNOWN** Application to lawful copies of enacted texts. |
| Legislation | **VERIFIED** Broad registry with metadata, legal status and instruments. | **VERIFIED** Issued trade regulations and amendments. | **VERIFIED** Customs law and public regulatory references. |
| Editorial material | **VERIFIED** Metadata, abstracts and tutorials. | **VERIFIED** Articles, monographs and explainers. | **VERIFIED** Procedures, FAQs, news and graphics. |
| Official API and open data | **UNKNOWN** Public or registered regulatory API, dedicated corpus dataset and member feed for external reuse. | **VERIFIED** Satu Data for statistics. **UNKNOWN** Regulatory API or authorized corpus feed. | **VERIFIED** Registered CEISA for operational use and published statistics. **UNKNOWN** Regulatory API or corpus feed. |
| Bulk downloads | **UNKNOWN** Official bulk package. **VERIFIED** URL-only sitemap. | **UNKNOWN** Official bulk package or verified feed. | **UNKNOWN** Official bulk package. |
| Required permissions | **INFERRED** Confirm supported crawler access, rate and any reuse conditions with BPK. | **INFERRED** Request explicit authorization for this crawler or a supported feed, and intended reuse. | **VERIFIED** Commercial use of site material requires operator permission. **INFERRED** Request a scoped grant for guidance and separate confirmation for PDF access. |
| Acquisition recommendation | **INFERRED** Bounded discovery on an operator-approved path or a provided manifest. | **INFERRED** Prefer an approved feed or a curated package through JDIH, HERO or PPID. | **INFERRED** Prefer operator-supplied legal PDFs and separately cleared guidance. |
| Remaining blocker | **VERIFIED** Worker challenge halted discovery. **UNKNOWN** Exact rule and approved path. | **VERIFIED** Internal gate remains. **UNKNOWN** Owner-approved channel. | **VERIFIED** Internal gate remains. **UNKNOWN** Permission for intended content and use. |

The recommended actions require confirmation from the source owners or legal
review. This investigation used read-only probes and did not change source
configuration, ingest a corpus, or alter Supabase or Pinecone infrastructure.
