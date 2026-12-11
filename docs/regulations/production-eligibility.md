# Regulatory production eligibility

On 11 December 2026 the operator approved scoped reuse of reviewed official enacted Ditjen PP texts. The earlier development-only decision excluded the entire source. The [publisher](../../src/lib/regulations/vectors/store.ts) and [database migration](../../supabase/migrations/20261211054858_reviewed_ditjen_legislation.sql) now require an exact reviewed active extraction and explicit publication for each Ditjen PP document. The ordinary [crawler](../../src/lib/regulations/crawler/operator.ts) remains disabled.

## Source-use decision

The operator decision covers private retention of the existing official PDF, server-side search and embeddings, grounded answer generation, and cited excerpts of enacted text and verified annex rows in the public product, including potential commercial use. Article 42(b) of UU 28/2014 excludes legislation from copyright. Article 5 of UU 14/2008 requires using public information in accordance with the law and identifying its source. Cite the official issuer or registry, instrument and location. This is the project's internal decision. The reviewed sources supplied no express authorization from Ditjen PP and disclosed no applicable prohibition on this scoped use of the existing enacted texts. [UU 28/2014](https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf#page=20), [UU 14/2008](https://peraturan.bpk.go.id/Download/28425/UU%20Nomor%2014%20Tahun%202008.pdf#page=5).

The decision excludes website summaries, editorial material, FAQs, graphics, unofficial translations, drafts, unverified annex rows and redistribution of private originals. Issuer links corroborate the Ditjen PP originals. Separate terms apply to acquiring or reusing material from other portals. The site's robots directive does not settle authorization for recurring automated collection. Resolve any applicable terms or access restrictions before using affected material or enabling recurring collection. [Ditjen PP robots](https://peraturan.go.id/robots.txt), [Kemenkeu terms](https://jdih.kemenkeu.go.id/prasyarat), [Bea Cukai terms](https://www.beacukai.go.id/syarat-dan-ketentuan).

## Reviewed existing corpus

Hosted development had 76 indexed Ditjen PP documents and 2,837 chunks. All indexed versions had a successful, warning-free legislative PDF extraction. Three exact extractions passed individual source review. The review included the stored PDF fingerprint, official instrument identity and the accepted extraction scope.

| Instrument | Reviewed extraction | Approved scope |
| --- | --- | --- |
| [PMK 155/PMK.04/2022](https://jdih.kemenkeu.go.id/dok/155-pmk-04-2022/overview) | `5bdf7294-3ea0-4e6b-98ef-ae586918001c` | 77 chunks on pp. 1–27, including export declarations and supporting documents. Pages 28–30 remain omitted. |
| [PMK 68/2025](https://jdih.kemenkeu.go.id/dok/pmk-68-tahun-2025/overview) | `cff0e789-97c5-47c3-b47d-ebb33d59d5cf` | 19 chunks, including 11 verified tariff rows on pp. 9–10. Remaining annex rows stay omitted. The signed original and gazette corroborate enactment. Shipment-specific reference prices require the applicable determination. |
| [Perbarantin 5/2025](https://jdih.karantinaindonesia.go.id/document/e1d83267-0657-4121-936c-8e237477dbd0/detail) | `b72a7e34-3491-4d07-bc74-8927499a2b35` | 12 chunks, including seven individually verified export tariff rows. The rest of the annex remains omitted. Check applicable implementation dates, classification and exceptions before using it for a shipment. |

The remaining 73 indexed documents need individual review. Permendag 16/2026 remains quarantined pending an authoritative enacted original. Review the natural rubber base regulation and its amendment together. An alternate source is needed only if an existing original fails provenance or source-use review. For an alternate copy, record its official receipt and verify content, page locators, SHA-256 and the existing embedding configuration before reusing vectors.

For each additional release, the operator checks the stored receipt, fingerprint, current active extraction, legal validity and any accepted annex rows before setting `production_reviewed_extraction_id` on the exact source reference. The extraction review does not carry over to a different extraction. Run the [operator preflight](vectors.md#publish-approved-vectors) before copying the existing development vectors. Withdraw an affected production publication and clear its source review if approval is revoked. Source review alone leaves the production publication table empty.
