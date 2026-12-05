"use client";

import { ChevronDown, Copy, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";
import { buyerFollowUp, buyerIssueResponse, buyerQuestions, compareBuyerOffer, scanBuyerOffer, type OfferInputs } from "@/lib/export-plan/buyer-offer";
import { savedBuyerTermsSchema, type CoffeePlan } from "@/lib/export-plan/coffee";
import { tradeTerms } from "@/lib/export-plan/delivery-terms";
import { MAX_PLAN_MONEY, QUOTE_LIMIT } from "@/lib/export-plan/freight-quote";

const field = "field-control mt-1 block w-full min-w-0";
const input = `${field} bg-none px-3`;
const idr = new Intl.NumberFormat("en-ID", { maximumFractionDigits: 2 });
const money = (value: number | null) => value === null ? "Needs more information" : `IDR ${idr.format(value)}`;
type Scan = NonNullable<ReturnType<typeof scanBuyerOffer>>;
type Answer = ReturnType<typeof buyerIssueResponse.parse>;

function Evidence({ lines }: { lines: string[] }) {
  return lines.length > 0
    ? <ul className="mt-1 space-y-1 text-xs text-secondary">{lines.map((line, index) =>
      <li className="border-l border-line pl-2 [overflow-wrap:anywhere]" key={index}>{line}</li>)}</ul>
    : <p className="mt-1 text-xs text-muted">No matching wording found.</p>;
}

export function BuyerOfferReview({ plan, onApply }: {
  plan: CoffeePlan; onApply: (details: Pick<CoffeePlan, "revenue" | "advance" | "buyerTerms">) => void;
}) {
  const id = useId();
  const active = useRef<AbortController | null>(null);
  const [text, setText] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [offer, setOffer] = useState<OfferInputs | null>(null);
  const [answer, setAnswer] = useState<{ key: string; result: Answer } | null>(null);
  const [loading, setLoading] = useState(false);
  const quota = useRef<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const [notice, setNotice] = useState("");
  const [confirmedTiming, setConfirmedTiming] = useState<string | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const timingBasis = JSON.stringify([offer?.paymentDate, plan.earlyCosts, plan.freight?.early]);
  const timingConfirmed = confirmedTiming === timingBasis;
  const comparison = offer && compareBuyerOffer(plan, { ...offer, timingConfirmed });
  const key = JSON.stringify([offer, timingConfirmed, plan.grade, plan.capacity, plan.size, plan.freight, plan.costs, plan.earlyCosts]);
  const result = answer?.key === key ? answer.result : null;

  function readOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = scanBuyerOffer(text);
    if (!next) {
      setNotice("Paste an offer with up to 80 non-empty lines.");
      return;
    }
    setScan(next);
    setOffer(next.inputs);
    setNotice("");
  }

  function update<K extends keyof OfferInputs>(name: K, value: OfferInputs[K]) {
    setOffer(prior => prior && ({ ...prior, [name]: value }));
    setNotice("");
  }

  async function checkOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comparison || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setNotice("");
    const { issues } = comparison;
    const fallback: Answer = { state: "local", issue: buyerFollowUp(issues) };
    try {
      const response = await withMinimumLoading(async () => {
        try {
          if (quota.current && Date.now() < quota.current.retryAt) { setNotice(quota.current.message); return fallback; }
          const reply = await fetch("/api/ai/buyer-offer", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ issues }), signal: controller.signal,
          });
          const limited = await readQuotaNotice(reply);
          if (limited) { quota.current = limited; setNotice(limited.message); return fallback; }
          const parsed = reply.ok ? buyerIssueResponse.safeParse(await reply.json()) : null;
          return parsed?.success && issues.includes(parsed.data.issue) ? parsed.data : fallback;
        } catch {
          return fallback;
        }
      }, 2800, controller.signal);
      if (!controller.signal.aborted) setAnswer({ key, result: response });
    } catch {
      if (!controller.signal.aborted) setAnswer({ key, result: fallback });
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  const question = result ? buyerQuestions[result.issue].question : "";
  return <details id="buyer-offer-review" className="group mb-4 rounded-xl border border-line bg-background">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl bg-intelligence-tint px-3 py-2 font-semibold text-intelligence-ink sm:px-4 [&::-webkit-details-marker]:hidden">
      <Sparkles size={17} className="shrink-0 text-intelligence" aria-hidden="true" /> Check a buyer offer
      <ChevronDown size={16} className="ml-auto shrink-0 group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
    </summary>
    <section aria-label="Buyer offer check" className="space-y-4 border-t border-line p-3 sm:p-4">
      <form className="space-y-2" onSubmit={readOffer}>
        <label htmlFor={id} className="block text-sm font-semibold">Paste the buyer’s offer</label>
        <textarea id={id} required rows={5} maxLength={QUOTE_LIMIT} autoComplete="off" spellCheck={false} disabled={loading}
          aria-describedby={`${id}-help`} className="block w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm"
          value={text} onChange={event => {
            setText(event.target.value);
            setScan(null);
            setOffer(null);
            setAnswer(null);
            setNotice("");
            setConfirmedTiming(null);
          }} />
        <p id={`${id}-help`} className="text-xs text-secondary">
          Paste one email or purchase order. The offer and amounts stay in this browser. AI sees only issue categories to help choose a question.
        </p>
        <button type="submit" className="action-secondary disabled:opacity-60" disabled={loading || Boolean(scan) || !text.trim()}>Read offer details</button>
      </form>

      {scan && offer && comparison && <form className="space-y-4" onSubmit={checkOffer}>
        <fieldset className="min-w-0 space-y-3" disabled={loading}>
          <legend className="mb-2 text-sm font-semibold">Confirm the offer against the original wording</legend>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <div><label className="text-sm font-medium">Offered coffee grade
              <input className={input} maxLength={80} value={offer.grade} onChange={event => update("grade", event.target.value)} />
            </label><Evidence lines={scan.evidence.grade} /></div>
            <div><label className="text-sm font-medium">Offered net quantity (kg)
              <input className={input} type="number" inputMode="decimal" min="0.01" max={MAX_PLAN_MONEY} step="0.01"
                value={offer.quantity} onChange={event => update("quantity", event.target.value)} />
            </label><Evidence lines={scan.evidence.quantity} /></div>
            <div><label className="text-sm font-medium">Buyer’s trade term
              <select className={field} value={offer.tradeTerm} onChange={event => update("tradeTerm", event.target.value as OfferInputs["tradeTerm"])}>
                <option value="">Unconfirmed</option>{tradeTerms.map(term => <option key={term}>{term}</option>)}
              </select>
            </label><Evidence lines={scan.evidence.tradeTerm} /></div>
            <div><label className="text-sm font-medium">Buyer’s requested arrival date
              <input className={input} type="date" value={offer.deliveryDate} aria-describedby={`${id}-arrival`}
                onChange={event => update("deliveryDate", event.target.value)} />
            </label><Evidence lines={scan.evidence.deliveryDate} />
            <p id={`${id}-arrival`} className="mt-1 text-xs text-secondary">Use the date the buyer needs the shipment at the quoted destination.</p></div>
            <div><label className="text-sm font-medium">Confirmed buyer total (IDR)
              <input className={input} type="number" inputMode="decimal" min="0.01" max={MAX_PLAN_MONEY} step="0.01"
                aria-describedby={`${id}-conversion`} value={offer.total} onChange={event => update("total", event.target.value)} />
            </label><Evidence lines={scan.evidence.total} /></div>
            <div><label className="text-sm font-medium">Buyer’s balance payment date
              <input className={input} type="date" value={offer.paymentDate} onChange={event => update("paymentDate", event.target.value)} />
            </label><Evidence lines={scan.evidence.paymentDate} /></div>
            <label className="text-sm font-medium">Confirmed advance available before costs (IDR)
              <input className={input} type="number" inputMode="decimal" min="0" max={MAX_PLAN_MONEY} step="0.01"
                aria-describedby={`${id}-conversion`} value={offer.advance} onChange={event => update("advance", event.target.value)} />
            </label>
          </div>
          <p id={`${id}-conversion`} className="text-xs text-secondary">
            Enter confirmed full-shipment totals in IDR. Verify conversions separately. Enter 0 for the advance if none will arrive before your costs are due.
          </p>
          {comparison.timingRequired && <label className="flex min-h-11 w-fit items-center gap-2 text-sm">
            <input type="checkbox" checked={timingConfirmed} onChange={event => setConfirmedTiming(event.target.checked ? timingBasis : null)} />
            The costs marked as due before the balance still apply to this offer.
          </label>}
        </fieldset>
        <button type="submit" className="action-primary disabled:opacity-60" disabled={loading || Boolean(result)}>Check confirmed offer with AI</button>
      </form>}

      <p role="status" className={loading || notice ? "flex items-center gap-2.5 text-sm text-ink" : "sr-only"}>
        {loading ? <><span className="ai-spinner" aria-hidden="true" />Preparing offer check…</> : notice || (result ? "Offer check ready." : "")}
      </p>

      {result && offer && comparison && <div className="space-y-4">
        <p className="text-xs font-semibold text-muted">{result.state === "ai" ? "AI-prioritized offer check" : "Data-based offer check"}</p>
        <div className="rounded-lg border border-line bg-surface p-3 sm:p-4">
          <h3 className="font-semibold">Offer compared with your plan</h3>
          <p className="mt-1 text-sm text-secondary">
            {plan.grade ? `Planned grade ${plan.grade}. ` : ""}{plan.size ? `Planned quantity ${plan.size} kg. ` : ""}
            {plan.capacity ? `Available stock ${plan.capacity} kg. ` : ""}
            {plan.freight && (plan.freight.tradeTerm ? `Freight quote term ${plan.freight.tradeTerm}. ` : "Freight trade term unavailable. ")}
            {plan.freight && (plan.freight.arrivalDate ? `Quoted arrival ${plan.freight.arrivalDate}.` : "Quoted arrival unavailable.")}
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm">
            {comparison.issues.map(issue => <li key={issue}>{buyerQuestions[issue].label}</li>)}
          </ul>
        </div>
        <dl className="grid gap-3 rounded-lg border border-line bg-brand-light p-3 sm:grid-cols-2 sm:p-4">
          <div><dt className="text-sm">Estimated profit or loss under this offer</dt><dd className="font-semibold">{money(comparison.balance)}</dd></div>
          <div><dt className="text-sm">Cash needed before the balance</dt><dd className="font-semibold">{money(comparison.cash)}</dd></div>
        </dl>
        <div className="rounded-lg border border-line bg-surface p-3 sm:p-4">
          <label htmlFor={`${id}-question`} className="text-sm font-semibold">Ask the buyer</label>
          <textarea id={`${id}-question`} readOnly rows={3} value={question}
            className="mt-1 block w-full rounded-md border border-control bg-background px-3 py-2 text-sm" />
          <button type="button" className="action-secondary mt-2" onClick={async () => {
            try { await navigator.clipboard.writeText(question); setNotice("Question copied."); }
            catch { setNotice("Select the question text to copy it."); }
          }}><Copy size={15} aria-hidden="true" /> Copy question</button>
        </div>
        {comparison.canApply ? <button type="button" className="action-primary" onClick={() => {
          const terms = savedBuyerTermsSchema.safeParse({
            grade: offer.grade.trim(), quantity: offer.quantity, tradeTerm: offer.tradeTerm || undefined,
            arrivalDate: offer.deliveryDate || undefined, paymentDate: offer.paymentDate || undefined,
          });
          if (!terms.success) {
            setNotice("Enter valid offer dates or leave them blank.");
            return;
          }
          onApply({ revenue: offer.total, advance: offer.advance, buyerTerms: terms.data });
          setNotice("Confirmed buyer amounts and terms saved to the plan.");
        }}>Use confirmed buyer amounts in budget</button>
          : <p className="text-sm text-secondary">{comparison.shipmentMatches
            ? "Confirm the IDR total, available advance, and any existing cost timing before applying the buyer amounts."
            : "Resolve the shipment or freight differences before using this offer in your budget."}</p>}
      </div>}
    </section>
  </details>;
}
