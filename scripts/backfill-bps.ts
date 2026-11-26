import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { aggregateExports, FIRST_BPS_YEAR, type BpsProduct } from "../src/lib/bps/exports";
import { createSupabaseAdminClient } from "../src/lib/supabase/admin";
import { PRODUCTS } from "../src/lib/trade/cohort";

const measure = z.number().finite().nonnegative().nullable();
const tradeRow = z.looseObject({
  kodehs: z.string(),
  pod: z.string(),
  ctr: z.string().min(1),
  tahun: z.coerce.number().int(),
  bulan: z.string().regex(/^\[(0[1-9]|1[0-2])\]/),
  value: measure,
  netweight: measure,
});
const envelope = z.object({
  status: z.literal("OK"),
  "data-availability": z.enum(["available", "list-not-available"]),
  data: z.unknown().optional(),
});
const pageInfo = z.object({ page: z.number().int().positive(), pages: z.number().int().positive() });
const hsCode = z.object({ id: z.string(), hs: z.string() });
const country = z.object({ id: z.string(), country: z.string() });

function hash(input: unknown) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function bpsClient(key: string) {
  return async (endpoint: string, params?: URLSearchParams) => {
    const url = new URL(`https://webapi.bps.go.id/v1/api/${endpoint}/key/${encodeURIComponent(key)}`);
    url.search = params?.toString() ?? "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(url, {
        redirect: "error", signal: AbortSignal.timeout(30000),
      }).catch(() => null);
      if (response?.ok) {
        const parsed = envelope.safeParse(await response.json().catch(() => null));
        if (!parsed.success) throw new Error("BPS rejected the request or returned an unexpected response");
        return parsed.data;
      }
      if (response && response.status !== 429 && response.status < 500) {
        throw new Error(`BPS rejected a request (HTTP ${response.status})`);
      }
      if (attempt < 2) {
        const retryAfter = response?.headers.get("retry-after");
        const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : 2 ** attempt;
        if (seconds > 60) throw new Error("BPS requested a longer retry delay; rerun the backfill later");
        await delay(seconds * 1000);
      }
    }
    throw new Error("BPS request could not be completed after three attempts");
  };
}

type RequestBps = ReturnType<typeof bpsClient>;
async function list<T>(request: RequestBps, model: string, schema: z.ZodType<T>, filters: Record<string, string>) {
  const result: T[] = [];
  for (let page = 1; page <= 30; page++) {
    const body = await request(`list/model/${model}`, new URLSearchParams({ ...filters, page: String(page), limit: "250" }));
    const data = z.tuple([pageInfo, z.array(schema)]).safeParse(body.data);
    if (body["data-availability"] !== "available" || !data.success || data.data[0].page !== page) {
      throw new Error(`BPS returned an invalid ${model} master page`);
    }
    result.push(...data.data[1]);
    if (page >= data.data[0].pages) return result;
  }
  throw new Error(`BPS ${model} master pagination exceeded the request limit`);
}

function monthOf(row: z.infer<typeof tradeRow>) {
  return `${row.tahun}-${row.bulan.slice(1, 3)}`;
}

