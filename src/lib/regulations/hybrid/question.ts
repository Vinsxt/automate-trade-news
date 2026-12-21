import { inferProduct } from "../products";
import { jakartaDate } from "../validity/dates";
import { searchInput, understandQuery, type AskInput } from "./query";

export type RetrievalHints = { semantic: string; keywords: string[] };

export const requirementTerms = {
  documents: /\b(?:dokumen|berkas|paperwork|documents?)\b/i,
  licensing: /\b(?:izin|perizinan|persetujuan ekspor|permits?|licen[cs]\w+)\b/i,
  duties: /\b(?:bea keluar|export tax(?:es)?|dut(?:y|ies)|tax(?:es)?|pajak)\b/i,
  restrictions: /\b(?:lartas|larangan|dilarang|pembatasan|restriction\w*|prohibited)\b/i,
  inspection: /\b(?:pemeriksaan|inspections?|surveyor|karantina|quarantine)\b/i,
  certification: /\b(?:sertifikasi|sertifikat|certificat\w*|sni)\b/i,
} as const;

export type Requirement = keyof typeof requirementTerms;

export function questionRequirements(text: string) {
  return (Object.keys(requirementTerms) as Requirement[]).filter((kind) => requirementTerms[kind].test(text));
}

const explicitLanguage = /(?:[,.;]\s*|\s+)(?:(?:please\s+)?(?:answer|respond|reply) in (english|indonesian|bahasa indonesia)|(?:jawab|jawaban) (?:dalam )?(bahasa inggris|bahasa indonesia|indonesia|inggris))[.!?]?$/i;
const leadingLanguage = /^(?:(?:please )?(?:(?:answer|respond|reply) )?in|jawab(?: dalam)?) (english|indonesian|bahasa indonesia|bahasa inggris|inggris)[:,]\s*/i;
const informal = /\b(?:gimana(?:kah)?|gmna|nggak|enggak|ga|udah|gak|perluin|dokumennya|urus|ngurus|bikin)\b/i;

function languageOf(text: string) {
  const id = text.match(/\b(?:apa(?:kah|nya)?|bagaimana|gimana|gmna|cara|mulai|saya|aku|gue|yang|buat|untuk|nggak|gak|perlu|dokumen(?:nya)?|biaya|syarat|berlaku|terus|jadi|selanjutnya|mana|ekspor|izin)\b/gi)?.length ?? 0;
  const en = text.match(/\b(?:what|how|where|do|does|can|need|want|documents?|cost|still|that|those|mandatory|apply|requirements?|export(?:ing)?|taxes|instead)\b/gi)?.length ?? 0;
  return id === en ? null : id > en ? "id" : "en";
}

function normalizeInformal(text: string) {
  return text.replace(/\b(?:gimana(?:kah)?|gmna)\b/gi, "bagaimana")
    .replace(/\b(?:sih|dong|nih|ya)\b/gi, "")
    .replace(/\b(?:nggak|enggak|gak|ga)\b/gi, "tidak")
    .replace(/\b(?:udah)\b/gi, "sudah")
    .replace(/\b(?:dokumennya)\b/gi, "dokumen")
    .replace(/\b(?:export|exporting)\b(?!\s+(?:declaration|duties|duty|approval|permit))/gi, "ekspor")
    .replace(/\s+/g, " ").trim();
}

const contextReference = /\b(?:it|that|those|these|them|instead|itu|tersebut|tadi|dokumennya|selanjutnya|next step|how much does it cost)\b/i;
const replaceProduct = /\b(?:instead|kalau|kalo|bagaimana jika|what if|ganti)\b/i;
const presentDay = /\b(?:today|currently|now|sekarang|saat ini|hari ini)\b/i;

