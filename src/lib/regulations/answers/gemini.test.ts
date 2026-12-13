import assert from "node:assert/strict";
import test from "node:test";
import { parseQueryHints } from "./gemini";

test("interpretation JSON can supply only bounded retrieval hints", () => {
  const plan = {
    language: "mixed", answerLanguage: "id", intents: ["documents"], scope: "indonesian_export", product: null,
    hsCode: null, destination: null, date: null, standaloneQuestion: "Dokumen apa yang dibutuhkan untuk ekspor?",
    semanticQuery: "Persyaratan dokumen pelengkap pabean untuk ekspor", keywordQueries: ["dokumen pelengkap pabean"],
  };
  const encode = (change: object = {}) => JSON.stringify({ ...plan, ...change });
  assert.deepEqual(parseQueryHints(encode(), "Dokumen apa buat export?", "Dokumen apa buat ekspor?"), {
    semantic: plan.semanticQuery, keywords: plan.keywordQueries,
  });
  assert.throws(() => parseQueryHints(encode({ namespace: "regulations-production" }), "export", "ekspor"));
  assert.throws(() => parseQueryHints(encode({ semanticQuery: "Persyaratan PMK 999 tahun 2030" }), "export", "ekspor"));
  assert.throws(() => parseQueryHints(encode({ keywordQueries: ["peb", "izin", "bea"] }), "export", "ekspor"));
});
