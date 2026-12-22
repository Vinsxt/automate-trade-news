import { topics } from "./topics";
import { hasProduct, normalizeHs } from "../products";
import { z } from "zod";
import { jakartaDate, parseLegalDate } from "../validity/dates";
import { parseReference } from "./reference";
import { MARKETS } from "../../trade/cohort";

export const searchInput = z.strictObject({
  query: z.string().trim().min(2).max(480).refine((text) => /[\p{L}\p{N}]/u.test(text)),
  topK: z.number().int().min(1).max(60).default(30),
  limit: z.number().int().min(1).max(10).default(8),
  rrfK: z.number().int().min(10).max(100).default(60),
  productHs: z.string().refine(hasProduct).optional(),
  product: z.string().trim().min(2).max(120).optional(),
  hsCode: z.string().trim().max(20).transform(normalizeHs).pipe(z.string()).optional(),
  productCategory: z.string().trim().min(1).max(80).optional(),
  jurisdiction: z.literal("ID").optional(),
  mode: z.enum(["current", "historical"]).optional(),
  asOf: z.iso.date().optional(),
  filters: z.strictObject({
    category: z.enum(["legislation", "guidance", "faq", "procedure", "article"]).optional(),
    year: z.number().int().min(1800).max(2099).optional(),
  }).default({}),
});
export type SearchInput = z.output<typeof searchInput>;

// HTTP callers select a question and filters. Retrieval controls stay on the server.
const selectors = searchInput.omit({ topK: true, limit: true, rrfK: true });
export const previousQuestion = selectors.pick({ query: true, productHs: true, asOf: true });
export const askInput = selectors.extend({ previous: previousQuestion.optional() }).refine(validResearchDate, { path: ["asOf"] });
export type AskInput = z.output<typeof askInput>;
function validResearchDate(input: Pick<SearchInput, "asOf" | "query">) {
  const date = input.asOf ?? understandQuery(input.query).asOf;
  return !date || (!!parseLegalDate(date) && date <= jakartaDate(new Date()));
}
export const researchInput = selectors.refine(validResearchDate, { path: ["asOf"] })
  .transform((input): SearchInput => searchInput.parse(input));


const stop = new Set("apa apakah saja yang untuk pada dalam dari dan atau dengan bagaimana cara saya the what how are does do i is of from to in an a s please tentang tahun nomor nom no pasal hs code kode export ekspor indonesia indonesian".split(" "));
const synonyms: Record<string, string[]> = {
  persyaratan: ["syarat", "requirements"],
  izin: ["perizinan", "permit"], perizinan: ["izin", "licensing"], dokumen: ["documents"],
  ska: ["surat keterangan asal"], peb: ["pemberitahuan pabean ekspor", "pemberitahuan ekspor barang"],
  npe: ["nota pelayanan ekspor"], lartas: ["larangan", "pembatasan"],
  license: ["perizinan", "izin"], licensing: ["perizinan", "izin"], permit: ["izin", "persetujuan"], permits: ["izin", "persetujuan"],
  requirements: ["persyaratan", "ketentuan"], documents: ["dokumen"], document: ["dokumen"], customs: ["kepabeanan", "pabean"],
  declaration: ["pemberitahuan", "peb"], duty: ["bea", "keluar"], duties: ["bea", "keluar"],
  restrictions: ["pembatasan", "larangan"], timber: ["kayu"], coffee: ["kopi"],
};

