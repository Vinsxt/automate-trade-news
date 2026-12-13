import assert from "node:assert/strict";
import test from "node:test";
import { calculateProPrice, fetchJisdorPublication, selectJisdorRate } from "./jisdor";
import { jakartaPricingMonth } from "./month";

function publication(rows: [string, string][]) {
  return `<DataSet xmlns="http://tempuri.org/"><diffgr:diffgram xmlns:diffgr="urn:schemas-microsoft-com:xml-diffgram-v1"><NewDataSet>${
    rows.map(([date, rate]) => `<Table>
      <nil_subkursasing>1.00</nil_subkursasing><mts_subkursasing>USD  </mts_subkursasing>
      <tgl_subkursasing>${date}T00:00:00+07:00</tgl_subkursasing>
      <beli_subkursasing>${rate}</beli_subkursasing><jual_subkursasing>${rate}</jual_subkursasing>
    </Table>`).join("")
  }</NewDataSet></diffgr:diffgram></DataSet>`;
}

test("uses the latest fixing before Jakarta midnight rather than a fixing published on the first day", () => {
  const xml = publication([
    ["2026-12-11", "18423.00"], ["2026-12-01", "18399.00"],
    ["2026-11-27", "18375.00"], ["2026-11-30", "18392.00"],
  ]);
  assert.deepEqual(selectJisdorRate(xml, "2026-12-01"), { date: "2026-11-30", rate: "18392.00" });
  assert.equal(calculateProPrice("18392.00"), 92_000);
});

test("selects the preceding published fixing for a weekend or holiday cutoff", () => {
  assert.equal(selectJisdorRate(publication([["2026-01-30", "17000.00"]]), "2026-02-01").date, "2026-01-30");
  const newYear = publication([["2027-01-04", "18500.00"], ["2026-12-30", "18400.00"]]);
  assert.equal(selectJisdorRate(newYear, "2027-01-01").date, "2026-12-30");
  assert.equal(jakartaPricingMonth(new Date("2026-12-31T16:59:59Z")), "2026-12-01");
  assert.equal(jakartaPricingMonth(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
});

test("rounds half up to the nearest thousand with exact decimal inputs", () => {
  assert.equal(calculateProPrice("18299.99"), 91_000);
  assert.equal(calculateProPrice("18300.00"), 92_000);
  assert.equal(calculateProPrice("18300.01"), 92_000);
});

test("rejects missing, malformed and conflicting USD/IDR fixings", () => {
  const xml = publication([["2026-11-30", "18392.00"]]);
  assert.throws(() => selectJisdorRate(xml, "2026-11-01"), /missing_jisdor_cutoff_rate/);
  assert.throws(() => selectJisdorRate(xml, "2027-01-01"), /missing_jisdor_cutoff_rate/);
  assert.throws(() => selectJisdorRate("<html>Service unavailable</html>", "2026-12-01"), /unexpected_jisdor_format/);
  assert.throws(() => selectJisdorRate(publication([["2026-11-31", "18392.00"]]), "2026-12-01"), /invalid_jisdor_date/);
  assert.throws(() => selectJisdorRate(xml.replace("USD", "EUR"), "2026-12-01"), /unexpected_jisdor_currency/);
  assert.throws(() => selectJisdorRate(xml.replace("18392.00", "18393.00"), "2026-12-01"), /invalid_jisdor_rate/);
  assert.throws(() => selectJisdorRate(publication([["2026-11-30", "0.00"]]), "2026-12-01"), /invalid_jisdor_rate/);
  assert.throws(() => selectJisdorRate(publication([["2026-11-30", "18392.00"], ["2026-11-30", "18393.00"]]), "2026-12-01"), /conflicting_jisdor_rates/);
});

test("requests the historical interval, bounds retries, and respects BI access restrictions", async () => {
  const waits: number[] = [];
  let attempts = 0;
  const month = "2026-01-01";
  const wait = async (ms: number) => { waits.push(ms); };
  const retryable = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("mts"), "USD");
    assert.equal(url.searchParams.get("startDate"), "2025-12-18");
    assert.equal(url.searchParams.get("endDate"), "2025-12-31");
    assert.ok(init?.signal);
    attempts++;
    throw new TypeError("network failure");
  };
  await assert.rejects(fetchJisdorPublication(month, retryable, wait), /jisdor_unavailable/);
  assert.equal(attempts, 3);
  assert.deepEqual(waits, [1000, 2000]);
  await assert.rejects(fetchJisdorPublication(month, async () => new Response(null, { status: 403 }), wait), /jisdor_access_limited/);
  assert.deepEqual(waits, [1000, 2000]);
  const xml = publication([["2025-12-30", "18392.00"]]);
  assert.equal(await fetchJisdorPublication(month, async () => new Response(xml, { headers: { "content-type": "text/xml" } }), wait), xml);
});
