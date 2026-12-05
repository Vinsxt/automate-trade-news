"use client";

import { ChevronDown, Copy, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";
import { datesIn, oneCandidate, termsIn, tradeTerms, type TradeTerm } from "@/lib/export-plan/delivery-terms";
import {
  confirmedFreightBudget, freightBudgetSchema, MAX_PLAN_MONEY, QUOTE_LIMIT, quoteFollowUp, quoteQuestions, quoteReviewResponseSchema,
  scanFreightQuote, type ChargeConfirmation, type FreightBudget,
} from "@/lib/export-plan/freight-quote";

const labels = { charge: "Quoted charge", excluded: "Exclusion or unpriced charge", terms: "Payment or quote terms", total: "Quoted total", other: "Quote line" };
const amount = new Intl.NumberFormat("en-ID", { maximumFractionDigits: 2 });
const money = (cents: number) => `IDR ${amount.format(cents / 100)}`;
const field = "field-control mt-1 block w-full min-w-0";
type Scan = NonNullable<ReturnType<typeof scanFreightQuote>>;
type Review = Scan & { preferred: number; source: "ai" | "local" };

export function FreightQuoteReview({ applied, hasManualCosts, onApply }: {
  applied?: FreightBudget; hasManualCosts: boolean; onApply: (freight: FreightBudget | undefined) => void;
}) {
  const id = useId();
  const request = useRef<AbortController | null>(null);
  const [text, setText] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [confirmations, setConfirmations] = useState<Record<number, ChargeConfirmation>>({});
  const [loading, setLoading] = useState(false);
  const quota = useRef<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const [notice, setNotice] = useState("");
  const [otherCostsConfirmed, setOtherCostsConfirmed] = useState(false);
  const [tradeTerm, setTradeTerm] = useState<TradeTerm | "">("");
  const [arrivalDate, setArrivalDate] = useState("");
  const [exclusionsReviewed, setExclusionsReviewed] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || review) return;
    const scanned = scanFreightQuote(text);
    if (!scanned) {
      setNotice("Paste a quote with up to 80 non-empty lines.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setNotice("");
    setLoading(true);
    const fallback = { state: "local", line: quoteFollowUp(scanned.signals).line } as const;
    try {
      const result = await withMinimumLoading(async () => {
        try {
          if (quota.current && Date.now() < quota.current.retryAt) { setNotice(quota.current.message); return fallback; }
          const response = await fetch("/api/ai/freight-quote", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ signals: scanned.signals }), signal: controller.signal,
          });
          const limited = await readQuotaNotice(response);
          if (limited) { quota.current = limited; setNotice(limited.message); return fallback; }
          return response.ok ? quoteReviewResponseSchema.parse(await response.json()) : fallback;
        } catch {
          return fallback;
        }
      }, 2800, controller.signal);
      if (controller.signal.aborted) return;
      const verified = scanned.signals.some(item => item.line === result.line) ? result : fallback;
      setReview({ ...scanned, source: verified.state, preferred: verified.line });
      setTradeTerm(oneCandidate<TradeTerm | "">(scanned.lines.flatMap(line => termsIn(line.text)), ""));
      setArrivalDate(oneCandidate(scanned.lines.filter(line => /\b(?:eta|arrival|arrive|estimated delivery)\b/i.test(line.text))
        .flatMap(line => datesIn(line.text)), ""));
      setConfirmations(Object.fromEntries(scanned.lines.filter(line => line.kind === "charge")
        .map(line => [line.id, { idr: line.idr, payer: false, timing: "" }])));
    } catch {
      if (!controller.signal.aborted) setNotice("The quote review could not be completed. Try again.");
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  function change(line: number, patch: Partial<ChargeConfirmation>) {
    setConfirmations(previous => ({ ...previous, [line]: { ...previous[line], ...patch } }));
    setNotice("");
  }

  const total = review && confirmedFreightBudget(review.lines, confirmations);
  const selected = Object.values(confirmations).some(item => item.payer);
  const priority = review && quoteFollowUp(review.signals, review.preferred);
  const question = priority && review
    ? `${quoteQuestions[priority.aspect]}\n\nQuote wording: “${review.lines[priority.line].text}”`
    : "";

  return <details id="freight-quote-review" className="group mb-4 scroll-mt-6 rounded-xl border border-line bg-background">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl bg-intelligence-tint px-3 py-2 font-semibold text-intelligence-ink sm:px-4 [&::-webkit-details-marker]:hidden">
      <Sparkles size={17} className="shrink-0 text-intelligence" aria-hidden="true" />
      Review a freight quote
      <ChevronDown size={16} className="ml-auto shrink-0 group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
    </summary>
    <section aria-label="Freight quote review" className="space-y-4 border-t border-line p-3 sm:p-4">
      <form className="space-y-2" onSubmit={analyze}>
        <label className="block text-sm font-semibold" htmlFor={id}>Paste freight quote</label>
        <textarea id={id} required rows={5} maxLength={QUOTE_LIMIT} autoComplete="off" spellCheck={false} disabled={loading}
          aria-describedby={`${id}-help`} value={text}
          onChange={event => {
            setText(event.target.value);
            setReview(null);
            setConfirmations({});
            setNotice("");
            setOtherCostsConfirmed(false);
            setExclusionsReviewed(false);
          }}
          className="block w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm" />
        <p id={`${id}-help`} className="text-xs text-secondary">
          Paste one quote with each charge on a separate line. The quote and amounts stay in this browser. AI sees anonymous charge categories to help choose a follow-up question.
        </p>
        <button type="submit" className="action-primary disabled:opacity-60" disabled={loading || Boolean(review) || !text.trim()}>
          Review quote
        </button>
      </form>

      <p role="status" className={loading || notice ? "flex items-center gap-2.5 text-sm text-ink" : "sr-only"}>
        {loading ? <><span className="ai-spinner" aria-hidden="true" />Preparing quote review…</>
          : notice || (review ? "Quote review ready." : "")}
      </p>

      {review && <>
        <p className="text-xs font-semibold text-muted">{review.source === "ai" ? "AI-prioritized review" : "Text-based review"}</p>
        <ul className="space-y-2">
          {review.lines.filter(line => line.kind !== "other").map(line => <li key={line.id} className="rounded-lg border border-line bg-surface p-3 sm:p-4">
            <p className="text-xs font-semibold text-secondary">Line {line.id + 1} · {labels[line.kind]}</p>
            <p className="mt-1 text-sm break-words text-ink">{line.text}</p>
            {line.kind === "charge" && <>
              <p className="mt-1 text-xs text-secondary">
                {line.rate ? "Confirm the total for your shipment before adding a per-unit rate."
                  : line.quoted.length ? `Quoted amount ${line.quoted.join(" · ")}` : "Confirm the quote’s total and currency."}
              </p>
              <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={confirmations[line.id].payer}
                  onChange={event => change(line.id, { payer: event.target.checked })} />
                I pay this charge
                <span className="sr-only"> on line {line.id + 1}</span>
              </label>
              {confirmations[line.id].payer && <div className="grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 text-sm font-medium">Confirmed total for line {line.id + 1} (IDR)
                  <input type="number" inputMode="decimal" min="0" max={MAX_PLAN_MONEY} step="0.01"
                    placeholder="Enter the IDR total" value={confirmations[line.id].idr}
                    className={`${field} bg-none px-3`} onChange={event => change(line.id, { idr: event.target.value })} />
                </label>
                <label className="min-w-0 text-sm font-medium">When is line {line.id + 1} due?
                  <select className={field} value={confirmations[line.id].timing}
                    onChange={event => change(line.id, { timing: event.target.value as ChargeConfirmation["timing"] })}>
                    <option value="">Timing unknown</option>
                    <option value="before">Before buyer pays the balance</option>
                    <option value="after">After buyer pays the balance</option>
                  </select>
                </label>
              </div>}
            </>}
          </li>)}
        </ul>
        {question && <div className="rounded-lg border border-line bg-surface p-3 sm:p-4">
          <label className="text-sm font-semibold" htmlFor={`${id}-question`}>Ask your freight forwarder</label>
          <textarea id={`${id}-question`} readOnly rows={4} value={question}
            className="mt-1 block w-full rounded-md border border-control bg-background px-3 py-2 text-sm" />
          <button type="button" className="action-secondary mt-2" onClick={async () => {
            try { await navigator.clipboard.writeText(question); setNotice("Follow-up copied."); }
            catch { setNotice("Select the follow-up text to copy it."); }
          }}><Copy size={15} aria-hidden="true" /> Copy question</button>
        </div>}
        {selected && !total && <p className="text-sm text-secondary">Enter a valid IDR total for each charge you pay.</p>}
        {total && <div className="space-y-2 rounded-lg border border-line bg-surface p-3 sm:p-4">
          <p className="text-sm font-semibold">Confirmed freight charges · {money(total.total)}</p>
          <p className="text-sm text-secondary">{total.early === null ? "Cash timing is still unknown for at least one confirmed charge."
            : `${money(total.early)} due before the buyer pays the balance.`}</p>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Delivery details from this quote</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-sm font-medium">Quoted trade term
                <select className={field} value={tradeTerm} onChange={event => setTradeTerm(event.target.value as TradeTerm | "")}>
                  <option value="">Unconfirmed</option>{tradeTerms.map(term => <option key={term}>{term}</option>)}
                </select>
              </label>
              <label className="min-w-0 text-sm font-medium">Quoted arrival date
                <input type="date" className={`${field} bg-none px-3`} value={arrivalDate} onChange={event => setArrivalDate(event.target.value)} />
              </label>
            </div>
          </fieldset>
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={exclusionsReviewed} onChange={event => setExclusionsReviewed(event.target.checked)} />
            I checked the quote exclusions and confirmed which costs apply.
          </label>
          {hasManualCosts && <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={otherCostsConfirmed} onChange={event => setOtherCostsConfirmed(event.target.checked)} />
            My existing budget amounts exclude these freight charges.
          </label>}
          <button type="button" className="action-primary disabled:opacity-60" disabled={hasManualCosts && !otherCostsConfirmed} onClick={() => {
            const confirmed = freightBudgetSchema.safeParse({
              ...total, tradeTerm: tradeTerm || undefined, arrivalDate: arrivalDate || undefined, exclusionsReviewed,
            });
            if (!confirmed.success) {
              setNotice("Enter a valid arrival date or leave it blank.");
              return;
            }
            onApply(confirmed.data);
            setNotice("Confirmed freight charges applied to the budget.");
          }}>{applied ? "Update freight charges in budget" : "Apply confirmed charges to budget"}</button>
        </div>}
      </>}
      {applied && <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
        <p className="font-medium text-secondary">{money(applied.total)} in freight charges applied.</p>
        <button type="button" className="min-h-11 font-semibold text-brand-strong underline underline-offset-4" onClick={() => {
          onApply(undefined);
          setNotice("Freight charges removed from the budget.");
        }}>Remove applied freight charges</button>
      </div>}
    </section>
  </details>;
}