const genericEvidenceWords = new Set(
  "cara mendapatkan mendapat harus wajib boleh melakukan menyampaikan aturan umum syarat persyaratan ketentuan prosedur proses prosesnya barang eksportir diekspor mengekspor perbedaan diperlukan itu kapan membutuhkannya memerlukannya difference between work works need needed required".split(" "),
);
// A customs overview is safe only when the question contains no separate topic to answer.
const overviewWords = new Set(
  "for basic basics beginner beginners first get getting started start starting exporting exports paperwork form forms document documents need needed require requires required requirement requirements permit permits license licenses licence licences licensing approval approvals simple steps procedure procedures general which depend depends on my product products semua produk barang membutuhkan perlu memerlukan izin perizinan persetujuan persyaratan ketentuan syarat dokumen berkas dasar awal pemula mulai memulai langkah tahapan prosedur umum mengekspor pengeksporan ekspor tergantung bergantung".split(" "),
);
const requiredEvidenceGroups = [
  ["pemberitahuan ekspor barang", "pemberitahuan pabean ekspor", "peb", "export declaration"],
  ["nota pelayanan ekspor", "npe"],
  ["lartas", "larangan dan pembatasan"],
  ["surat keterangan asal", "certificate of origin", "ska"],
  ["persetujuan ekspor", "export approval", "export permit"],
  ["bea keluar", "export duty", "export duties"],
  ["dilarang", "larangan", "lartas", "prohibited", "prohibition"],
  ["tata laksana ekspor", "prosedur ekspor", "export procedures", "kepabeanan di bidang ekspor", "pemberitahuan pabean ekspor"],
] as const;
const destinationPattern = new RegExp(`\\b(?:tujuan|ke|destination:?|to|in|di)\\s+(${[
  ...Object.values(MARKETS).map((name) => name.toLowerCase()),
  "amerika serikat", "singapura", "jepang", "tiongkok", "jerman", "belanda", "inggris",
  "uni emirat arab", "malaysia", "uni eropa", "european union",
].join("|")})\\b`);
const evidenceGroups = [
  ...requiredEvidenceGroups,
  ["dokumen", "documents", "document"],
  ["pabean", "kepabeanan", "customs"],
  ["persyaratan", "syarat", "requirements"],
] as const;

function evidenceText(text: string) {
  return " " + text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
}

// A document list is not a definition. Require both functions in the source.
export function explainsPaperwork(text: string) {
  const normalized = text.replace(/\s+/g, " ");
  return /invoice adalah dokumen komersial.*rincian transaksi.*harga barang.*syarat pembayaran/i.test(normalized) &&
    /packing list adalah dokumen.*barang yang dikemas.*jumlah, berat, dan volume/i.test(normalized);
}

export function supportsQuery(query: ReturnType<typeof understandQuery>, excerpt: string) {
  const question = evidenceText(query.normalized);
  const evidence = evidenceText(excerpt);
  const asked = (term: string) => question.includes(` ${term} `);
  const found = (term: string) => evidence.includes(` ${term} `);
  if (query.companyEligibility && !/\b(?:wajib|harus) (?:mendirikan|memiliki) (?:perusahaan|badan usaha)\b/.test(evidence)) return false;
  const concepts = requiredEvidenceGroups.filter((group) => group.some(asked));
  if (concepts.some((group) => !group.some(found))) return false;
  const conceptWords = new Set(concepts.flatMap((group) => group.flatMap((alias) => alias.split(" "))));
  if (query.procedure === "PEB" && /^(?:where (?:do i|should i) file|di mana (?:saya )?menyampaikan) (?:the )?peb[?!.]*$/.test(query.normalized)) {
    return /\bkantor pabean\b/.test(evidence);
  }
  const terms = [...new Set(question.trim().split(" "))].filter((word) =>
    word.length >= 3 && /\p{L}/u.test(word) && !stop.has(word) && !conceptWords.has(word) && !genericEvidenceWords.has(word));
  const matched = terms.filter((term) =>
    (evidenceGroups.find((group) => (group as readonly string[]).includes(term)) ?? [term, ...(synonyms[term] ?? [])]).some(found));
  if (terms.length) return matched.length >= Math.max(1, Math.ceil(terms.length * 0.6));
  if (concepts.length) return true;
  return /\b(?:ekspor|export|mengekspor)\b/.test(question) &&
    /\b(?:ekspor|export|diekspor)\b/.test(evidence) &&
    /\b(?:wajib|harus|persyaratan|pabean|dilarang|must|required)\b/.test(evidence);
}

