import { PRODUCTS } from "../../../trade/cohort";
import { productMention } from "../../products";
import { instrumentKey } from "../../validity/relationships";
import { approvedUrl, isRelevant, titleText } from "../filters";
import type { DiscoveryLink, LegalRelationship, SourceAdapter } from "../types";
import { legislation, relationshipType } from "./common";

const base = "https://peraturan.go.id";
const keyword = "PeraturanSearch[idglobal]";
const maxPage = 2;
const topicPattern = /^[\p{L}\p{N} .()/-]{2,100}$/u;
const subjects = [
  ["export-policy", "Kebijakan dan Pengaturan Ekspor", /kebijakan.*ekspor|pengaturan ekspor|tata kelola ekspor|\bketentuan ekspor\b/i],
  ["customs", "Tata Laksana Ekspor", /tata laksana.*ekspor|kepabeanan|pemeriksaan pabean|angkut (?:terus|lanjut)/i],
  ["customs", "Kepabeanan", /undang-undang pabean|manifest/i],
  ["documentation", "Pemberitahuan Ekspor Barang", /pemberitahuan (?:pabean )?ekspor|pemberitahuan.*ekspor barang/i],
  ["documentation", "PEB", /\bpeb\b/i],
  ["licensing", "Persetujuan Ekspor", /persetujuan ekspor|perizinan.*ekspor|izin.*ekspor/i],
  ["licensing", "Eksportir Terdaftar", /eksportir terdaftar/i],
  ["duties", "Bea Keluar", /bea (?:keluar|ekspor)|harga (?:patokan|referensi).*ekspor/i],
  ["restrictions", "Larangan Ekspor", /larangan.*ekspor|dilarang.*diekspor|dilarang untuk diekspor/i],
  ["restrictions", "Pembatasan Ekspor", /pembatasan.*ekspor|ekspor.*dibatasi/i],
  ["documentation", "Surat Keterangan Asal", /surat keterangan asal|dokumen keterangan asal|certificate of origin/i],
  ["documentation", "Dokumen Ekspor", /dokumen.*ekspor|laporan surveyor/i],
  ["quarantine", "Jenis Komoditas Wajib Periksa", /jenis komoditas wajib periksa karantina|peraturan pelaksanaan undang-undang.*karantina hewan/i],
  ["quarantine", "Pengeluaran Media Pembawa", /pengeluaran media pembawa|tindakan karantina di lintas batas negara/i],
  ["certification", "Standar Nasional Indonesia untuk Ban", /standar nasional indonesia (?:untuk )?ban secara wajib/i],
  ["export-proceeds", "Devisa Hasil Ekspor", /devisa hasil ekspor/i],
  ["parcels", "Ekspor Barang Kiriman", /ekspor barang kiriman|barang kiriman.*ekspor/i],
  ["export-policy", "Ekspor", /ekspor.*(?:komoditas|kelapa sawit|batu bara|emas|produk|pertanian|perikanan|kehutanan)|(?:komoditas|produk|ketentuan).*ekspor/i],
] as const;

export function registryTopics(title: string) {
  if (/\b(?:impor|importir)\b/i.test(title) && !/\b(?:ekspor|diekspor|eksportir)\b/i.test(title)) return [];
  return [...new Set([
    ...subjects.filter(([, , pattern]) => pattern.test(title)).map(([category]) => category),
    ...(/\b(?:ekspor|eksportir|diekspor|bea keluar|laporan surveyor|karantina)\b/i.test(title)
      && Object.keys(PRODUCTS).some((code) => productMention(title, code)) ? ["priority-product"] : []),
  ])];
}

const query = (topic: string) => `${base}/cariglobal?${new URLSearchParams({ [keyword]: topic })}`;
const detailPath = /^\/id\/[a-z0-9][a-z0-9._-]*\/?$/i;
const foundationalInstruments = new Set(["uu:10:1995", "uu:17:2006", "uu:7:2014", "pp:29:2021"]);
const additionalRelations: Record<string, LegalRelationship["type"]> = {
  "diubah oleh": "amended_by", "dicabut oleh": "revoked_by", "diganti oleh": "replaced_by",
  "melaksanakan amanat peraturan": "implements",
};

