import assert from "node:assert/strict";
import { test } from "node:test";
import { developmentConfig, developmentVectorConfig } from "./development";

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://production.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "live-service-key",
  REGULATION_DEV_SUPABASE_URL: "https://isolated.supabase.co",
  REGULATION_DEV_SUPABASE_SERVICE_ROLE_KEY: "isolated-service-key",
  REGULATION_DEV_ACCESS_REFERENCE: "Operator assessment record",
  PINECONE_API_KEY: "test",
  PINECONE_INDEX_NAME: "export-regulations",
  PINECONE_PLAN: "starter",
  PINECONE_NAMESPACE: "public-regulations",
};

test("development authorization rejects the app database and reused credentials", () => {
  assert.equal(developmentConfig(env).url, "https://isolated.supabase.co");
  for (const patch of [
    { REGULATION_DEV_ACCESS_REFERENCE: "" },
    { REGULATION_DEV_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL + "/" },
    { REGULATION_DEV_SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY },
    { REGULATION_DEV_SUPABASE_URL: "https://not-supabase.example.com" },
  ]) assert.throws(() => developmentConfig({ ...env, ...patch }));
});

test("development vectors use a project-specific namespace and reject an app collision", () => {
  const namespace = developmentVectorConfig(env).namespace;
  assert.match(namespace, /^ditjen-pp-dev-/);
  assert.throws(() => developmentVectorConfig({ ...env, PINECONE_NAMESPACE: namespace }));
});
