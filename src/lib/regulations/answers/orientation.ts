import { describesEntity, type understandQuery } from "../hybrid/query";
import type { Entity } from "../hybrid/topics";
import type { answerFromEvidence } from "./answer";

type Answer = ReturnType<typeof answerFromEvidence>;
type Plan = ReturnType<typeof understandQuery>;

// This layer may qualify or explain retrieved text. Only the normal grounding
// and applicability path can grant a supported answer.
export function orient(answer: Answer, plan: Plan, english: boolean, selectedProduct: boolean) {
  if (answer.mode !== "current" || answer.evidenceStatus === "conflicting") return;
  const say = (en: string, id: string) => (english ? en : id);
  const missing = answer.missingInformation;
  const specific = selectedProduct || !!plan.commodity || !!plan.hsRaw;
  const limited = answer.evidenceStatus !== "supported";
  if (limited) {
    for (const section of answer.sections) {
      if (!section.content) continue;
      const rows = answer.citations.filter((c) => section.evidenceIds.includes(c.id));
      if (rows.some((c) => c.binding && !c.current)) {
        section.content =
          say(
            "Check applicability first. The cited text says the following. ",
            "Periksa dulu apakah ketentuan ini berlaku. Isi kutipannya sebagai berikut. ",
          ) + section.content;
      }
    }
  }
  if (!limited || plan.foreignImportOnly || plan.law || plan.article) return;
  if (plan.explainEntities && !specific && !plan.destination && !plan.supportingDocuments) {
    const names: Record<Entity, string> = {
      PEB: "PEB · Pemberitahuan Ekspor Barang",
      NPE: "NPE · Nota Pelayanan Ekspor",
      SKA: "SKA",
      invoice: "Invoice",
      packing: "Packing list",
      checklist: say("Supporting customs documents", "Dokumen pelengkap pabean"),
    };
    const sections: Answer["sections"] = [];
    for (const name of plan.requested) {
      const row = answer.citations.find(
        (c) => describesEntity(name, c) && !c.warnings.includes("guidance_cites_changed_law"),
      );
      if (!row || ((name === "SKA" || name === "PEB" || name === "checklist") && !row.current)) {
        missing.push(
          say("No verified explanation for ", "Belum ada penjelasan terverifikasi untuk ") + names[name] + ".",
        );
        continue;
      }
      const content =
        name === "SKA"
          ? row.text
          : name === "NPE"
            ? say(
                "Article 1, point 24 describes a note covering entry of export goods into the customs area and/or loading onto the carrier. Check the partial repeals with Customs before relying on this provision.",
                "Pasal 1 angka 24 menjelaskan nota untuk pemasukan barang ekspor ke kawasan pabean dan/atau pemuatan ke sarana pengangkut. Konfirmasikan dampak pencabutan sebagian aturan ini kepada Bea Cukai.",
              )
            : name === "invoice"
              ? say(
                  "Records the sale, including prices and payment terms.",
                  "Mencatat transaksi, termasuk harga barang dan syarat pembayaran.",
                )
              : name === "packing"
                ? say(
                    "Describes the physical contents, quantities, weights and volume.",
                    "Merinci barang yang dikemas, jumlah, berat, dan volume.",
                  )
                : row.takeaway;
      sections.push({ title: names[name], content, evidenceIds: [row.id] });
    }
    if (!sections.length && !answer.citations.length && !missing.some((m) => /Customs|Bea Cukai/.test(m))) {
      missing.push(
        say(
          "Check the full document name or ask the issuing office for its official description.",
          "Periksa nama lengkap dokumen atau minta penjelasan resmi dari instansi penerbit.",
        ),
      );
    }
    if (sections.length) {
      answer.sections = sections;
      answer.answer = say(
        "These sources explain the following functions. Check which conditions apply to your shipment.",
        "Berikut fungsi yang dijelaskan sumber resmi. Periksa kondisi yang berlaku untuk pengiriman Anda.",
      );
    }
    if (plan.timing || (plan.comparison && plan.procedures.length > 1))
      missing.push(
        say(
          "The sources do not establish a fixed sequence or issue time. Confirm the applicable procedure with Customs.",
          "Sumber belum memastikan urutan atau waktu penerbitan untuk kiriman Anda. Konfirmasikan prosedurnya kepada Bea Cukai.",
        ),
      );
  }
  if (plan.cost && /\b(?:izin|perizinan|permits?|licen[sc]\w*)\b/.test(plan.normalized)) {
    missing.push(
      say(
        "Request an itemized fee schedule and processing time for each permit from its issuing office. The sources do not verify a total.",
        "Minta rincian tarif dan waktu layanan setiap izin dari instansi penerbit. Sumber belum memastikan total biaya atau lama pengurusan.",
      ),
    );
  } else if (plan.timing && plan.procedures.includes("NPE") && !plan.explainEntities) {
    missing.push(
      say(
        "No guaranteed issue time is established. Ask Customs to check the declaration and inspection status.",
        "Belum ada dasar untuk menjamin waktu terbit. Tanyakan status pemberitahuan dan pemeriksaan kepada Bea Cukai.",
      ),
    );
  }
  if (plan.generalExport === "procedure" && !specific && !plan.destination) {
    if (answer.evidenceStatus === "partial" && answer.sections.some((s) => s.content))
      answer.answer = say(
        "Start with the customs steps below. This is only a starting point for checking product permits.",
        "Mulai dari langkah kepabeanan berikut. Perizinan khusus barang masih perlu diperiksa.",
      );
    missing.push(
      say(
        "What product will you export and to which country? A description is enough to start.",
        "Produk apa yang ingin Anda ekspor dan ke negara mana? Cukup jelaskan produknya terlebih dahulu.",
      ),
    );
  } else if (
    specific &&
    !plan.requested.length &&
    !plan.importRules &&
    !plan.cost &&
    !plan.timing &&
    (plan.intent === "commodity_requirements" || plan.beginner) &&
    !plan.hsRaw
  ) {
    if (!selectedProduct && !/\b(?:disangrai|unroasted|roasted|bubuk|powder|butter)\b/.test(plan.normalized))
      missing.push(
        say(
          "Describe the exact form of the product, including any processing.",
          "Sebutkan bentuk produk dan cara pengolahannya.",
        ),
      );
    if (!plan.destination)
      missing.push(say("Which country will receive the goods?", "Negara mana yang menjadi tujuan ekspor?"));
    if (/\b(?:tetap sama|still the same|unchanged)\b/.test(plan.normalized))
      missing.push(
        say(
          "The sources do not establish that the same requirements apply to the replacement product.",
          "Belum ada dasar untuk menyamakan persyaratan produk pengganti dengan produk sebelumnya.",
        ),
      );
  }
}
