// Fixed loopback endpoint. The labels below never enter the research request.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const cases = JSON.parse(readFileSync(new URL("cases.json", import.meta.url)));
const origin = "http://127.0.0.1:3142";
const answers = {};
for (const [id, query, goal, prior] of cases) {
  const start = performance.now();
  const r = await fetch(origin + "/__owner/ask", {
    method: "POST",
    redirect: "error",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ query, previous: answers[prior]?.researchContext }),
  });
  assert.equal(r.status, 200, id);
  const a = (answers[id] = await r.json());
  assert.equal(a.query, query);
  console.log(JSON.stringify({ id, goal, ms: Math.round(performance.now() - start), ...a }));
}
