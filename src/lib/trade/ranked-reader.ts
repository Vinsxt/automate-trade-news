import { z } from "zod";
import { createSupabaseReader } from "@/lib/supabase/reader";

export async function readRankedRelease(hs6: string) {
  const { data, error } = await createSupabaseReader().from("trade_snapshots")
    .select("id,published_at").eq("ranked_summary->>hs6", hs6).not("published_at", "is", null)
    .order("published_at", { ascending: false }).order("id").limit(1).maybeSingle();

  if (error) throw new Error("Could not load the published ranking");
  return data?.published_at ? { id: data.id as string, publishedAt: data.published_at as string } : null;
}

export async function readRankedImportSeries(snapshotId: string) {
  const { data, error } = await createSupabaseReader().from("trade_ranked_details")
    .select("reporter_code,imports:dashboard->imports").eq("snapshot_id", snapshotId);
  if (error) throw new Error("Could not load published import histories");
  const rows = z.array(z.object({
    reporter_code: z.number().int(),
    imports: z.array(z.object({ period: z.string(), importValue: z.number().nullable() })).nullable(),
  })).parse(data);
  return new Map(rows.map(row => [row.reporter_code, row.imports ?? []]));
}
