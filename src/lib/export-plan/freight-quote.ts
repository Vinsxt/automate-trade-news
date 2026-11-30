import { z } from "zod";
import { tradeTermSchema } from "./delivery-terms";

export const QUOTE_LIMIT = 8_000;
const maxLines = 80;
const currencies = ["IDR", "USD", "EUR", "JPY", "SGD", "AUD", "GBP", "CNY", "MYR", "HKD", "AED"] as const;
const moneyPattern = new RegExp(
  `(?:\\b(${currencies.join("|")}|Rp\\.?)\\s*([+-]?\\d+(?:[.,]\\d+)*)|([+-]?\\d+(?:[.,]\\d+)*)\\s+(\\b(?:${currencies.join("|")}))\\b)`, "gi",
);
const exclusion = /\b(?:excl(?:uded|udes|uding|usions?)?|not (?:included|covered)|outside the quote|at cost|subject to (?:actual|additional)|tbc|tbd|belum termasuk|tidak termasuk)\b/i;
const subtotal = /\b(?:sub[ -]?total|grand total|total (?:quote|estimate|charges|freight|due|payable|amount)|(?:^|[;|])\s*total\b|jumlah total|quote total)\b/i;
const terms = /\b(?:due|payable|payment|deposit|advance|valid until|valid through|validity|expires|jatuh tempo|berlaku sampai)\b/i;
const rate = /(?:\/\s*(?:kg|lb|cbm|m3|container|day|piece|pallet|ton|box|carton)|\bper\b|\bx\s*\d|\d+\s*%)/i;
const chargeLabel = /\b(?:freight|handling|documentation|insurance|clearance|brokerage|delivery|pickup|surcharge|storage|inspection|tax|duty|fee|charge|terminal|fumigation|packing|cartage|biaya|ongkir)\b/i;
const category = z.enum(["transport", "handling", "documents", "insurance", "customs", "storage", "other"]);
const aspect = z.enum(["excluded", "rate", "currency", "timing", "itemization"]);
const signalSchema = z.strictObject({ line: z.number().int().min(0).max(maxLines - 1), category, aspect });
export const quoteSignalsSchema = z.strictObject({ signals: z.array(signalSchema).min(1).max(maxLines) })
  .refine(({ signals }) => new Set(signals.map(item => item.line)).size === signals.length);
export const quotePrioritySchema = z.strictObject({ line: z.number().int().min(0).max(maxLines - 1) });
export const quoteReviewResponseSchema = quotePrioritySchema.extend({ state: z.enum(["ai", "local"]) });

type QuoteSignal = z.infer<typeof signalSchema>;
export type QuoteLine = {
  id: number;
  text: string;
  kind: "charge" | "excluded" | "terms" | "total" | "other";
  quoted: string[];
  idr: string;
  rate: boolean;
};

const categories: [RegExp, z.infer<typeof category>][] = [
  [/\b(?:customs|brokerage|clearance|dut(?:y|ies)|tax|be[a]? cukai)\b/i, "customs"],
  [/\b(?:insurance|asuransi)\b/i, "insurance"],
  [/\b(?:storage|demurrage|detention)\b/i, "storage"],
  [/\b(?:documentation|documents?|certificate|administrasi)\b/i, "documents"],
  [/\b(?:handling|terminal|packing|inspection|fumigation)\b/i, "handling"],
  [/\b(?:freight|delivery|pickup|cartage|transport|ongkir)\b/i, "transport"],
];

export const MAX_PLAN_MONEY = 1_000_000_000_000;
export function idrCents(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, decimals = ""] = value.trim().split(".");
  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  return cents <= MAX_PLAN_MONEY * 100 ? cents : null;
}

function normalizedAmount(value: string) {
  if (/^\d+$/.test(value)) return value;
  // A single group separator has three digits. A monetary decimal has one or two.
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(value)) return value.replaceAll(",", "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)) return value.replaceAll(".", "").replace(",", ".");
  if (/^\d+[.,]\d{1,2}$/.test(value)) return value.replace(",", ".");
  return "";
}

export function explicitQuoteMoney(line: string) {
  return [...line.matchAll(moneyPattern)].map(match => ({
    text: match[0],
    currency: /^rp\.?$/i.test(match[1] ?? match[4]) ? "IDR" : (match[1] ?? match[4]).toUpperCase(),
    amount: normalizedAmount(match[2] ?? match[3]),
  }));
}

