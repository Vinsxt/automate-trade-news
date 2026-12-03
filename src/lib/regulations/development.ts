import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { RegulationDatabase } from "./database.types";
import { vectorConfig } from "./vectors/pinecone";

type Environment = Record<string, string | undefined>;

function projectOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    if (url.username || url.password || url.hash || url.search || url.pathname !== "/") return;
    if (url.protocol === "https:" && !url.port && /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)) return url.origin;
    if (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return `http://localhost:${url.port || "80"}`;
    }
  } catch { return; }
}

export function developmentConfig(env: Environment = process.env) {
  const reference = env.REGULATION_DEV_ACCESS_REFERENCE?.trim();
  if (!reference || reference.length > 240) throw new Error("registry_development_access_unreviewed");
  const isolation = projectOrigin(env.REGULATION_DEV_SUPABASE_URL);
  const application = projectOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const key = env.REGULATION_DEV_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!isolation || !application || isolation === application || !key || key === env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    throw new Error("registry_development_database_required");
  }
  return { url: new URL(env.REGULATION_DEV_SUPABASE_URL!.trim()).origin, key, reference, isolation };
}

export function developmentClient(config = developmentConfig()) {
  return createClient<RegulationDatabase>(config.url, config.key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function developmentVectorConfig(env: Environment = process.env) {
  const { isolation } = developmentConfig(env);
  const namespace = `ditjen-pp-dev-${createHash("sha256").update(isolation).digest("hex").slice(0, 16)}`;
  if (namespace === env.PINECONE_NAMESPACE) throw new Error("registry_development_namespace_conflict");
  return vectorConfig({ ...env, PINECONE_NAMESPACE: namespace });
}
