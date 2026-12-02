import { approvedUrl, titleText, isRelevant } from "../filters";
import type { DiscoveryLink, LegalRelationship, SourceAdapter } from "../types";
import { scopedRepealFromNote } from "../../validity/relationships";
import { legislation, relationshipType } from "./common";

const base = "https://peraturan.bpk.go.id";
const institution = "Badan Pemeriksa Keuangan Republik Indonesia";
const regulationTypes = new Set(["42", "67"]);

export const bpk: SourceAdapter = {
  id: "bpk",
  hosts: ["peraturan.bpk.go.id"],
  seeds: [
    `${base}/Search?keywords=Kebijakan+dan+Pengaturan+Ekspor`,
    `${base}/Search?keywords=Kepabeanan+Ekspor`,
    `${base}/Details/260195/permendag-no-23-tahun-2023`,
    `${base}/Details/230762/pmk-no-155pmk042022`,
    `${base}/Details/351348/permendag-no-15-tahun-2026`,
    `${base}/Details/204854/permendag-no-19-tahun-2021`,
    `${base}/Jenis/2`,
  ],
  categories: ["legislation"],
  search: (topic) => `${base}/Search?${new URLSearchParams({ keywords: topic })}`,
  classify(url) {
    if (/^\/search\/?$/i.test(url.pathname) &&
        [...url.searchParams.keys()].every((key) => ["keywords", "p", "jenis"].includes(key)) &&
        (!url.searchParams.has("jenis") || regulationTypes.has(url.searchParams.get("jenis")!))) return "SEARCH_RESULTS";
    if (/^\/jenis\/2\/?$/i.test(url.pathname) && !url.search) return "LISTING";
    if (/^\/details\/\d+(?:\/[\w-]+)?\/?$/i.test(url.pathname)) return "REGULATION_DETAIL";
  },
  isDownload: (url) => /^\/(?:Home\/)?Download\/\d+\/[^/]+\.pdf$/i.test(url.pathname),
  inspect($, url, kind) {
    const links: DiscoveryLink[] = [];
    if (kind === "LISTING") {
      $("a.fw-bold[href^='/Search?jenis=']").each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        if (approvedUrl(bpk, href, url.href)) links.push({ href, kind: "SEARCH_RESULTS" });
      });
      return { links };
    }
    if (kind === "SEARCH_RESULTS") {
      const page = Number(url.searchParams.get("p") ?? "1");
      $(".pagination a[href]").each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        const next = approvedUrl(bpk, href, url.href);
        if (next && next.searchParams.get("keywords") === url.searchParams.get("keywords") &&
            next.searchParams.get("jenis") === url.searchParams.get("jenis") &&
            Number(next.searchParams.get("p")) === page + 1) links.push({ href, kind: "SEARCH_RESULTS" });
      });
      $(".fs-2.fw-bold a[href^='/Details/'], h4 a[href^='/Details/'], h3 a[href^='/Details/']").each((_, anchor) => {
        const title = titleText($(anchor).text());
        const card = $(anchor).closest(".card-body");
        const form = titleText(card.find(".fw-semibold a[href^='/Details/']").first().text());
        const subject = titleText(card.find(".badge.badge-light-primary").first().text());
        if (isRelevant({ title, type: form, subject })) links.push({ href: $(anchor).attr("href")!, kind: "REGULATION_DETAIL", title });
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
    $("h5.modal-title").filter((_, heading) => /^abstrak peraturan$/i.test(titleText($(heading).text())))
      .closest(".modal-content").find("tr").each((_, row) => {
        const cells = $(row).children("td");
        if (!/^catatan:?$/i.test(titleText(cells.first().text()))) return;
        cells.eq(1).find("li").each((_, note) => {
          const relation = scopedRepealFromNote(titleText($(note).text()));
          if (relation) relationships.push(relation);
        });
      });
    const pdfLinks = $("h4").filter((_, element) => /^file-file peraturan$/i.test(titleText($(element).text())))
      .closest(".card-body").find("a.download-file[data-kategori='Peraturan'][href]").map((_, element) => $(element).attr("href")).get();
    const document = legislation(raw, pdfLinks, relationships);
    return { links, document: document && { ...document, sourceInstitution: institution } };
  },
};
