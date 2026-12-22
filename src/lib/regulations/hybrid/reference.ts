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
  // Do not treat a compound request, negation or comparison as a request to
  // explain just one paragraph.
  const explainProvision = !!law && !!article &&
    /^(?:(?:jelaskan|explain|what does) )?(?:@article (?:of |under |dalam )?@law|@law @article)(?: say)?[?!.]*$/.test(template);
  const commencement = !!law && /^(?:when did @law (?:take effect|enter into force)|kapan @law mulai berlaku)[?!.]*$/.test(template);
  return { law, article, paragraph, documentList, explainProvision, commencement };
}

export function matchesParagraph(marker: string | null | undefined, requested: string) {
  return (
    marker
      ?.replace(/^ayat\s*/i, "")
      .replace(/[()\s]/g, "")
      .toUpperCase() === requested
  );
}

// Atomic reviewed rows may join several provision headings without a part marker.
// Limit recovery to explicit headings. Cross-references in prose are not locators.
export function hasProvisionHeading(text: string, article: string, paragraph: string) {
  const heading = /(?:^|[.\n]\s*)Pasal\s+(\d+[a-z]?)\s+((?:ayat\s*\(\d+[a-z]?\)(?:\s+huruf\s+[a-z])?(?:\s+dan\s+)?)+)(?:\s+\(PDF p\. \d+\))?\s*:/gi;
  for (const match of text.matchAll(heading)) {
    if (match[1].toUpperCase() !== article) continue;
    for (const marker of match[2].matchAll(/ayat\s*\((\d+[a-z]?)\)/gi)) {
      if (marker[1].toUpperCase() === paragraph) return true;
    }
  }
  return false;
}
