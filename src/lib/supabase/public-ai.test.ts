import assert from "node:assert/strict";
import test from "node:test";
import { createPublicAiClient } from "./public-ai";

test("production fails closed when only an operator credential is available", (t) => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = { NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-reader-key",
    SUPABASE_SERVICE_ROLE_KEY: "test-operator-key",
  };
  assert.throws(() => createPublicAiClient("production"), /not_configured/);
  const token = (role: string, exp = 4_000_000_000) => "header." + Buffer.from(JSON.stringify({ role, exp })).toString("base64url") + ".signature";
  process.env.PUBLIC_AI_SUPABASE_JWT = token("service_role");
  assert.throws(() => createPublicAiClient("production"), /invalid_public_ai_role/);
  process.env.PUBLIC_AI_SUPABASE_JWT = token("public_ai_runtime", 1);
  assert.throws(() => createPublicAiClient("production"), /invalid_public_ai_role/);
  process.env.PUBLIC_AI_SUPABASE_JWT = token("public_ai_runtime");
  assert.ok(createPublicAiClient("production"));
});
