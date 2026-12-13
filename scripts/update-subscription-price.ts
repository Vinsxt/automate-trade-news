import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { calculateProPrice, fetchJisdorPublication, JisdorError, maxJisdorBytes, selectJisdorRate } from "../src/lib/pricing/jisdor";
import { jakartaPricingMonth } from "../src/lib/pricing/month";
import { finalizeMonthlyPrice, readStoredProPrice } from "../src/lib/pricing/price-records";
import { createSupabaseAdminClient } from "../src/lib/supabase/admin";

const args = parseArgs({ options: { "verify-source": { type: "boolean" }, month: { type: "string" }, "source-file": { type: "string" } } });
const currentMonth = jakartaPricingMonth();
const month = args.values.month ? args.values.month + "-01" : currentMonth;

async function run() {
  if (!z.iso.date().safeParse(month).success || month > currentMonth) throw new JisdorError("invalid_pricing_month");
  const db = args.values["verify-source"] ? null : createSupabaseAdminClient();
  const stored = db && await readStoredProPrice(db, month);
  if (stored?.status === "current") {
    console.log(JSON.stringify({ event: "subscription_price_already_finalized", ...stored.price }));
    return;
  }
  try {
    const file = args.values["source-file"];
    const xml = file ? await readFile(file, "utf8") : await fetchJisdorPublication(month);
    if (Buffer.byteLength(xml) > maxJisdorBytes) throw new JisdorError("jisdor_response_too_large");
    const fixing = selectJisdorRate(xml, month);
    const price = db ? await finalizeMonthlyPrice(db, month, fixing) : {
      pricing_month: month, price_idr: calculateProPrice(fixing.rate),
      rate_reference_date: fixing.date, usd_idr_rate: fixing.rate,
    };
    console.log(JSON.stringify({ event: db ? "subscription_price_finalized" : "subscription_price_source_verified", ...price }));
  } catch (error) {
    console.error(JSON.stringify({
      event: "subscription_price_update_failed", month,
      reason: error instanceof JisdorError ? error.message : "price_update_failed",
      fallback_month: stored?.status === "fallback" ? stored.price.pricing_month : null,
    }));
    process.exitCode = 1;
  }
}

run().catch((error: unknown) => {
  console.error(JSON.stringify({
    event: "subscription_price_update_failed", month,
    reason: error instanceof JisdorError ? error.message : "pricing_store_unavailable",
  }));
  process.exitCode = 1;
});