export function understandQuery(original: string) {
  // Only collapse equivalent names. Keep negation, dates, tariff codes and exceptions intact.
  const surface = original.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const normalized = surface
    .replace(/\b(?:p[. ]+e[. ]+b|n[. ]+p[. ]+e|s[. ]+k[. ]+a)\b\.?/g, value => value.replace(/[. ]/g, ""))
    .replace(/\b(?:pemberitahuan (?:ekspor barang|pabean ekspor)|export declaration)\b/g, "peb")
    .replace(/\bnota pelayanan ekspor\b/g, "npe")
    .replace(/\b(?:surat keterangan asal|certificate of origin)\b/g, "ska")
    .replace(/\blarangan dan pembatasan\b/g, "lartas")
    .replace(/\bbea (?:dan )?cukai\b/g, "customs")
    .replace(/\bkopinya\b/g, "kopi")
    .replace(/\bapa aja\b/g, "apa saja")
    .replace(/\bbuat (?=ekspor\b|export\b)/g, "untuk ");
  const { law, article, paragraph, documentList, explainProvision, commencement } = parseReference(normalized);
  const hsRaw = /\b(?:kode\s+)?hs(?:\s+code)?\s*:?\s*((?:\d{4}(?:[. ]\d{2}){1,3}|\d{2}(?:[. ]\d{2}){1,4}|\d{2,10})(?:\.xx)*)\b/i.exec(normalized)?.[1]
    ?? (/^(?:\d{4}(?:\.\d{2}){1,3}(?:\.xx)*|\d{6}|\d{8}|\d{10})$/.test(normalized) ? normalized : null);
  const hs = hsRaw?.replace(/[. ]/g, "") ?? "";
  const hsCode = /^(?:\d{2}){1,5}$/.test(hs) ? hs : null;
  const inferredDate = /\b(?:as of|pada tanggal|per tanggal)\s+(\d{4}-\d{2}-\d{2}|\d{1,2} [a-z]+ \d{4})\b/.exec(normalized)?.[1];
  const asOf = parseLegalDate(inferredDate);
  const plan = topics(normalized);
  const priorExperience = /\bbelum pernah\b.{0,55}\b(?:ekspor|mengekspor|export)\s+sebelumnya\b/.test(normalized);
  const historical = !!asOf || /\b(?:historis|historical|formerly)\b/.test(normalized) ||
    (!priorExperience && /\bsebelumnya\b/.test(normalized));
  const procedure = plan.procedures[0] ?? null;
  const termDefinition = /^apa itu (?:peb|npe|ska|lartas)(?: ekspor)?[?!.]*$/.test(normalized);
  const supportingDocuments = /^(?:dokumen pelengkap pabean (?:untuk )?peb|(?:which |what )?supporting documents for (?:the )?peb)[?!.]*$/.test(normalized);
  const commodity = /\b(kayu|timber|kopi|coffee|kakao|cocoa|batubara|coal|kratom|beras|rice|nikel|nickel|kelapa sawit|palm oil|rubber|karet)\b/.exec(normalized)?.[1] ?? null;
  const destination = destinationPattern.exec(normalized)?.[1] ?? null;
  const importRules = /\b(?:import (?:rules|requirements)|rules for importing|(?:aturan|ketentuan|persyaratan) impor)\b/.test(normalized);
  const foreignImportOnly = importRules && !/\b(?:ekspor|export|exporting)\b/.test(surface);
  const companyEligibility = /\b(?:perlu|harus|wajib) (?:memiliki|mendirikan) (?:perusahaan|badan usaha)\b.*\bekspor\b/.test(normalized);
  const invoiceComparison = plan.comparison && plan.requested.includes("invoice") && plan.requested.includes("packing");
  const licensing = /\b(?:izin|perizinan|licen[cs]\w+|permits?|approvals?)\b/.test(normalized);
  const documents = /\b(?:dokumen|berkas|paperwork|forms?|documents?)\b/.test(normalized);
  const intent = historical ? "historical_lookup" : /\b(?:perubahan|mengubah|diubah|amended|amendments?|dicabut|repeal)\b/.test(normalized) ? "regulatory_changes"
    : law || article ? "regulation_lookup" : /\b(?:bea keluar|export dut(?:y|ies))\b/.test(normalized) ? "export_duties"
      : /\b(?:lartas|larangan|dilarang|pembatasan|restrictions?|prohibited)\b/.test(normalized) ? "export_restrictions"
        : hsCode || commodity ? "commodity_requirements" : licensing ? "export_licensing"
          : documents ? "required_documents" : "general_guidance";
  const words = (normalized.match(/[\p{L}]{2,}/gu) ?? []).filter((word) => !stop.has(word));
  const productDependent = /\b(?:requirements?|permits?|syarat|persyaratan|izin)\b/.test(normalized) &&
    /\b(?:depends?|tergantung|bergantung)\b/.test(normalized) && /\b(?:products?|produk|barang)\b/.test(normalized);
  const orientation = plan.beginner && !historical && !plan.requested.length && !companyEligibility &&
    !plan.cost && !plan.timing && !licensing && !/\b(?:tidak|kecuali|tanpa|except|unless|without|not|bebas|dilarang|wajib|pajak|bea|duty|tax|restricted)\b/.test(normalized);
  const generalScope = !law && !article && !hsRaw && !commodity && !destination && !importRules && !/\d/.test(normalized);
  const simpleOverview = (productDependent || /\b(?:exports?|exporting|ekspor|mengekspor|pengeksporan)\b/.test(normalized)) &&
    words.every((word) => overviewWords.has(word) || genericEvidenceWords.has(word));
  const generalExport = !generalScope ? null : simpleOverview
    ? licensing || productDependent ? "licensing" : documents ? "documents" : "procedure"
    : orientation ? "procedure" : null;
  const explainEntities = !!plan.requested.length && (plan.definition || plan.comparison || plan.requested.length > 1) &&
    !law && !article && !hsRaw && !historical && !importRules && !companyEligibility;
  const aliases = explainEntities ? plan.requested.flatMap(name => name === "checklist" ? ["dokumen pelengkap pabean"] :
    name === "packing" ? ["packing list"] : [name.toLowerCase(), ...(synonyms[name.toLowerCase()] ?? [])]) : [];
  const terms = [...new Set([...aliases, ...words.flatMap((word) => [word, ...(synonyms[word] ?? [])]), ...(procedure ? [procedure.toLowerCase()] : [])])].slice(0, 24);
  if (generalExport && !terms.includes("ekspor")) terms.unshift("ekspor");
  if (!terms.length && !law && !article && !hsCode && /\b(?:ekspor|export)\b/.test(normalized)) terms.push("ekspor", "export");
  return { ...plan, explainEntities, normalized, law, article, paragraph, documentList, explainProvision, commencement, hsCode, hsRaw, asOf, historical, procedure, termDefinition, supportingDocuments, commodity, destination, foreignImportOnly,
    importRules, companyEligibility, invoiceComparison, generalExport, intent, terms,
    origin: /\b(?:origin:?|from|asal|dari)\s+indonesia\b|\bindonesia's\b/.test(normalized) ? "Indonesia" : null,
    language: /\b(?:compare|never|exported|exporting|what|how|where|when|which|requirements|documents|licensing|export|from|historical)\b/.test(surface)
      ? "en" : /\b(?:apa|bagaimana|ekspor|izin|persyaratan|dokumen|pasal)\b/.test(surface) ? "id" : "und" };
}