export function scanFreightQuote(text: string) {
  const original = text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!text.trim() || text.length > QUOTE_LIMIT || original.length > maxLines) return null;

  const lines: QuoteLine[] = original.map((line, id) => {
    const amounts = explicitQuoteMoney(line);
    const isRate = rate.test(line);
    const kind = exclusion.test(line) ? "excluded" : subtotal.test(line) ? "total"
      : amounts.length || /[$€¥£]\s*\d/.test(line) || chargeLabel.test(line) && !terms.test(line) ? "charge"
      : terms.test(line) ? "terms" : "other";
    const [single] = amounts;
    const idr = kind === "charge" && !isRate && amounts.length === 1 && !/[$€¥£]|[–−]\s*\d|\d\s*-\s*\d/.test(line) &&
      single.currency === "IDR" && idrCents(single.amount) !== null ? single.amount : "";
    return { id, text: line, kind, quoted: amounts.map(match => match.text), idr, rate: isRate };
  });
  const signals = lines.flatMap<QuoteSignal>(line => {
    const entry = categories.find(([pattern]) => pattern.test(line.text));
    const type = entry?.[1] ?? "other";
    if (line.kind === "excluded") return [{ line: line.id, category: type, aspect: "excluded" }];
    if (line.kind === "terms") return [{ line: line.id, category: type, aspect: "timing" }];
    if (line.kind !== "charge") return [];
    return [{ line: line.id, category: type, aspect: line.rate ? "rate" : !line.idr ? "currency" : "timing" }];
  });
  if (!signals.length) {
    const total = lines.find(line => line.kind === "total") ?? lines[0];
    signals.push({ line: total.id, category: "other", aspect: "itemization" });
  }
  return { lines, signals };
}

export function quoteFollowUp(signals: QuoteSignal[], preferred?: number) {
  const priorities: z.infer<typeof aspect>[] = ["excluded", "rate", "currency", "itemization", "timing"];
  return signals.find(item => item.line === preferred) ??
    signals.toSorted((a, b) => priorities.indexOf(a.aspect) - priorities.indexOf(b.aspect))[0];
}

export const quoteQuestions: Record<z.infer<typeof aspect>, string> = {
  excluded: "Could you confirm whether this excluded charge applies to my shipment, who pays it, the total and currency, and when payment is due?",
  rate: "Could you quote the total for this charge for my shipment, including the quantity or basis you used, and confirm when payment is due?",
  currency: "Could you confirm the total charge, its currency, who pays it, and when payment is due?",
  itemization: "Could you send an itemized quote showing the total and currency for each charge, any exclusions, and when payment is due?",
  timing: "Could you confirm when this charge is due and whether any deposit is required before dispatch?",
};

export const freightBudgetSchema = z.strictObject({
  total: z.number().int().min(0).max(MAX_PLAN_MONEY * 100),
  early: z.number().int().min(0).max(MAX_PLAN_MONEY * 100).nullable(),
  tradeTerm: tradeTermSchema.optional(),
  arrivalDate: z.iso.date().optional(),
  exclusionsReviewed: z.boolean().optional(),
}).refine(({ total, early }) => early === null || early <= total);

export type FreightBudget = z.infer<typeof freightBudgetSchema>;
export type ChargeConfirmation = { idr: string; payer: boolean; timing: "" | "before" | "after" };

export function confirmedFreightBudget(lines: QuoteLine[], confirmations: Record<number, ChargeConfirmation>): FreightBudget | null {
  const selected = lines.filter(line => line.kind === "charge" && confirmations[line.id]?.payer);
  if (!selected.length) return null;
  let total = 0;
  let early = 0;
  let unknownTiming = false;
  for (const line of selected) {
    const { idr, timing } = confirmations[line.id];
    const cents = idrCents(idr);
    if (cents === null) return null;
    total += cents;
    if (timing === "before") early += cents;
    if (!timing && cents > 0) unknownTiming = true;
  }
  const result = freightBudgetSchema.safeParse({ total, early: unknownTiming ? null : early });
  return result.success ? result.data : null;
}
