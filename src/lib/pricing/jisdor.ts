import { load } from "cheerio";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { rateDateBefore } from "./month";

const jisdorUrl = "https://www.bi.go.id/biwebservice/wskursbi.asmx/getSubKursJisdor3";
export const maxJisdorBytes = 128_000;
const dateSchema = z.iso.date();

export class JisdorError extends Error {}

export function selectJisdorRate(xml: string, pricingMonth: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new JisdorError("unexpected_jisdor_format");
  const $ = load(xml, { xmlMode: true }, false);
  const dataset = $.root().children("DataSet");
  const diffgram = dataset.children().filter((_, tag) => tag.name === "diffgr:diffgram");
  if (dataset.attr("xmlns") !== "http://tempuri.org/" ||
      diffgram.attr("xmlns:diffgr") !== "urn:schemas-microsoft-com:xml-diffgram-v1") {
    throw new JisdorError("unexpected_jisdor_format");
  }

  const earliest = rateDateBefore(pricingMonth, 14);
  const rates = new Map<string, string>();
  diffgram.children("NewDataSet").children("Table").each((_, row) => {
    const field = (name: string) => {
      const value = $(row).children(name);
      if (value.length !== 1) throw new JisdorError("unexpected_jisdor_row");
      return value.text().trim();
    };
    // The official operation is USD/IDR. Its fixing has unit USD 1 and identical buy and sell values.
    if (field("mts_subkursasing") !== "USD" || !/^1(?:\.0+)?$/.test(field("nil_subkursasing"))) {
      throw new JisdorError("unexpected_jisdor_currency");
    }
    const date = /^([0-9-]+)T00:00:00(?:\.0+)?\+07:00$/.exec(field("tgl_subkursasing"))?.[1];
    if (!date || !dateSchema.safeParse(date).success) throw new JisdorError("invalid_jisdor_date");
    const rate = field("beli_subkursasing");
    if (!/^\d{1,6}\.\d{2}$/.test(rate) || +rate < 100 || +rate > 999999 || rate !== field("jual_subkursasing")) {
      throw new JisdorError("invalid_jisdor_rate");
    }
    if (date < earliest || date >= pricingMonth) return;
    if (rates.has(date) && rates.get(date) !== rate) throw new JisdorError("conflicting_jisdor_rates");
    rates.set(date, rate);
  });
  // The first day's fixing is published after midnight. The service's date is a label for that fixing.
  const date = Array.from(rates.keys()).sort().at(-1);
  if (!date) throw new JisdorError("missing_jisdor_cutoff_rate");
  return { date, rate: rates.get(date)! };
}

export function calculateProPrice(rate: string) {
  const rateInCents = Number(rate.replace(".", ""));
  return Math.floor((5 * rateInCents + 50_000) / 100_000) * 1_000;
}

export async function fetchJisdorPublication(month: string, fetcher = fetch, wait: (ms: number) => Promise<void> = delay) {
  const url = new URL(jisdorUrl);
  url.search = new URLSearchParams({
    mts: "USD", startDate: rateDateBefore(month, 14), endDate: rateDateBefore(month, 1),
  }).toString();
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetcher(url, {
        headers: { Accept: "text/xml, application/xml" }, redirect: "error", signal: AbortSignal.timeout(5_000),
      });
      if (response.status === 403 || response.status === 429) throw new JisdorError("jisdor_access_limited");
      if (!response.ok) throw new Error("jisdor_http_failure");
      if (!/^(?:text|application)\/xml(?:;|$)/i.test(response.headers.get("content-type") ?? "") || !response.body) {
        throw new JisdorError("unexpected_jisdor_format");
      }
      const decoder = new TextDecoder();
      let xml = "";
      let bytes = 0;
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        bytes += chunk.byteLength;
        if (bytes > maxJisdorBytes) throw new JisdorError("jisdor_response_too_large");
        xml += decoder.decode(chunk, { stream: true });
      }
      return xml + decoder.decode();
    } catch (error) {
      if (error instanceof JisdorError) throw error;
      if (attempt === 3) throw new JisdorError("jisdor_unavailable");
      await wait(1_000 * attempt);
    }
  }
}
