import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { regulationSearchRuntime } from "./runtime";

test("private research requires the loopback launcher, an allowed request, and the development namespace", () => {
  const original = process.env;
  const signal = new AbortController().signal;
  const runtime = (headers: HeadersInit = { host: "localhost:3000" }) =>
    regulationSearchRuntime(new NextRequest("http://localhost:3000/api/regulations/ask?development=true", { headers }), signal);
  try {
    process.env = {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
      PINECONE_NAMESPACE: "indonesia-export-regulations-dev",
      NODE_ENV: "development",
    };
    assert.equal(runtime({ host: "localhost:3000", "x-node-env": "development", "x-trade-local-dev-port": "3000" }).denied, 503);
    process.env.TRADE_LOCAL_DEV_PORT = "3000";
    assert.equal(runtime().denied, 503);
    process.env.TRADE_LOCAL_GUEST_SECRET = "01".repeat(32);

    for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) {
      const admitted = runtime({ host, origin: `http://${host}` });
      assert.equal(admitted.denied, null);
      assert.ok(admitted.db);
      assert.ok(admitted.localSession?.guest.guestId);
    }
    for (const headers of [
      { host: "preview.example.com" },
      { host: "localhost:3001" },
      { host: "localhost:3000", origin: "https://preview.example.com" },
      { host: "localhost:3000", "sec-fetch-site": "cross-site" },
      { host: "localhost:3000", "x-forwarded-host": "preview.example.com" },
      { host: "localhost:3000", "x-forwarded-for": "192.0.2.1" },
    ]) assert.equal(runtime(new Headers(Object.entries(headers))).denied, 403);

    process.env.VERCEL_ENV = "preview";
    assert.equal(runtime().denied, 503);
    delete process.env.VERCEL_ENV;
    process.env = { ...process.env, NODE_ENV: "production" };
    assert.equal(runtime().denied, 503);

    process.env = { ...process.env, NODE_ENV: "development", PINECONE_NAMESPACE: "indonesia-export-regulations-prod" };
    assert.equal(runtime().denied, 503);
  } finally {
    process.env = original;
  }
});
