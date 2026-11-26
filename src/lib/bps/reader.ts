import { cache } from "react";
import { createSupabaseReader } from "../supabase/reader";
import { bpsProductSchema } from "./exports";

export const readBpsRelease = cache(async (id?: string) => {
  let query = createSupabaseReader().from("bps_export_releases")
    .select("id,published_at,first_period,last_period");
  query = id ? query.eq("id", id) : query.order("published_at", { ascending: false }).order("id", { ascending: false }).limit(1);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error("BPS release could not be loaded");
  if (!data) return null;
  const [year, month] = data.last_period.split("-").map(Number);
  const stale = Date.now() - Date.UTC(year, month, 1) > 120 * 86_400_000;
  return { ...data, stale };
});

export const readBpsProduct = cache(async (release: string, hs6: string) => {
  const { data, error } = await createSupabaseReader().from("bps_export_products")
    .select("payload").eq("release_id", release).eq("hs6", hs6).maybeSingle();
  if (error) throw new Error("BPS export data could not be loaded");
  return data ? bpsProductSchema.parse(data.payload) : null;
});
