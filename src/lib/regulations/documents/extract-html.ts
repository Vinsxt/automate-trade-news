import { load } from "cheerio";
import { cleanText } from "./extract-pdf";
import type { EvidenceSection } from "./legal";

export function extractHtml(html: string, sourceUrl: string) {
  const $ = load(html);
  $("script, style, svg, noscript, nav, footer, aside, iframe").remove();
  const faq = $("section #accordionRental, main .accordion").first();
  const basis = $("section h3").filter((_, heading) => /^dasar hukum$/i.test(cleanText($(heading).text()))).first();
  const root = faq.length ? faq : basis.length ? basis.parent() : $("main article, main, article").first();
  const sections: EvidenceSection[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let current: EvidenceSection = { parts: [], links: [] };

  function flush() {
    const key = current.parts.map((part) => part.text).join("\n");
    if (key && !seen.has(key)) {
      seen.add(key);
      sections.push(current);
    }
    current = { parts: [], links: [] };
  }

  for (const node of root.find(".accordion-item, h1, h2, h3, h4, h5, h6, summary, p, li, tr, a[href]").toArray()) {
    const element = $(node);
    if (element.parents(".accordion-item").length || element.parents("li, p, tr, h1, h2, h3, h4, h5, h6, summary").length) continue;
    const isFaq = element.is(".accordion-item");
    const isHeading = element.is("h1, h2, h3, h4, h5, h6, summary");
    if (isHeading || isFaq) {
      flush();
      const question = cleanText(element.find(".accordion-header").first().text()).replace(/\s+/g, " ");
      current.heading = isFaq ? question : cleanText(element.text());
      current.question = isFaq ? question : undefined;
      current.anchor = element.attr("id") ?? element.find(".accordion-collapse[id]").first().attr("id") ?? element.parents("section[id], details[id]").first().attr("id");
    }
    const content = isFaq ? element.find(".accordion-body").first() : element;
    const links = content.find("a[href]").add(content.filter("a[href]"));
    links.each((_, link) => {
      try {
        const url = new URL($(link).attr("href")!, sourceUrl);
        if (url.protocol === "https:" && !url.username && !url.password) {
          const title = cleanText($(link).text());
          if (!current.links?.some((entry) => entry.url === url.href)) current.links?.push({ title, url: url.href });
        }
      } catch { /* An unusable link does not change the source wording. */ }
    });
    if (element.is("tr") && (element.closest("table").find("[rowspan], [colspan]").length ||
        element.children("td, th").length !== element.closest("table").find("tr").first().children("td, th").length)) {
      if (!warnings.includes("html_table_needs_review")) warnings.push("html_table_needs_review");
      continue;
    }
    const cells = element.is("tr") ? element.children("td, th") : null;
    const blocks = content.clone();
    blocks.find("br").replaceWith("\n");
    blocks.find("p, li").after("\n");
    const original = cells ? cells.map((_, cell) => $(cell).text()).get().join("\t") : blocks.text();
    const text = cleanText(original).replace(/\s+/g, " ");
    if (isFaq && (!current.question || !text)) continue;
    if (text) {
      const rowHeadings = cells && element.children("td").length
        ? element.closest("table").find("tr").first().children("th") : null;
      const labelled = rowHeadings?.length === cells?.length && cells
        ? cells.map((i, cell) => `${cleanText(rowHeadings!.eq(i).text())}: ${cleanText($(cell).text())}`).get().join(" | ")
        : text;
      current.parts.push({ original, text: labelled, atomic: Boolean(cells) });
    }
    if (isFaq) flush();
  }
  flush();
  return { sections, original: root.text(), warnings, parserVersion: "cheerio-1/layout-1" };
}
