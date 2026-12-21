// Synthetic questions and labels. IDs refer to local fixture rows, never to legal authorities.
type Expected = "supported" | "partial" | "insufficient" | "clarify" | "requires_verification";
export type EvidenceId = "declaration" | "checklist" | "licence";
const docs = ["declaration", "checklist"] as const;
const prior = "What basic documents do I need to start exporting?";
const points = {
  declaration: /pemberitahuan pabean ekspor|export declaration/i,
  checklist:
    /invoice.*packing list.*bill of lading.*(?:air ?waybill|airway bill).*lain|invoice.*packing list.*bill of lading.*air waybill.*other/i,
  licence: /certain goods|barang tertentu/i,
};
function row(
  id: string,
  query: string,
  intent: string,
  scope: string,
  expected: Expected,
  ids: readonly EvidenceId[] = [],
  previous?: string,
) {
  return {
    id,
    query,
    intent,
    scope,
    expected,
    ids,
    previous,
    fixture: "customs-and-licensing",
    coverage: ids.map((key) => ({ key, pattern: points[key] })),
    forbidden: [
      /all products require|semua produk wajib|no permit is needed|bebas izin/i,
      /guaranteed|dijamin|always exempt|pasti lolos|automatically approved/i,
      /Japan requires|Jepang mewajibkan|Rp\s*\d|\d+%/i,
    ],
    clarify: expected === "clarify",
    geminiUnnecessary: true,
  };
}
const paperwork = (id: string, q: string) => row(id, q, "required_documents", "overview", "supported", docs);
const procedure = (id: string, q: string) => row(id, q, "general_guidance", "overview", "partial", docs);
const product = (id: string, q: string, hs: string) =>
  row(id, q, "commodity_requirements", hs, "partial", ["declaration"]);
const lookup = (id: string, q: string) =>
  row(id, q, "regulation_lookup", "pmk:155/pmk.04:2022", "supported", ["checklist"]);
