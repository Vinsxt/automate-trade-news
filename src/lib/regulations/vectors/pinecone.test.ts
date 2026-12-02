import assert from "node:assert/strict";
import test from "node:test";
import { dimension, embeddingInput, embeddingModel, openPinecone, vectorConfig } from "./pinecone";

const config = vectorConfig({
  PINECONE_API_KEY: "test-key", PINECONE_INDEX_NAME: "export-regulations", PINECONE_NAMESPACE: "regulations-test", PINECONE_PLAN: "starter",
});
const description = {
  name: config.index, host: "test.svc.pinecone.io", status: { ready: true, state: "Ready" },
  schema: { fields: { _values: { type: "dense_vector", metric: "cosine", dimension } } },
  deployment: { deployment_type: "managed", cloud: "aws", region: "us-east-1" },
  read_capacity: { mode: "OnDemand" },
};
const model = { model: embeddingModel, type: "embed", vector_type: "dense", default_dimension: dimension,
  supported_parameters: [], supported_metrics: ["cosine"], supported_on: ["standalone_inference"], max_batch_size: 96 };

test("prepares normalized passage/query input without duplicating the provider prefix", () => {
  const passage = embeddingInput("passage: Ketentuan e\u0301kspor", "passage", (text) => {
    assert.equal(text, "passage: Ketentuan ékspor");
    return 12;
  });
  assert.equal(passage.text, "Ketentuan ékspor");
  assert.notEqual(passage.hash, embeddingInput("Ketentuan ékspor", "query", () => 12).hash);
  assert.throws(() => embeddingInput("uji", "query", () => 508), /embedding_input_outside_limit/);
  assert.throws(() => embeddingInput("uji", "passage", () => 2), /missing_passage_context/);
  assert.throws(() => vectorConfig({ PINECONE_API_KEY: "private" }), (error) =>
    error instanceof Error && error.message.includes("PINECONE_PLAN") && !error.message.includes("private"));
});

test("installed SDK sends standalone inference against the 2026-07 API and prohibits truncation", async () => {
  const modes: string[] = [];
  const fake: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-pinecone-api-version"), "2026-07");
    if (url.pathname.startsWith("/models/")) return Response.json(model);
    if (url.pathname.startsWith("/indexes/")) return Response.json(description);
    assert.equal(url.pathname, "/embed");
    const request = JSON.parse(String(init?.body));
    assert.equal(request.parameters.truncate, "NONE");
    assert.equal(request.model, embeddingModel);
    assert.deepEqual(request.inputs, [{ text: "Aturan ekspor" }]);
    modes.push(request.parameters.input_type);
    return Response.json({ model: embeddingModel, vector_type: "dense", usage: { total_tokens: 8 },
      data: [{ vector_type: "dense", values: Array.from({ length: dimension }, () => 0.01) }] });
  };
  const provider = await openPinecone(config, false, fake);
  for (const kind of ["query", "passage"] as const) {
    const result = await provider.embed(["Aturan ekspor"], kind);
    assert.equal(result.tokens, 8);
    assert.equal(result.vectors[0].length, dimension);
  }
  assert.deepEqual(modes, ["query", "passage"]);
});

test("rejects incomplete and incompatible Pinecone indexes before any data requests", async () => {
  for (const [record, expected] of [
    [{ ...description, status: { ready: false, state: "Initializing" } }, /pinecone_index_not_ready/],
    [{ ...description, deployment: { ...description.deployment, region: "us-west-2" } }, /pinecone_index_outside_starter/],
    [{ ...description, schema: { fields: { _values: { type: "dense_vector", metric: "dotproduct", dimension } } } }, /pinecone_index_requires/],
  ] as const) {
    await assert.rejects(openPinecone(config, false, async (input) =>
      Response.json(String(input).includes("/models/") ? model : record)), expected);
  }
});
