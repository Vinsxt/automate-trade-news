import { officialDate } from "../../validity/dates";
import type { CheerioAPI } from "cheerio";
import { approvedUrl, titleText } from "../filters";
import type { DiscoveryLink, GuidanceContent, LegalRelationship, SourceAdapter } from "../types";

const main = "www.beacukai.go.id";
const file = "onewebfile.beacukai.go.id";
const institution = "Direktorat Jenderal Bea dan Cukai";
const guidancePaths = new Map<string, "procedure" | "faq" | "guidance">(Object.entries({
  "/tata-laksana-ekspor": "procedure",
  "/faq-tatalaksana-ekspor": "faq",
  "/registrasi-kepabeanan": "procedure",
  "/mandatory-upload-dokap-peb": "guidance",
  "/undang-undang-pabean": "guidance",
}));

function officialLink(href: string, base: URL) {
  try {
    const url = new URL(href, base);
    if (url.protocol === "https:" && url.hostname.endsWith(".go.id") && !url.username && !url.password && !url.port) return url.href;
  } catch { /* Ignore malformed links. */ }
}

export const beacukai: SourceAdapter = {
  id: "djbc",
  hosts: [main, file],
  seeds: ["peta-situs", "tata-laksana-ekspor", "faq-tatalaksana-ekspor", "mandatory-upload-dokap-peb"]
    .map((path) => `https://${main}/${path}`),
  categories: ["guidance", "procedure", "faq"],
  classify(url) {
    if (url.hostname !== main || url.search) return;
    if (url.pathname === "/peta-situs") return "LISTING";
    if (guidancePaths.has(url.pathname)) return "GUIDANCE_PAGE";
  },
  isDownload: (url) => url.hostname === file && /^\/cdn\/download\/file\/[a-f0-9]{24}$/i.test(url.pathname),
  inspect($: CheerioAPI, url, kind) {
    const links: DiscoveryLink[] = [];
    if (kind === "LISTING") {
      $("a.sitemap-link[href]").each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        const target = approvedUrl(beacukai, href, url.href);
        if (target && beacukai.classify(target) === "GUIDANCE_PAGE") links.push({ href: target.href, kind: "GUIDANCE_PAGE" });
      });
      return { links };
    }

    const category = guidancePaths.get(url.pathname);
    const title = titleText($('meta[property="og:title"]').attr("content") ?? ($("head title").text() || $("header h2").first().text()));
    const basis = $("section h3").filter((_, heading) => /^dasar hukum$/i.test(titleText($(heading).text()))).first();
    const article = basis.parent();
    const faqRoot = $("section #accordionRental").first();
    const law = $("section h2").filter((_, heading) => /^undang-undang pabean$/i.test(titleText($(heading).text()))).closest("section").first();
    const content = article.add(faqRoot).add(law).clone();
    content.find("nav, footer, aside, script, style, svg, noscript").remove();

    const faq: GuidanceContent["faq"] = [];
    const questions = new Set<string>();
    content.find(".accordion-item").each((_, item) => {
      const question = titleText($(item).find(".accordion-header button").first().text());
      const answer = titleText($(item).find(".accordion-body").first().text());
      const key = `${question}\n${answer}`.toLowerCase();
      if (question && answer && !questions.has(key)) {
        questions.add(key);
        faq.push({ question, answer });
      }
    });

    const sections: GuidanceContent["sections"] = [];
    let section: GuidanceContent["sections"][number] | undefined;
    content.filter((_, element) => $(element).children("h3").length > 0).contents().each((_, node) => {
      const text = titleText($(node).text());
      if ($(node).is("h3")) {
        section = { heading: text, text: "" };
        sections.push(section);
      } else if (section && text) {
        section.text = [section.text, text].filter(Boolean).join("\n");
      }
    });

    const hyperlinks = new Map<string, string>();
    content.find("a[href]").each((_, anchor) => {
      const href = $(anchor).attr("href")!;
      const target = officialLink(href, url);
      if (target) hyperlinks.set(target, titleText($(anchor).text()));
      const page = approvedUrl(beacukai, href, url.href);
      if (page && page.href !== url.href && beacukai.classify(page) === "GUIDANCE_PAGE") {
        links.push({ href: page.href, kind: "GUIDANCE_PAGE" });
      }
    });

    const relationshipList = basis.nextUntil("h3", "ol, ul").first().children("li");
    const relationships: LegalRelationship[] = relationshipList.map((_, item) => {
      const href = $(item).find("a[href]").first().attr("href");
      return { type: "references" as const, locator: "Dasar Hukum", identifier: titleText($(item).text()),
        href: href ? officialLink(href, url) : undefined };
    }).get().filter((relation) => relation.identifier);
    const pdfLinks = [...new Set(content.find("iframe[src], a[href]").map((_, element) => {
      const href = $(element).attr("src") ?? $(element).attr("href");
      return href ? approvedUrl(beacukai, href, url.href, "pdf")?.href : undefined;
    }).get())];
    const guidance = [
      ...sections.map(({ heading, text }) => [heading, text].filter(Boolean).join("\n")),
      ...faq.map(({ question, answer }) => `${question}\n${answer}`),
    ].join("\n\n");
    if (!category || !title || (!guidance && pdfLinks.length === 0)) return { links };
    const published = $('meta[property="article:published_time"], meta[itemprop="datePublished"]').first().attr("content")
      ?? $("time[itemprop=datePublished]").first().attr("datetime");
    const updated = $('meta[property="article:modified_time"], meta[itemprop="dateModified"]').first().attr("content")
      ?? $("time[itemprop=dateModified]").first().attr("datetime");
    const publishedOn = officialDate(published);
    const updatedOn = officialDate(updated);
    return {
      links,
      document: {
        title, category, guidance, relationships,
        publishedOn: publishedOn ?? undefined, updatedOn: updatedOn ?? undefined,
        raw: { ...(published && { source_published: published }), ...(updated && { source_updated: updated }) }, pdfLinks, authority: institution, sourceInstitution: institution,
        guidanceContent: {
          sourceUrl: url.href, publishedAt: publishedOn, updatedAt: updatedOn, sections, faq,
          links: [...hyperlinks].map(([url, title]) => ({ title, url })),
        },
      },
    };
  },
};
