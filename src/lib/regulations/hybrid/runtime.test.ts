import assert from "node:assert/strict";
import test from "node:test";
import { regulationSearchRuntime } from "./runtime";

test("private corpus credentials require the development server, explicit opt-in, and the protected caller", () => {
  const original = process.env;
  const signal = new AbortController().signal;
  try {
    process.env = {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-publishable-key",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
      PINECONE_NAMESPACE: "indonesia-export-regulations-dev",
      NODE_ENV: "development",
    };
    assert.equal(regulationSearchRuntime(signal, true), null);

    process.env.REGULATION_SEARCH_DEVELOPMENT = "true";
    assert.ok(regulationSearchRuntime(signal, true));
    assert.equal(regulationSearchRuntime(signal), null);

    process.env.PINECONE_NAMESPACE = "indonesia-export-regulations";
    assert.equal(regulationSearchRuntime(signal, true), null);

    process.env = { ...process.env, NODE_ENV: "production", PINECONE_NAMESPACE: "indonesia-export-regulations-dev" };
    assert.equal(regulationSearchRuntime(signal, true), null);

    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.REGULATION_SEARCH_SUPABASE_JWT = "test-search-jwt";
    assert.ok(regulationSearchRuntime(signal, true));
  } finally {
    process.env = original;
  }
});