// A document mention alone does not describe its function. Match the relevant
// portion independently, after normal source, scope and validity exclusions.
export function describesEntity(name: ReturnType<typeof topics>["requested"][number], row: {
  text: string; identifier: string | null; article: string | null; binding: boolean;
}) {
  const text = row.text.replace(/\s+/g, " ");
  switch (name) {
    case "PEB":
      return row.binding && row.article === "2" && !!row.identifier?.startsWith("PMK 155/PMK.04/2022") &&
        /wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor/i.test(text);
    case "NPE":
      return row.binding && row.article === "1" && /^PER[ -]9\/BC\/2023\b/i.test(row.identifier ?? "") &&
        /24\.\s*Nota Pelayanan Ekspor.*NPE adalah nota.*untuk melindungi pemasukan barang yang akan diekspor ke Kawasan Pabean dan\/atau pemuatannya ke sarana pengangkut/i.test(text);
    case "checklist":
      return row.binding && row.article === "12" && !!row.identifier?.startsWith("PMK 155/PMK.04/2022") &&
        /invoice;.*packing list;.*bill of lading\/airway bill;.*dokumen pelengkap lainnya/i.test(text);
    case "invoice":
    case "packing": return !row.binding && explainsPaperwork(text);
    case "SKA": return /\bsurat keterangan asal\b.*\b(?:adalah|merupakan)\b/i.test(text);
  }
}
