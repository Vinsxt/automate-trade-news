import { instrumentKey, instrumentReference } from "../validity/relationships";

const provision =
  /\b(?:pasal|article|art\.)\s*:?\s*(\d+[a-z]?|[ivxlcdm]+)\b(?:\s*,?\s*(?:(?:ayat|paragraph|para\.?)\s*:?\s*(?:\(\s*(\d+[a-z]?)\s*\)|(\d+[a-z]?)\b)|\(\s*(\d+[a-z]?)\s*\)))?/i;

// Normalize citation typography only. Never infer a missing year or ministry suffix.
export function parseReference(text: string) {
  const normalized = text
    .replace(/\b(?:p\.m\.k|p\.p|u\.u)\b\.?/g, (value) => value.replace(/\./g, ""))
    .replace(/\bundang\s*[-–—]\s*undang\b/g, "undang-undang")
    .replace(/\b(pmk|permendag|uu|pp)(?=\d)/g, "$1 ")
    .replace(/\b(?:no\.?|nomor)\s*:?\s*(?=\d)/g, "nomor ")
    .replace(/(\d)\s*\/\s*(?=\d|pmk\b)/g, "$1/")
    .replace(/\bpmk\s*\.\s*(?=\d)/g, "pmk.");
  const reference = instrumentReference(normalized);
  const law = reference ? instrumentKey(reference) : null;
  const location = provision.exec(normalized);
  const article = location?.[1].toUpperCase() ?? null;
  const paragraph = (location?.[2] ?? location?.[3] ?? location?.[4])?.toUpperCase() ?? null;
  const remainder = normalized.replace(provision, "@article");
  const template = reference ? remainder.replace(reference, "@law") : remainder;
  const documentList =
    !!law &&
    !!article &&
    (/^(?:which|what) documents (?:does @law list in @article|are (?:listed |specified )?in @article (?:of|under) @law)[?!.]*$/.test(
      template,
    ) ||
      /^dokumen apa(?: saja)? (?:yang tercantum )?(?:dalam|di) @article @law[?!.]*$/.test(template));
  return { law, article, paragraph, documentList };
}

export function matchesParagraph(marker: string | null | undefined, requested: string) {
  return (
    marker
      ?.replace(/^ayat\s*/i, "")
      .replace(/[()\s]/g, "")
      .toUpperCase() === requested
  );
}