export const ditjenPp: SourceAdapter = {
  id: "ditjen_pp",
  hosts: ["peraturan.go.id"],
  seeds: subjects.map(([, topic]) => query(topic)),
  categories: ["legislation"],
  search: query,
  candidateKey(document) {
    const key = instrumentKey(`${document.type} ${document.number} Tahun ${document.year}`);
    if (key && document.authority && key === instrumentKey(document.title)) {
      return `${document.authority.toLowerCase()}:${key}`;
    }
  },
  classify(url) {
    if (url.pathname === "/cariglobal" && [...url.searchParams.keys()].every((key) => key === keyword || key === "page") &&
        url.searchParams.getAll(keyword).length === 1 && topicPattern.test(url.searchParams.get(keyword)!) &&
        url.searchParams.getAll("page").length <= 1 && /^[12]$/.test(url.searchParams.get("page") ?? "1")) return "SEARCH_RESULTS";
    if (!url.search && detailPath.test(url.pathname) && !/^\/id\/(?:perda|pergub|perbup|perwali)-/i.test(url.pathname)) return "REGULATION_DETAIL";
  },
  isDownload: (url) => !url.search && /^\/files\d*\/[^/]+\.pdf$/i.test(url.pathname),
  inspect($, url, kind) {
    const links: DiscoveryLink[] = [];
    if (kind === "SEARCH_RESULTS") {
      const next = $(".pagination li.next a[href]").first().attr("href");
      const page = Number(url.searchParams.get("page") ?? 1);
      const target = next && approvedUrl(ditjenPp, next, url.href);
      if (target && page < maxPage && Number(target.searchParams.get("page")) === page + 1 &&
          target.searchParams.get(keyword) === url.searchParams.get(keyword)) {
        links.push({ href: target.href, kind: "SEARCH_RESULTS" });
      }
      const details = new Map<string, DiscoveryLink>();
      $(".strip a[title='lihat detail'][href]").each((_, anchor) => {
        const href = approvedUrl(ditjenPp, $(anchor).attr("href")!, url.href);
        const title = titleText($(anchor).text());
        const heading = titleText($(anchor).closest(".strip").find(".wrapper > p").first().text());
        if (href && ditjenPp.classify(href) === "REGULATION_DETAIL" && !/^\/id\/perda-/i.test(href.pathname) &&
            isRelevant({ title, type: heading }) && registryTopics(title).length) {
          details.set(href.href, { href: href.href, kind: "REGULATION_DETAIL", title });
        }
      });
      return { links: [...links, ...[...details.values()].slice(0, 6)] };
    }

    const raw: Record<string, string> = {};
    const pdfLinks: string[] = [];
    raw.judul = titleText($("#description h1").first().text());
    $("#description table tr").each((_, row) => {
      const key = titleText($(row).find("th").first().text()).toLowerCase();
      const cell = $(row).find("td").first();
      if (key) raw[key] = titleText(cell.text());
      if (key === "dokumen peraturan") cell.find("a[href]").each((_, anchor) => {
        const href = approvedUrl(ditjenPp, $(anchor).attr("href")!, url.href, "pdf");
        if (href) pdfLinks.push(href.href);
      });
    });
    raw.bentuk = titleText(raw.judul.split(/\s+nomor\s+/i)[0] ?? "");
    raw["t.e.u."] = raw.pemrakarsa;
    raw.subjek = raw.tentang;
    raw["tanggal penetapan"] = raw["ditetapkan tanggal"] ?? raw["tanggal penetapan"];

    const relationships: LegalRelationship[] = [];
    $("#reviews .card").each((_, card) => {
      const header = titleText($(card).find(".card-header").text()).toLowerCase();
      if (!["hubungan antar peraturan", "dasar hukum"].includes(header)) return;
      let label = header === "dasar hukum" ? header : "";
      $(card).find(".card-body").children().each((_, node) => {
        if ($(node).is("b")) label = titleText($(node).text()).toLowerCase().replace(/\s*:\s*$/, "");
        const type = additionalRelations[label] ?? relationshipType(label);
        if (!type || !$(node).is("ul,ol")) return;
        $(node).children("li").each((_, item) => {
          const anchor = $(item).find("a[href]").first();
          const identifier = titleText(anchor.text()) || titleText($(item).text());
          const target = anchor.attr("href");
          const href = target && approvedUrl(ditjenPp, target, url.href);
          if (identifier) relationships.push({ identifier, type, locator: label, href: href ? href.href : undefined });
        });
      });
    });
    const document = legislation(raw, [...new Set(pdfLinks)], relationships);
    const follow = relationships.filter((edge) => edge.href && ["amends", "amended_by", "revokes", "revoked_by", "replaces", "replaced_by"].includes(edge.type));
    follow.push(...relationships.filter((edge) => edge.href && ["implements", "references"].includes(edge.type) &&
      (foundationalInstruments.has(instrumentKey(edge.identifier) ?? "") || registryTopics(edge.identifier).length > 0)));
    for (const edge of follow.slice(0, 3)) links.push({ href: edge.href!, kind: "RELATED_REGULATION", title: edge.identifier });
    const legalStatus = /^tidak berlaku\s+dicabut oleh\b/i.test(document?.legalStatus ?? "") ? "Dicabut" : document?.legalStatus;
    return { links, document: document && { ...document, legalStatus, sourceInstitution: "Direktorat Jenderal Peraturan Perundang-undangan" } };
  },
};
