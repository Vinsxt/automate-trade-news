import { titleText } from "../filters";
import type { DiscoveryLink, LegalRelationship, SourceAdapter } from "../types";

const main = "www.beacukai.go.id";
const file = "onewebfile.beacukai.go.id";
const guidancePaths = new Map(Object.entries({
  "/tata-laksana-ekspor": "procedure",
  "/faq-tatalaksana-ekspor": "faq",
  "/registrasi-kepabeanan": "procedure",
  "/mandatory-upload-dokap-peb": "guidance",
  "/undang-undang-pabean": "guidance",
} as const));

export const beacukai: SourceAdapter = {
  id: "djbc",
  hosts: [main, file],
  seeds: ["peta-situs", "tata-laksana-ekspor", "faq-tatalaksana-ekspor"].map((path) => `https://${main}/${path}`),
  categories: ["guidance", "procedure", "faq"],
  classify(url) {
    if (url.hostname !== main || url.search) return;
    if (url.pathname === "/peta-situs") return "LISTING";
    if (guidancePaths.has(url.pathname as Parameters<typeof guidancePaths.has>[0])) return "GUIDANCE_PAGE";
  },
  isDownload: (url) => url.hostname === file && /^\/cdn\/download\/file\/[a-f0-9]{24}$/i.test(url.pathname),
  inspect($, url, kind) {
    const links: DiscoveryLink[] = [];
    $("a[href]").each((_, anchor) => {
      const href = $(anchor).attr("href")!;
      try {
        if (beacukai.classify(new URL(href, url)) === "GUIDANCE_PAGE") links.push({ href, kind: "GUIDANCE_PAGE" });
      } catch { /* Ignore malformed external links. */ }
    });
    if (kind === "LISTING") return { links };
    const category = guidancePaths.get(url.pathname as Parameters<typeof guidancePaths.get>[0]);
    const title = titleText($("header h1, header h2, main h1, h1").first().text() || $("title").text());
    const sections = category === "faq"
      ? $(".accordion-item").map((_, item) => titleText($(item).text())).get()
      : $("main, header ~ section").map((_, section) => titleText($(section).text())).get();
    const guidance = [...new Set(sections.filter(Boolean))].join("\n\n");
    const relationships: LegalRelationship[] = $("h3").filter((_, heading) => /^dasar hukum$/i.test(titleText($(heading).text())))
      .next("ol, ul").find("li").map((_, item) => ({
        type: "references" as const, locator: "Dasar Hukum", identifier: titleText($(item).text()),
        href: $(item).find("a[href]").first().attr("href"),
      })).get().filter((relation) => relation.identifier);
    const pdfLinks = $("iframe[src]").map((_, frame) => $(frame).attr("src")).get();
    if (!category || !title || (!guidance && pdfLinks.length === 0)) return { links };
    return { links, document: { title, category, guidance, raw: {}, relationships, pdfLinks, authority: "Direktorat Jenderal Bea dan Cukai" } };
  },
};
