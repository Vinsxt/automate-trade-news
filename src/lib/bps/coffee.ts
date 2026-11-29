import { createHash } from "node:crypto";
import type { ExplanationModel } from "../trade/ranked-explanation";
import { compareExportPeriods, formatBpsMonth, type BpsProduct } from "./exports";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export function bpsCoffeeEvidence(product: BpsProduct, model: ExplanationModel) {
  const end = Number(product.periods.at(-1)?.slice(0, 4) ?? 0);
  const { periods, destinations, comparable } = compareExportPeriods(product, String(end));
  const period = periods.length ? `${formatBpsMonth(periods[0])}–${formatBpsMonth(periods.at(-1)!)}` : "";
  const leaders = destinations.filter(row => row.value !== null).slice(0, 3);
  const findings = leaders.flatMap((row, index) => {
    const candidates = [{
      id: `direction-${index}`,
      signal: `Rank ${index + 1} by Indonesian export value. Latest value ${row.growth === null ? "has no comparable change" : row.growth > 0 ? "rose" : "did not rise"}.`,
      text: `${row.name} was a leading destination at ${usd.format(row.value!)} in exports. It could stay among the leaders if shipments hold.`,
      values: [row.value!],
    }];
    if (row.growth !== null && row.growth > 0) candidates.push({
      id: `potential-${index}`,
      signal: "Indonesian export value rose versus the same months of the previous year.",
      text: `Exports to ${row.name} rose ${pct.format(row.growth / 100)} in value versus the same months last year.`,
      values: [row.growth],
    });
    return candidates;
  });
  findings.push(
    { id: "potential-check", signal: "Check who buys the product and what their specifications are.", text: "Check buyer requirements for grade, shipment size, and delivery.", values: [] },
    { id: "risk-value", signal: "Export value can rise because of prices instead of volume.", text: "Export value reflects price and volume. Check shipment weight and buyer demand before projecting sales.", values: [] },
  );
  const start = comparable ? end - 1 : end;
  const promptVersion = "bps-green-coffee-outlook-v1";
  const dataHash = createHash("sha256").update(JSON.stringify([periods, comparable, leaders])).digest("hex");
  const key = createHash("sha256").update(JSON.stringify([dataHash, promptVersion, model])).digest("hex");
  return { key, dataHash, promptVersion, model, period, start, end, findings: leaders.length ? findings : [] };
}
