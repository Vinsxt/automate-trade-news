import { approvedUrl, isRelevant, titleText } from "../filters";
import type { DiscoveryLink, LegalRelationship, SourceAdapter } from "../types";
import { instrumentKey } from "../../validity/relationships";
import { legislation, relationshipType } from "./common";

const base = "https://jdih.kemendag.go.id";
const institution = "Kementerian Perdagangan Republik Indonesia";

export const kemendag: SourceAdapter = {
  id: "kemendag",
  hosts: ["jdih.kemendag.go.id"],
  seeds: [`${base}/peraturan`, `${base}/peraturan/peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor`],
  categories: ["legislation"],
  search: (topic) => `${base}/peraturan?${new URLSearchParams({ search: topic })}`,
  classify(url) {
    if (url.pathname === "/peraturan" && [...url.searchParams.keys()].every((key) => ["page", "search", "groupreg", "tematik"].includes(key))) {
      return url.searchParams.has("search") ? "SEARCH_RESULTS" : "LISTING";
    }
    if (/^\/peraturan\/peraturan-[\w-]+$/i.test(url.pathname)) return "REGULATION_DETAIL";
  },
  isDownload: (url) => /^\/peraturan\/(?:download|stream)\/\d+\/\d+$/i.test(url.pathname) ||
    /^\/pdf\/Regulasi\/.+\.pdf$/i.test(url.pathname),
  inspect($, url, kind) {
    const links: DiscoveryLink[] = [];
    if (kind === "LISTING" || kind === "SEARCH_RESULTS") {
      $("a[href]").each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        const target = approvedUrl(kemendag, href, url.href);
        if (!target) return;
        const targetKind = kemendag.classify(target);
        if (!targetKind) return;
        const title = titleText($(anchor).text());
        if (targetKind === "REGULATION_DETAIL" ? isRelevant({ title }) :
          Number(target.searchParams.get("page")) === Number(url.searchParams.get("page") ?? "1") + 1 &&
          ["search", "groupreg", "tematik"].every((key) => target.searchParams.get(key) === url.searchParams.get(key))) {
          links.push({ href, kind: targetKind, title });
        }
      });
      return { links };
    }

    const raw: Record<string, string> = {};
    const relationships: LegalRelationship[] = [];
    $("table tr").each((_, row) => {
      const cells = $(row).children("th, td");
      if (cells.length !== 2) return;
      const label = titleText(cells.eq(0).text());
      const value = titleText(cells.eq(1).text());
      if (label && value && !/^keterangan (status|putusan)$/i.test(label)) raw[label.toLowerCase()] = value;
      const type = /^keterangan status$/i.test(label) ? relationshipType(value) : relationshipType(label);
      if (!type) return;
      const related = cells.eq(1).find("a[href]").length ? cells.eq(1).find("a[href]") : $(row).nextAll().first().find("a[href]");
      let found = false;
      related.each((_, anchor) => {
        const href = $(anchor).attr("href")!;
        const identifier = titleText($(anchor).text());
        const target = approvedUrl(kemendag, href, url.href);
        if (identifier && target && kemendag.classify(target) === "REGULATION_DETAIL") {
          found = true;
          relationships.push({ href: target.href, identifier, type, locator: `${label} (${value})` });
          links.push({ href: target.href, kind: "RELATED_REGULATION", title: identifier });
        }
      });
      if (!found && relationshipType(label) && instrumentKey(value)) relationships.push({ identifier: value, type, locator: label });
    });
    const pdfLinks: string[] = [];
    const annexLinks: string[] = [];
    $("a[href]").each((_, anchor) => {
      const href = $(anchor).attr("href")!;
      const label = titleText([$(anchor).text(), $(anchor).attr("title")].filter(Boolean).join(" "));
      if (!approvedUrl(kemendag, href, url.href, "pdf") || /\b(abstrak|evaluasi)\b/i.test(label)) return;
      if (/\blampiran\b/i.test(label)) annexLinks.push(href);
      else pdfLinks.push(href);
    });
    const document = legislation(raw, [...new Set(pdfLinks)], relationships);
    if (!document) return { links };
    if (/^kementerian perdagangan$/i.test(document.authority ?? "") &&
        /^peraturan menteri perdagangan\b/i.test(document.title) && /^peraturan menteri$/i.test(document.type ?? "")) {
      document.type = "Permendag";
    }
    return { links, document: { ...document, sourceInstitution: institution, annexLinks: [...new Set(annexLinks)] } };
  },
};
