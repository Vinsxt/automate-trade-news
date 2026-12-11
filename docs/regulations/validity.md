# Regulatory validity and amendments

The regulation operator records a status observation for each successfully
parsed official detail page. Observations keep the original labels, their
source reference and observation time, and separately parsed legal and
publication dates. Publication and update dates can differ by source.
First discovery, last page check, and last successful status verification
are independent. A failed or missing page can advance the check timestamp
without changing legal status.

## Inspect the evidence

```sh
npm run inspect:regulations -- --document <document-uuid>
npm run inspect:regulations -- --query "perizinan berusaha"
npm run inspect:regulations -- --query "perizinan berusaha" --historical --as-of 2023-07-13
```

Set `REGULATION_STATUS_FRESHNESS_DAYS` or pass `--freshness-days` to change the
30-day default. Status freshness uses the Jakarta calendar. The same
threshold is configurable on the server-side retrieval function. A stale
record remains available with its source URL, last checked date, last
verified date, and a warning.

`searchRegulationEvidence` returns usable current-law evidence, advisory or
uncertain evidence for review, and explicitly requested historical results.
It expands official amendment links in both directions and can fetch a
linked article when the wording has changed. It withholds confirmed
repealed, expired, future-effective, and explicitly replaced provisions
from current-law matches. Historical results preserve point-in-time
uncertainty when an official status observation lacks a known legal date.
Guidance can be used as procedural context and is flagged when it cites
confirmed noncurrent or explicitly changed legislation.

## Scope and conflicts

A status of `Berlaku` is an official status observation. It may coexist
with several amendments. Labels such as `Diubah` and general `Tidak
Berlaku` are recorded with their wording. A general inactive label does
not establish the reason. Validity uses explicit dates and relationship
evidence. HTTP responses do not supply legal status. Missing dates remain
unknown. A disagreement about a legal date retains both citations and
leaves the resolved value empty.

Unresolved forward and reverse references are kept with their original
identifiers. The resolver binds them as matching documents enter the
corpus. An ambiguous identifier remains unresolved. The crawler retains
older linked legislation under the existing source and access rules.
Listing results prioritize newer labeled years and retain older candidates.

The extraction worker records recognized operations with PDF page references
in the extraction quality report. Reprocess an already extracted original
with `npm run extract:regulations -- --version <version-uuid>` to collect this
evidence. A qualified repeal or paragraph-level amendment can require more
precise scope than the chunk citation provides. In that case the resolver
holds the affected chunk for review. Explicit whole-article or whole-annex
replacements take precedence over the older affected text. Transitional
clauses and the remainder of the parent law are retained.

## Verified seed case

| Evidence | Finding |
| --- | --- |
| [JDIH BPK base record](https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023) | Lists five formal amendments, Permendag 11/2024, 21/2024, 9/2025, 5/2026, and 12/2026. |
| [Signed Permendag 23/2023, Pasal 53–54](https://peraturan.bpk.go.id/Download/317197/no-23-tahun-2023.pdf#page=45) | Sets commencement seven working days after promulgation and repeals Permendag 19/2021 from commencement. |
| [Kemendag publication, p. 48](https://pusdiklat.kemendag.go.id/storage/publikasi/OKA3EDIY17cShdMCc5HNJLpHZm1p1PNzpciLdirD.pdf#page=48) | Reports commencement on 19 July 2023. BPK reports 10 July 2023. The resolver flags the date conflict. |
| [Permendag 5/2026](https://peraturan.bpk.go.id/Details/347106/permendag-no-5-tahun-2026) and [Kemendag announcement](https://www.kemendag.go.id/berita/siaran-pers/kemendag-terbitkan-permendag-5-dan-6-tahun-2026-pangkas-hambatan-dan-perizinan-ekspor) | The fourth amendment was promulgated on 26 March 2026 and became effective on 1 April 2026. |
| [Permendag 12/2026](https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026) and [Kemendag announcement](https://www.kemendag.go.id/berita/siaran-pers/perkuat-pengendalian-ekspor-demi-kepentingan-nasional-kemendag-terbitkan-permendag-12-tahun-2026) | The fifth amendment took effect on 29 April 2026. The preserved signed PDF identifies inserted Pasal 51B–51C and changes to Lampiran I, IV, and V. |
| [Permendag 15/2026](https://peraturan.bpk.go.id/Details/351348/permendag-no-15-tahun-2026) | The additional coal measure took effect on 1 June 2026. The repeal concerns the coal provisions in Pasal 52C and Lampiran I. |

The issuer lists Permendag 31/2026 as the sixth amendment to Permendag
23/2023. The Task 13 Ditjen PP search returned no candidate for that amendment.
The coverage label describes the official sources available to the current
search. See the [Task 13 coverage review](corpus-expansion.md) for the incorporated
amendments and the remaining gaps. [Kemendag amendment index](https://jdih.kemendag.go.id/simplifikasi/detail/2026/mengubah)
