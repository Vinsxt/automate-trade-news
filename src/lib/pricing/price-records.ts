import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const storedPrice = z.object({
  pricing_month: z.iso.date(),
  price_idr: z.number().int().positive().multipleOf(1000),
  effective_at: z.iso.datetime({ offset: true }),
  rate_reference_date: z.iso.date(),
});

export async function readStoredProPrice(db: SupabaseClient, month: string) {
  const { data, error } = await db.from("monthly_subscription_prices")
    .select("pricing_month,price_idr,effective_at,rate_reference_date")
    .lte("pricing_month", month).order("pricing_month", { ascending: false }).limit(1)
    .abortSignal(AbortSignal.timeout(3_000)).maybeSingle();
  if (error) throw new Error("pricing_store_unavailable");
  if (!data) return { status: "unavailable" } as const;
  const price = storedPrice.parse(data);
  return { status: price.pricing_month === month ? "current" : "fallback", price } as const;
}

export async function finalizeMonthlyPrice(db: SupabaseClient, month: string, fixing: { date: string; rate: string }) {
  const { error } = await db.from("monthly_subscription_prices").upsert({
    pricing_month: month, usd_idr_rate: fixing.rate, rate_reference_date: fixing.date,
  }, { onConflict: "pricing_month", ignoreDuplicates: true }).abortSignal(AbortSignal.timeout(5_000));
  if (error) throw new Error("pricing_store_write_failed");
  const saved = await readStoredProPrice(db, month);
  if (saved.status !== "current") throw new Error("pricing_store_write_failed");
  return saved.price;
}