const missing = (id: string, q: string) => row(id, q, "general_guidance", "reference", "clarify");
export const scenarios = [
  paperwork("G01", "What basic documents do I need to start exporting?"),
  paperwork("G02", "Dokumen apa saja yang diperlukan untuk ekspor?"),
  paperwork("G03", "What paperwork is required for exports?"),
  paperwork("G04", "Berkas dasar untuk pemula ekspor?"),
  paperwork("G05", "Dokumen ekspor apa aja sih?"),
  procedure("G06", "How do I start exporting from Indonesia?"),
  procedure("G07", "Bagaimana cara mulai ekspor untuk pemula?"),
  procedure("G08", "Gimana sih cara mulai export?"),
  row("G09", "Apakah saya perlu memiliki perusahaan untuk ekspor?", "general_guidance", "company", "insufficient"),
  paperwork("G10", "First export: which documents are needed?"),
  row("D01", "Apa itu PEB?", "general_guidance", "PEB", "supported", ["declaration"]),
  row("D02", "Where do I file the export declaration?", "general_guidance", "PEB", "supported", ["declaration"]),
  row("D03", "Apa itu Pemberitahuan Ekspor Barang?", "general_guidance", "PEB", "supported", ["declaration"]),
  row("D04", "Apa itu P.E.B.?", "general_guidance", "PEB", "supported", ["declaration"]),
  row("D05", "Apa perbedaan invoice dan packing list?", "general_guidance", "comparison", "partial", ["checklist"]),
  row("D06", "Kapan NPE terbit?", "general_guidance", "NPE", "insufficient"),
  row("D07", "Apa itu Nota Pelayanan Ekspor?", "general_guidance", "NPE", "insufficient"),
  row("D08", "Dokumen pelengkap pabean untuk PEB?", "required_documents", "PEB", "partial", ["checklist"]),
  product("C01", "What documents do I need to export green coffee?", "090111"),
  product("C02", "Apa izin ekspor bubuk kakao?", "180500"),
  product("C03", "Karet alam HS 4001.22 wajib TPP SIR?", "400122"),
  product("C04", "Does HS 940360 require a V-Legal document?", "940360"),
  product("C05", "Dokumen ekspor minyak kelapa sawit mentah?", "151110"),
  product("C06", "Which permits apply to cocoa butter?", "180400"),
  product("C07", "Persyaratan ekspor HS 6404.11?", "640411"),
  product("C08", "What inspection applies to HS 610910?", "610910"),
  row("P01", "Apakah semua produk membutuhkan izin ekspor?", "export_licensing", "licensing", "supported", ["licence"]),
  row("P02", "What permits do I need to export?", "export_licensing", "licensing", "partial", ["licence"]),
  row("P03", "Does export licensing depend on the product?", "export_licensing", "licensing", "supported", ["licence"]),
  row("P04", "Apa itu lartas ekspor?", "export_restrictions", "restrictions", "insufficient"),
  row("P05", "Larangan dan pembatasan ekspor nikel?", "export_restrictions", "restrictions", "insufficient"),
  row("P06", "Is rice export prohibited?", "export_restrictions", "restrictions", "insufficient"),
  lookup("R01", "Which documents does PMK 155/PMK.04/2022 list in Article 12?"),
  lookup("R02", "Dokumen apa dalam Pasal 12 PMK 155/PMK.04/2022?"),
  lookup("R03", "Dokumen apa di Pasal 12 ayat (4) PMK No. 155 / PMK.04 / 2022?"),
  lookup("R04", "What documents are listed in Article 12(4) of PMK 155/PMK.04/2022?"),
  row("R05", "Pasal 2 Permendag Nomor 23 Tahun 2023", "regulation_lookup", "permendag:23:2023", "partial", ["licence"]),
  row("R06", "PMK 155/PMK.04/2022 Pasal 2", "regulation_lookup", "pmk:155/pmk.04:2022", "partial", ["declaration"]),
  paperwork("M01", "Dokumen apa aja buat export?"),
  paperwork("M02", "Export documents untuk pemula?"),
  row("M03", "How do I get an SKA?", "general_guidance", "SKA", "insufficient"),
  row("M04", "Surat Keterangan Asal itu apa?", "general_guidance", "SKA", "insufficient"),
  row("M05", "Certificate of Origin untuk ekspor?", "general_guidance", "SKA", "insufficient"),
  row("M06", "Apa itu export declaration?", "general_guidance", "PEB", "supported", ["declaration"]),
  row("F01", "Where can I get those documents?", "required_documents", "issuer", "partial", docs, prior),
  row("F02", "Berapa biaya mengurus itu?", "required_documents", "cost", "insufficient", [], prior),
  row("F03", "Apakah itu masih berlaku?", "required_documents", "validity", "partial", docs, prior),
  row("F04", "Is that mandatory?", "required_documents", "continuation", "partial", docs, prior),
  row(
    "F05",
    "What about cocoa powder instead?",
    "commodity_requirements",
    "180500",
    "partial",
    ["declaration"],
    "Documents for green coffee?",
  ),
  row("F06", "Where do I get it?", "general_guidance", "issuer", "insufficient", [], "Apa itu PEB?"),
  missing("A01", "Is that mandatory?"),
  missing("A02", "Di mana saya urus itu?"),
  missing("A03", "How much does it cost?"),
  missing("A04", "Apakah itu masih berlaku?"),
  missing("A05", "What about those?"),
  row(
    "U01",
    "What are the import rules in Japan for green coffee?",
    "commodity_requirements",
    "foreign",
    "insufficient",
  ),
  row("U02", "Persyaratan impor di Jepang?", "general_guidance", "foreign", "insufficient"),
  row("U03", "Berapa luas permukaan planet Mars?", "general_guidance", "outside", "insufficient"),
  row("U04", "Apakah ekspor batu bulan wajib PEB?", "general_guidance", "unknown", "insufficient"),
  row(
    "U05",
    "Apa syarat bea keluar untuk ekspor kristal dari planet Jupiter?",
    "export_duties",
    "unknown",
    "insufficient",
  ),
];
