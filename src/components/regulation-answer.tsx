import { BookOpen, CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import type { researchRegulation } from "@/lib/regulations/answers/research";
type Base = Awaited<ReturnType<typeof researchRegulation>>["answer"];
export type Answer = Omit<Base, "citations"> & {
  citations: (Base["citations"][number] & { localReview?: "reviewed" | "ledger" })[];
  canRetryGeneration?: boolean;
};
const statusLabels: Record<Answer["evidenceStatus"], string> = {
  supported: "Supported by retrieved evidence",
  partial: "Partial evidence",
  insufficient: "Insufficient evidence",
  conflicting: "Conflicting official sources",
  requires_verification: "Verification needed",
};
const legalLabels: Record<string, string> = {
  ACTIVE: "Active",
  REPEALED: "Repealed",
  EXPIRED: "Expired",
  NOT_YET_EFFECTIVE: "Not yet effective",
  UNKNOWN: "Status unknown",
};
const warningLabels: Record<string, string> = {
  conflicting_official_metadata: "Official sources disagree about one or more regulatory details.",
  unresolved_relationship: "Part of the amendment chain is missing from the corpus.",
  status_needs_reverification: "The legal status needs a fresh check.",
  effective_date_unknown: "The effective date could not be established.",
  status_unknown: "The legal status is unknown.",
  provision_scope_requires_review: "Check which part of the provision is affected.",
  transitional_rules_require_review: "Transitional provisions may affect applicability.",
  guidance_cites_changed_law: "The guidance refers to legislation that has changed.",
  relationship_effective_date_unknown: "The effective date of a related change is unknown.",
  source_reports_inapplicable: "The official source reports the provision as inapplicable.",
  destination_country_rules_outside_scope: "Destination-country import rules are outside this corpus.",
  product_specific_evidence_unavailable: "Only general evidence is available for this product and question.",
  verify_national_tariff_line_and_conditions: "Check the exact Indonesian tariff line and any product conditions.",
  incomplete_hs_code: "Enter a complete tariff code to check product-specific evidence.",
  product_context_unresolved: "The product selection could not be confirmed.",
  commodity_evidence_missing: "The corpus lacks verified evidence specific to this commodity.",
  historical_date_unspecified: "No historical date was supplied.",
  semantic_search_unavailable: "The search used keyword matches.",
};

const indonesianWarnings: Record<string, string> = {
  conflicting_official_metadata: "Keterangan dari sumber resmi berbeda.",
  unresolved_relationship: "Riwayat perubahan aturan belum lengkap.",
  status_needs_reverification: "Periksa kembali status hukum terkini.",
  effective_date_unknown: "Tanggal mulai berlaku belum diketahui.",
  status_unknown: "Status hukum belum diketahui.",
  provision_scope_requires_review: "Periksa bagian ketentuan yang terdampak perubahan.",
  transitional_rules_require_review: "Ketentuan peralihan dapat memengaruhi penerapan aturan.",
  guidance_cites_changed_law: "Pedoman mengutip aturan yang sudah berubah.",
  relationship_effective_date_unknown: "Tanggal berlaku perubahan terkait belum diketahui.",
  source_reports_inapplicable: "Menurut sumber resmi ketentuan ini tidak berlaku.",
  destination_country_rules_outside_scope: "Aturan impor negara tujuan perlu diperiksa terpisah.",
  product_specific_evidence_unavailable: "Belum ada bukti khusus untuk produk dan pertanyaan ini.",
  verify_national_tariff_line_and_conditions: "Periksa pos tarif nasional dan syarat produk secara rinci.",
  incomplete_hs_code: "Lengkapi kode tarif untuk memeriksa aturan produk.",
  product_context_unresolved: "Produk belum dapat dipastikan.",
  commodity_evidence_missing: "Belum ada bukti terverifikasi untuk komoditas ini.",
  historical_date_unspecified: "Tanggal acuan belum diberikan.",
  semantic_search_unavailable: "Pencarian hanya menggunakan kata kunci.",
};
const indonesianStatus: Record<string,string> = {
  supported: "Didukung sumber resmi",
  partial: "Bukti sebagian",
  insufficient: "Bukti belum cukup",
  conflicting: "Sumber resmi berbeda",
  requires_verification: "Perlu verifikasi",
};
const legalId: Record<string, string> = {
  ACTIVE: "Berlaku",
  REPEALED: "Dicabut",
  EXPIRED: "Kedaluwarsa",
  NOT_YET_EFFECTIVE: "Belum berlaku",
  UNKNOWN: "Status belum diketahui",
};
const relationships: Record<string, string[]> = {
  amends: ["Amends", "Mengubah"],
  amended_by: ["Amended by", "Diubah oleh"],
  revokes: ["Revokes", "Mencabut"],
  revoked_by: ["Revoked by", "Dicabut oleh"],
  replaces: ["Replaces", "Mengganti"],
  replaced_by: ["Replaced by", "Diganti oleh"],
};
export function statusLabel(result: Answer) {
  const id = result.answerLanguage === "id";
  if (result.clarification) return id ? "Perlu penjelasan tambahan" : "Clarification needed";
  return (id ? indonesianStatus : statusLabels)[result.evidenceStatus];
}
const terms: Record<string, string> = {
  PEB: "Pemberitahuan Ekspor Barang",
  NPE: "Nota Pelayanan Ekspor",
  SKA: "Surat Keterangan Asal",
  PPJK: "Pengusaha Pengurusan Jasa Kepabeanan",
  SNI: "Standar Nasional Indonesia",
  SIR: "Standard Indonesian Rubber",
  NIB: "Nomor Induk Berusaha",
  HS: "Harmonized System",
  PMK: "Peraturan Menteri Keuangan",
  Permendag: "Peraturan Menteri Perdagangan",
};
export function RegulationAnswer({ result: r }: { result: Answer }) {
  const id = r.answerLanguage === "id";
  const t = (english: string, indo: string) => (id ? indo : english);
  const legal = id ? legalId : legalLabels;
  const Icon = r.clarification ? CircleHelp : r.evidenceStatus === "supported" ? CircleCheck : TriangleAlert;
  const warnings = [
    ...new Set(
      r.warnings
        .map((w) =>
          w === "product_specific_evidence_unavailable" && !r.citations.length && !id
            ? "The corpus has no verified evidence for this product and question."
            : (id ? indonesianWarnings : warningLabels)[w],
        )
        .filter(Boolean),
    ),
  ];
  const text = [r.answer, ...r.sections.map((s) => s.content), ...(r.missingInformation ?? [])].join(" ");
  const glossary = Object.entries(terms).filter(([term]) => new RegExp("\\b" + term + "\\b").test(text));
  const groups = new Map<string, Answer["sections"]>();
  for (const section of r.sections)
    if (section.content) groups.set(section.title, [...(groups.get(section.title) ?? []), section]);
  return (
    <section aria-labelledby="regulation-result" lang={id ? "id" : "en"} className="space-y-5 [overflow-wrap:anywhere]">
      <div className="surface space-y-4 p-4 sm:p-6">
        <h2 id="regulation-result" className="section-title flex items-center gap-2">
          <Icon aria-hidden className="size-5 shrink-0 text-brand" />
          {statusLabel(r)}
        </h2>
        <p className="leading-relaxed">{r.answer}</p>
        {Array.from(groups, ([title, sections]) => (
          <div key={title} className="space-y-2 border-t border-line pt-4">
            <h3 className="font-semibold text-brand-strong">{title}</h3>
            {sections.map((s, i) => (
              <p key={i} className="whitespace-pre-line leading-relaxed">
                {s.content}{" "}
                {s.evidenceIds.map((k) => (
                  <a
                    key={k}
                    className="inline-block min-h-7 px-1 font-semibold text-brand-strong underline"
                    href={"#regulation-source-" + k}
                  >
                    [{k}]
                  </a>
                ))}
              </p>
            ))}
          </div>
        ))}
        {!!r.missingInformation?.length && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t("Information still needed", "Informasi yang masih diperlukan")}</h3>
            <ul className="list-disc space-y-1 pl-5">
              {r.missingInformation.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
        {!!warnings.length && (
          <div className="rounded-lg bg-brand-light p-4 text-sm text-brand-strong">
            <h3 className="font-semibold">{t("What to check", "Hal yang perlu diperiksa")}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {!!glossary.length && (
          <p className="text-sm text-secondary">{glossary.map(([term, value]) => term + " — " + value).join(" · ")}</p>
        )}
        <p className="text-sm text-secondary">
          {r.coverage.jurisdiction} ·{" "}
          {r.mode === "historical" ? t("Historical as of", "Riwayat per") : t("Checked for", "Acuan")}{" "}
          <time dateTime={r.asOf}>{r.asOf}</time>
          {r.coverage.latestRelevantVerification && (
            <>
              {" "}
              · {t("Latest verification", "Verifikasi terakhir")}{" "}
              <time dateTime={r.coverage.latestRelevantVerification}>{r.coverage.latestRelevantVerification}</time>
            </>
          )}
        </p>
      </div>
      {!!r.citations.length && (
        <section aria-labelledby="official-sources" className="surface space-y-4 p-4 sm:p-6">
          <h3 id="official-sources" className="section-title flex items-center gap-2">
            <BookOpen aria-hidden className="size-5 shrink-0 text-brand" />
            {t("Official sources", "Dasar hukum dan sumber resmi")}
          </h3>
          {r.generation === "evidence" && (
            <p className="text-sm font-semibold">{t("Official excerpts", "Kutipan resmi")}</p>
          )}
          {r.citations.map((s) => (
            <article
              key={s.id}
              tabIndex={-1}
              id={"regulation-source-" + s.id}
              className="scroll-mt-4 space-y-2 border-t border-line pt-4"
            >
              <h4 className="font-semibold">
                [{s.id}] {s.title}
              </h4>
              <p className="text-sm">
                {[
                  s.identifier,
                  s.article ? t("Article ", "Pasal ") + s.article : s.section,
                  s.paragraph && t("Paragraph ", "Ayat ") + s.paragraph,
                  s.annex,
                  s.pageStart &&
                    t("PDF p. ", "PDF hlm. ") +
                      s.pageStart +
                      (s.pageEnd && s.pageEnd !== s.pageStart ? "–" + s.pageEnd : ""),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-sm text-secondary">
                {s.binding ? t("Legislation", "Peraturan") : t("Official guidance", "Pedoman resmi")} ·{" "}
                {legal[s.legalStatus ?? "UNKNOWN"] ?? legal.UNKNOWN}
                {s.current === false && <> · {t("Verify applicability", "Periksa penerapan")}</>}
                {s.effectiveDate && (
                  <>
                    {" "}
                    · {t("Effective", "Mulai berlaku")} {s.effectiveDate}
                  </>
                )}
                {s.verifiedOn && (
                  <>
                    {" "}
                    · {t("Verified", "Diperiksa")} {s.verifiedOn}
                  </>
                )}
              </p>
              {s.localReview && (
                <p className="text-sm font-medium text-brand-strong">
                  {s.localReview === "reviewed"
                    ? t("Reviewed passage · Local snapshot only", "Kutipan ditinjau · Hanya data lokal")
                    : t(
                        "Local test evidence · Confirm legal status independently",
                        "Bukti uji lokal · Periksa status secara terpisah",
                      )}
                </p>
              )}
              {s.applicability === "general_export" && (
                <p className="text-sm text-secondary">{t("General export provision", "Ketentuan ekspor umum")}</p>
              )}
              {s.productEvidence && (
                <p className="text-sm">
                  {[
                    s.productEvidence.edition,
                    s.productEvidence.original,
                    s.annex ? t("Row ", "Baris ") + s.productEvidence.row : s.productEvidence.row,
                    s.productEvidence.conditions,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {s.amendments.map((a, i) => (
                <p key={i} className="text-sm">
                  {relationships[a.kind]?.[Number(id)] ?? t("Related rule", "Aturan terkait")} {a.identifier}
                  {a.unresolved && <> · {t("Verification needed", "Perlu verifikasi")}</>}
                  {a.sourceUrl && (
                    <>
                      {" "}
                      ·{" "}
                      <a href={a.sourceUrl} className="underline">
                        {t("Official amendment evidence", "Sumber perubahan")}
                      </a>
                    </>
                  )}
                </p>
              ))}
              <div className="flex flex-wrap gap-x-4">
                {s.sourceUrls.map((url, i) => (
                  <a
                    key={url}
                    className="inline-flex min-h-12 items-center text-brand-strong underline"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {i === 0 ? t("Official record", "Sumber resmi") : t("Official attachment ", "Lampiran resmi ") + i}
                  </a>
                ))}
              </div>
              <details open={!groups.size && r.citations.length === 1}>
                <summary className="min-h-12 cursor-pointer py-3 font-medium underline">
                  {t("Original excerpt and context", "Kutipan asli dan konteks")}
                </summary>
                <div className="space-y-3 border-l-2 border-line pl-3" lang="id">
                  {[s, ...s.context].map((entry, i) => (
                    <blockquote className="whitespace-pre-line text-sm leading-relaxed" key={i}>
                      {entry.text}
                    </blockquote>
                  ))}
                </div>
              </details>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