export function prepareQuestion(input: AskInput) {
  const { previous, ...request } = input;
  const original = input.query;
  const languageInstruction = explicitLanguage.exec(original);
  const leading = leadingLanguage.exec(original);
  const withoutInstruction = languageInstruction ? original.slice(0, languageInstruction.index).trim()
    : leading ? original.slice(leading[0].length).trim() : null;
  const current = withoutInstruction && withoutInstruction.length >= 2 ? withoutInstruction : original;
  const parsed = understandQuery(current);
  const prior = previous && understandQuery(previous.query);
  const detectedLanguage = languageOf(current);
  const languagePreference = languageInstruction?.[0] ?? leading?.[1];
  const answerLanguage: "en" | "id" = languagePreference
    ? /english|inggris/i.test(languagePreference) ? "en" : "id"
    : detectedLanguage ?? (previous && languageOf(previous.query)) ?? (parsed.language === "en" ? "en" : "id");
  const definition = /^apa itu\s+/i.test(current) && (!!parsed.procedure || parsed.intent === "export_restrictions");
  const usePrevious = !!(!definition && previous && prior && contextReference.test(current) && !parsed.law && !parsed.article && !parsed.foreignImportOnly);
  const newProduct = inferProduct(current);
  const switching = usePrevious && replaceProduct.test(current) && (newProduct || parsed.commodity ||
    /\b(?:export(?:ing)?|ekspor|mengekspor|produk|product)\b/i.test(current));
  const hsCode = request.hsCode ?? (usePrevious && !switching && !parsed.hsRaw && !parsed.commodity
    ? prior?.hsCode && prior.hsCode.length >= 6 ? prior.hsCode : undefined : undefined);
  const productHs = switching ? newProduct ?? (request.productHs !== previous?.productHs ? request.productHs : undefined)
    : newProduct ?? request.productHs ?? (usePrevious && !hsCode && !parsed.commodity ? previous?.productHs : undefined);
  const oldDate = usePrevious ? previous?.asOf ?? prior?.asOf : undefined;
  const asOf = request.asOf ?? parsed.asOf ??
    (!presentDay.test(current) && oldDate && oldDate <= jakartaDate(new Date()) ? oldDate : undefined);
  const priorRequirements = usePrevious && previous ? questionRequirements(previous.query) : [];
  const generalPaperwork = prior?.generalExport === "documents" || prior?.generalExport === "procedure" ||
    priorRequirements.includes("documents");
  const anchor = prior?.procedure ?? (generalPaperwork ? "dokumen pelengkap pabean" : prior?.commodity ?? "");
  let query = detectedLanguage === "id" ? normalizeInformal(current) : current;
  let contextualTopic: "issuer" | "cost" | "validity" | "continuation" | null = null;
  if (usePrevious) {
    if (/\b(?:get|obtain|where|urus|mana|mendapatkan|memperoleh)\b/i.test(current)) contextualTopic = "issuer";
    else if (/\b(?:cost|fees?|biaya|tarif)\b/i.test(current)) contextualTopic = "cost";
    else if (/\b(?:valid|berlaku)\b/i.test(current)) contextualTopic = "validity";
    else contextualTopic = "continuation";
    const destination = parsed.destination ?? prior?.destination;
    const where = destination ? ` ke ${destination}` : "";
    if (switching) {
      const requirements = priorRequirements.includes("documents") ? "dokumen" : priorRequirements.includes("licensing") ? "perizinan" :
        priorRequirements.includes("duties") ? "bea keluar" : "persyaratan";
      query = `${requirements} ${query}${parsed.destination ? "" : where}`;
    } else if (anchor && !prior?.law && !parsed.commodity && !parsed.procedure) {
      const subject = `${anchor} ekspor${prior?.commodity && prior.commodity !== anchor ? ` ${prior.commodity}` : ""}${where}`;
      const topic = contextualTopic === "issuer" ? "tempat mengurus dan penerbit" : contextualTopic === "cost" ? "biaya pengurusan" :
        contextualTopic === "validity" ? "masa berlaku" : "";
      query = `${topic ? `${topic} ` : ""}${subject} — ${query}`;
    } else if (prior?.law) {
      const [type, number, year] = prior.law.split(":");
      query = `${query} — ${type} ${number} tahun ${year}${prior.article ? ` Pasal ${prior.article}` : ""}${prior.paragraph ? ` ayat (${prior.paragraph})` : ""}`;
    }
  }
  const missingContext = !definition && contextReference.test(current) && !parsed.law && !parsed.procedure && !parsed.commodity &&
    !parsed.hsRaw && !hsCode && (!usePrevious || !anchor && !prior?.law) && !parsed.generalExport && !parsed.foreignImportOnly;
  const ambiguousProduct = switching && !productHs && !hsCode;
  const effective = searchInput.parse({ ...request, query: query.slice(0, 480), productHs, hsCode, asOf });
  const requirements = questionRequirements(effective.query);
  const deterministic = understandQuery(effective.query);
  const lookup = parsed.law || parsed.article || parsed.hsRaw || parsed.historical || request.hsCode || request.asOf || request.mode === "historical";
  return { original, effective, answerLanguage, contextualTopic,
    contextualDocuments: !!(usePrevious && generalPaperwork && !switching && contextualTopic !== "cost"),
    clarify: missingContext ? "reference" as const : ambiguousProduct ? "product" as const : null,
    interpret: !deterministic.termDefinition && !lookup && !parsed.foreignImportOnly && (usePrevious || requirements.length > 1 ||
      !deterministic.generalExport && !parsed.procedure && (informal.test(current) ||
        detectedLanguage === "id" && /\b(?:export|permit|shipment|taxes|paperwork)\b/i.test(current) ||
        requirements.length === 0 && /\b(?:export(?:ing)?|ekspor|mengekspor)\b/i.test(current))),
  };
}
