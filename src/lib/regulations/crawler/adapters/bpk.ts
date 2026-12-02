import { approvedUrl, titleText, isRelevant } from "../filters";
import type { DiscoveryLink, LegalRelationship, SourceAdapter } from "../types";
import { legislation, relationshipType } from "./common";

const base = "https://peraturan.bpk.go.id";

export const bpk: SourceAdapter = {
  id: "bpk",
  hosts: ["peraturan.bpk.go.id"],
  seeds: [
    `${base}/Search?keywords=Kebijakan+dan+Pengaturan+Ekspor`,
    `${base}/Search?keywords=Kepabeanan+Ekspor`,
    `${base}/Details/260195/permendag-no-23-tahun-2023`,
    `${base}/Details/230762/pmk-no-155pmk042022`,
  ],
  categories: ["legislation"],
  search: (topic) => `${base}/Search?${new URLSearchParams({ keywords: topic })}`,
  classify(url) {
    if (/^\/search\/?$/i.test(url.pathname) && [...url.searchParams.keys()].every((key) => ["keywords", "p"].includes(key))) return "SEARCH_RESULTS";
    if (/^\/jenis\/2\/?$/i.test(url.pathname) && !url.search) return "LISTING";
    if (/^\/details\/\d+(?:\/[\w-]+)?\/?$/i.test(url.pathname)) return "REGULATION_DETAIL";
  },
  isDownload: (url) => /^\/(?:Home\/)?Download\/\d+\/[^/]+\.pdf$/i.test(url.pathname),
  inspect($, url, kind) {
    const links: DiscoveryLink[] = [];
    if (kind === "SEARCH_RESULTS" || kind === "LISTING") {
      const page = Number(url.searchParams.get("p") ?? "1");
      $(".pagination a[href]").each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        const next = approvedUrl(bpk, href, url.href);
        if (next && next.searchParams.get("keywords") === url.searchParams.get("keywords") &&
            Number(next.searchParams.get("p")) === page + 1) links.push({ href, kind: "SEARCH_RESULTS" });
      });
      $(".fs-2.fw-bold a[href^='/Details/'], h4 a[href^='/Details/'], h3 a[href^='/Details/']").each((_, anchor) => {
        const title = titleText($(anchor).text());
        const form = titleText($(anchor).closest(".card-body").find(".fw-semibold a[href^='/Details/']").first().text());
        if (isRelevant({ title, type: form })) links.push({ href: $(anchor).attr("href")!, kind: "REGULATION_DETAIL", title });
      });
      return { links };
    }

    const raw: Record<string, string> = {};
    $(".row").each((_, row) => {
      const cells = $(row).children();
      if (cells.length !== 2 || !cells.eq(0).is(".col-lg-3.fw-bold") || !cells.eq(1).is(".col-lg-9")) return;
      const key = titleText(cells.eq(0).text()).toLowerCase();
      const value = titleText(cells.eq(1).text());
      if (key && value) raw[key] = value;
    });

    const relationships: LegalRelationship[] = [];
    $("h4").filter((_, element) => /^status peraturan$/i.test(titleText($(element).text())))
      .closest(".card-body").find(".fw-semibold.bg-light-primary").each((_, label) => {
        const locator = titleText($(label).text());
        const type = relationshipType(locator);
        if (!type) return;
        $(label).parent().next().find("li").each((_, item) => {
          const identifier = titleText($(item).text());
          const href = $(item).find("a[href^='/Details/']").first().attr("href");
          if (identifier) relationships.push({ type, locator, identifier, href });
          if (href) links.push({ href, kind: "RELATED_REGULATION", title: identifier });
        });
      });
    const pdfLinks = $("a.download-file[href]").map((_, element) => $(element).attr("href")).get();
    return { links, document: legislation(raw, pdfLinks, relationships) };
  },
};
