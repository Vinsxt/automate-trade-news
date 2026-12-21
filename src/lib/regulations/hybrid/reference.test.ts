import assert from "node:assert/strict";
import test from "node:test";
import { corpus, semantic } from "../../../../tests/rag/corpus";
import { hybridSearch } from "./engine";
import { askInput, searchInput, understandQuery } from "./query";
import { prepareQuestion } from "./question";

test("equivalent legal citations retain the instrument, year, article and paragraph", () => {
  for (const [key, aliases] of [
    [
      "pmk:155/pmk.04:2022",
      ["PMK No. 155 / PMK.04 / 2022", "Peraturan Menteri Keuangan Nomor 155/PMK.04/2022 Tahun 2022"],
    ],
    ["permendag:23:2023", ["Permendag23/2023", "Peraturan Menteri Perdagangan No. 23 Tahun 2023"]],
    ["pp:24:2026", ["PP 24 / 2026", "Peraturan Pemerintah Nomor 24 Tahun 2026"]],
    ["uu:10:1995", ["UU No.10/1995", "Undang – Undang Nomor 10 Tahun 1995"]],
  ] as const)
    for (const text of aliases) assert.equal(understandQuery(text).law, key, text);
  for (const text of ["Pasal 12 ayat (4)", "Article 12, paragraph 4", "ART. 12(4)", "Pasal 12 Ayat 4"]) {
    const { article, paragraph } = understandQuery(text);
    assert.equal(article, "12");
    assert.equal(paragraph, "4");
  }
  assert.equal(understandQuery("PMK 155/PMK.04/20220").law, null);
  const next = prepareQuestion(
    askInput.parse({
      query: "Is that still valid?",
      previous: { query: "Which documents in PMK 155/PMK.04/2022 Article 12 paragraph 4" },
    }),
  );
  assert.equal(understandQuery(next.effective.query).paragraph, "4");
});

test("noisy candidates cannot replace an exact instrument or paragraph", async () => {
  const find = async (query: string) =>
    (
      await hybridSearch(searchInput.parse({ query }), corpus(false), {
        index: "fixture",
        namespace: "fixture",
        semantic,
      })
    ).evidence.map((e) => e.id);
  assert.deepEqual(await find("PMK 155 / PMK.04 / 2022 Article 12 paragraph 4"), ["checklist"]);
  assert.deepEqual(await find("Pasal 2 PMK 155/PMK.04/2022"), ["declaration"]);
  assert.deepEqual(await find("Pasal 2 Permendag 23/2023"), ["licence"]);
  // Mutated search inputs are negative controls, not assertions that instruments exist.
  for (const query of [
    "PMK 155/PMK.04/2022 Article 12(2)",
    "Pasal 12 Permendag 23/2023",
    "PMK 155/PMK.04/2021 Article 12",
    "PMK 156/PMK.04/2022 Article 12",
    "PP 24/2026 Article 2",
  ]) {
    assert.deepEqual(await find(query), [], query);
  }
});

test("controlled definitions use lexical aliases without provider work or outage warnings", async () => {
  let calls = 0;
  for (const query of ["Apa itu P.E.B.?", "Apa itu Nota Pelayanan Ekspor?", "Apa itu lartas ekspor?"]) {
    const prepared = prepareQuestion(askInput.parse({ query }));
    assert.equal(prepared.interpret, false);
    const result = await hybridSearch(prepared.effective, corpus(false), {
      index: "fixture",
      namespace: "fixture",
      semantic: async () => { calls++; return []; },
    });
    assert.equal(result.retrieval, "keyword");
    assert.ok(!result.warnings.includes("semantic_search_unavailable"));
  }
  assert.equal(calls, 0);
  assert.equal(understandQuery("Apa itu lartas ekspor kopi?").termDefinition, false);
});