async function main() {
  const key = process.env.BPS_API_KEY?.trim();
  if (!key) throw new Error("Set BPS_API_KEY in .env.local before running the backfill");
  const request = bpsClient(key);
  const db = createSupabaseAdminClient();
  const [countryMaster, { data: current, error: currentError }] = await Promise.all([
    list(request, "country", country, {}),
    db.from("bps_export_releases").select("first_period,last_period").order("published_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (currentError) throw new Error("The BPS database migration must be applied before backfilling");

  const latestYear = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date()));
  const officialLabels = new Map(countryMaster.map(row => [row.country.trim().toUpperCase(), row.id]));
  const displayNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const productCodes = new Map<string, string[]>();
  for (const hs6 of Object.keys(PRODUCTS)) {
    const master = await list(request, "hs-code", hsCode, { type: "2", keyword: hs6 });
    const codes = [...new Set(master.filter(row => row.hs === "hs2022" && row.id.startsWith(hs6) && /^\d{8}$/.test(row.id)).map(row => row.id))].sort();
    if (!codes.length) throw new Error(`BPS has no HS 2022 master codes for ${hs6}`);
    productCodes.set(hs6, codes);
  }

  const inputIds = new Set<string>();
  async function load(year: number, code: string) {
    if (year < latestYear - 1 && !process.argv.includes("--refresh-history")) {
      const { data, error } = await db.from("bps_export_inputs").select("id,rows")
        .eq("year", year).eq("hs_code", code).order("retrieved_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error(`Could not read the BPS checkpoint for ${year} HS ${code}`);
      if (data && data.rows.length) {
        inputIds.add(data.id);
        return z.array(tradeRow).parse(data.rows);
      }
    }

    const body = await request(`dataexim/sumber/1/periode/1/kodehs/${code}/jenishs/${code.length === 2 ? 1 : 2}/tahun/${year}`);
    if (body["data-availability"] === "list-not-available") {
      if (Array.isArray(body.data) && body.data.length) throw new Error(`Conflicting BPS availability for ${year} HS ${code}`);
      return [];
    }
    const parsed = z.array(tradeRow).nonempty().safeParse(body.data);
    if (!parsed.success || parsed.data.some(row => row.tahun !== year || !row.kodehs.startsWith(`[${code}]`))) {
      throw new Error(`BPS returned unexpected rows for ${year} HS ${code}`);
    }
    const rows = parsed.data;
    const id = hash([year, code, rows]);
    const { error } = await db.from("bps_export_inputs").upsert({ id, year, hs_code: code, rows }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(`Could not save the BPS checkpoint for ${year} HS ${code}`);
    inputIds.add(id);
    return rows;
  }

  const products: Record<string, BpsProduct> = Object.fromEntries(
    [...productCodes.keys()].map(code => [code, { periods: [], observations: [], countries: {} }]),
  );
  const allPeriods: string[] = [];
  for (let year = FIRST_BPS_YEAR; year <= latestYear; year++) {
    const periods = [...new Set((await load(year, "09")).map(monthOf))].sort();
    if (!periods.length) {
      console.log(`${year}: BPS has no monthly coverage.`);
      continue;
    }
    if (periods.some((period, index) => Number(period.slice(5)) !== index + 1) ||
        (year < latestYear && periods.length !== 12)) throw new Error(`BPS returned incomplete national month coverage for ${year}`);
    const knownMonths = new Set(periods);
    allPeriods.push(...periods);
    for (const [hs6, codes] of productCodes) {
      const product = products[hs6];
      const observations: BpsProduct["observations"] = [];
      for (const code of codes) {
        for (const row of await load(year, code)) {
          const period = monthOf(row);
          if (!knownMonths.has(period)) throw new Error(`BPS ${hs6} coverage extends beyond the validated national periods`);
          const sourceName = row.ctr.trim();
          const countryId = officialLabels.get(sourceName.toUpperCase());
          const id = countryId ?? sourceName.toUpperCase();
          product.countries[id] = countryId && /^[A-Z]{2}$/.test(countryId) ? displayNames.of(countryId) ?? sourceName : sourceName;
          observations.push([period, id, row.value, row.netweight]);
        }
      }
      if (!observations.length) throw new Error(`BPS returned no exports for HS ${hs6} in ${year}; release was not published`);
      product.periods.push(...periods);
      product.observations.push(...aggregateExports(observations));
    }
    console.log(`${year}: validated ${periods.length} months across ${productCodes.size} products.`);
  }
  const first = allPeriods[0];
  const last = allPeriods.at(-1);
  if (!first || !last || (current && (first > current.first_period || last < current.last_period))) {
    throw new Error("BPS returned no new publishable coverage or less coverage than the current release");
  }
  const ids = [...inputIds].sort();
  const releaseId = hash([first, last, ids, products]);
  const { data: published, error } = await db.rpc("publish_bps_export_release", {
    release_id: releaseId, first_month: first, last_month: last, inputs: ids, products,
  });
  if (error) throw new Error(`Failed to publish the BPS release (${error.code})`);
  console.log(`${published ? "Published" : "Already published"} BPS release ${releaseId}, ${first} to ${last}.`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "BPS backfill failed");
  process.exitCode = 1;
});
