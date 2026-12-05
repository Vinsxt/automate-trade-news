import "server-only";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseAdminClient } from "./admin";
import type { RegulationDatabase } from "../regulations/database.types";

const claims = z.object({ role: z.string(), exp: z.number().int() });

export function createPublicAiClient(pool: "local" | "production") {
  const token = process.env.PUBLIC_AI_SUPABASE_JWT?.trim();
  if (!token && pool === "local") return createSupabaseAdminClient();
  return createScopedClient(token, "public_ai_runtime");
}

export function createProductionRegulationClient(timedFetch?: typeof fetch) {
  return createScopedClient<RegulationDatabase>(process.env.REGULATION_SEARCH_SUPABASE_JWT?.trim(), "regulation_search", timedFetch);
}

function createScopedClient<Database = never>(token: string | undefined, role: string, timedFetch?: typeof fetch) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || !token || token.length > 8192) throw new Error("public_ai_database_not_configured");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error("invalid_public_ai_role");
  // This rejects accidental use of a broader credential. Supabase verifies the signature on every request.
  const configured = claims.safeParse(JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")));
  if (!configured.success || configured.data.role !== role || configured.data.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("invalid_public_ai_role");
  }
  return createClient<Database>(url, key, {
    accessToken: async () => token,
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: timedFetch },
  });
}
