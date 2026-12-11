import type { DiscoveredDocument, SourceAdapter } from "./types";

const tracking = /^(?:utm_\w+|gclid|fbclid|msclkid|trk)$/i;
const privateRoute = /\/(?:admin|identity|account|manage|cms|login|signin|sign-in|logout|register|auth)(?:\/|$)/i;
const media = /\.(?:png|jpe?g|svg|gif|webp|ico|mp4|mp3|avi|mov|css|js)$/i;

export function approvedUrl(adapter: SourceAdapter, input: string, base?: string, purpose: "page" | "pdf" | "robots" = "page") {
  if (!input || input.length > 2048 || /[\\\u0000-\u001f]/.test(input)) return undefined;
  let url: URL;
  try {
    url = new URL(input, base);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !adapter.hosts.includes(url.hostname) || privateRoute.test(url.pathname) ||
      /%(?:2f|5c|00)/i.test(url.pathname) || media.test(url.pathname)) return undefined;

  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (tracking.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();

  if (purpose === "robots") return url.pathname === "/robots.txt" && !url.search ? url : undefined;
  if (purpose === "pdf") return adapter.isDownload(url) ? url : undefined;
  const kind = adapter.classify(url);
  return kind && !adapter.isDownload(url) ? url : undefined;
}

export function titleText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const exportSignals = /\b(?:(?:di)?ekspor\w*|eksportir\w*|kepabeanan|bea keluar|bea cukai|lartas|(?:surat|dokumen) keterangan asal|certificate of origin|laporan surveyor|karantina|tarif kepabeanan|pemberitahuan pabean|undang-undang pabean|peb|hs code|standar nasional indonesia (?:untuk )?ban secara wajib)\b/i;
const regional = /\b(?:perda|pergub|perbup|perwali|gubernur|bupati|wali kota|pemerintah daerah)\b/i;

export function isRelevant(
  candidate: Pick<DiscoveredDocument, "title" | "subject" | "description" | "authority" | "type" | "guidance">,
  related = false,
) {
  if (regional.test([candidate.title, candidate.authority, candidate.type].filter(Boolean).join(" "))) return false;
  const evidence = [candidate.title, candidate.subject, candidate.description, candidate.guidance].filter(Boolean).join(" ");
  return related || exportSignals.test(evidence) ||
    (/\b(?:perdagangan|keuangan)\b/i.test(candidate.authority ?? "") &&
      /\b(?:pabean|barang kiriman|perizinan berusaha)\b/i.test(evidence));
}
