"use client";

import { ArrowRight, ChevronDown, Copy, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";
import type { CoffeePlan } from "@/lib/export-plan/coffee";
import { MAX_PLAN_MONEY } from "@/lib/export-plan/freight-quote";
import {
  readinessActions, readinessPriority, readinessResponse, shipmentReadiness, type ReadinessIssue,
} from "@/lib/export-plan/readiness";

const idr = new Intl.NumberFormat("en-ID", { maximumFractionDigits: 2 });
const money = (cents: number) => `IDR ${idr.format(cents / 100)}`;
type Answer = ReturnType<typeof readinessResponse.parse>;

function openStep(target: string) {
  const step = document.getElementById(target);
  if (!step) return false;
  for (let details = step.closest("details"); details; details = details.parentElement?.closest("details") ?? null) {
    details.open = true;
  }
  const focus = step instanceof HTMLDetailsElement ? step.querySelector<HTMLElement>(":scope > summary") : step;
  focus?.focus({ preventScroll: true });
  step.scrollIntoView({ block: "start" });
  return true;
}

function ReadinessLink({ issue, children }: { issue: ReadinessIssue; children: ReactNode }) {
  const target = readinessActions[issue].link;
  return <a href={`#${target}`} onClick={event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && openStep(target)) event.preventDefault();
  }}
    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-strong underline underline-offset-4">
    {children}
  </a>;
}

export function ShipmentReadiness({ plan, onCashAvailable }: { plan: CoffeePlan; onCashAvailable: (value: string) => void }) {
  const active = useRef<AbortController | null>(null);
  const [answer, setAnswer] = useState<{ key: string; result: Answer } | null>(null);
  const [loading, setLoading] = useState(false);
  const quota = useRef<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  const check = shipmentReadiness(plan);
  const key = JSON.stringify([check.issues, check.gap]);
  const result = answer?.key === key ? answer.result : null;
  const groups = [
    { title: "Fulfillment", issues: check.fulfillment, done: "Shipment details and available stock are recorded." },
    { title: "Funding", issues: check.funding, done: "Available cash covers the current estimate." },
    { title: "Verifications", issues: check.verification, done: "Buyer and freight details are recorded, and you marked the official requirements checked." },
  ];
  const question = result?.issue === "cash_gap" && check.gap !== null
    ? `Could you pay an additional advance of ${money(check.gap)} before my first shipment cost is due? Please confirm the amount and payment date.`
    : "";

  async function prioritize() {
    const issue = readinessPriority(check.issues);
    if (!issue || active.current || result) return;
    const fallback: Answer = { state: "local", issue };
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setNotice("");
    try {
      const response = await withMinimumLoading(async () => {
        try {
          if (quota.current && Date.now() < quota.current.retryAt) { setNotice(quota.current.message); return fallback; }
          const reply = await fetch("/api/ai/shipment-readiness", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ issues: check.issues }), signal: controller.signal,
          });
          const limited = await readQuotaNotice(reply);
          if (limited) { quota.current = limited; setNotice(limited.message); return fallback; }
          const parsed = reply.ok ? readinessResponse.safeParse(await reply.json()) : null;
          return parsed?.success && check.issues.includes(parsed.data.issue) ? parsed.data : fallback;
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

  return <details id="shipment-readiness" className="group scroll-mt-6 rounded-xl border border-line bg-background">
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl bg-intelligence-tint p-4 font-semibold text-intelligence-ink [&::-webkit-details-marker]:hidden">
      <Sparkles size={18} className="shrink-0 text-intelligence" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block">Check shipment readiness</span>
        <span className="block text-sm font-normal text-secondary">{check.issues.length
          ? `${check.issues.length} ${check.issues.length === 1 ? "item" : "items"} to resolve`
          : "Checklist complete for this draft"}</span>
      </span>
      <ChevronDown size={16} className="ml-auto shrink-0 group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
    </summary>
    <section aria-label="Shipment readiness" className="space-y-4 border-t border-line p-4 sm:p-5">
      <div className="rounded-lg border border-line bg-surface p-3 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="readiness-cash-available" className="text-sm font-semibold">Cash available for this shipment (IDR)</label>
            <input id="readiness-cash-available" type="number" inputMode="decimal" min="0" max={MAX_PLAN_MONEY} step="0.01"
              value={plan.cashAvailable ?? ""} onChange={event => {
                onCashAvailable(event.target.value.slice(0, 20));
                setNotice("");
              }}
              aria-describedby="readiness-cash-help" className="field-control mt-1 block w-full min-w-0 scroll-mt-6 bg-none px-3" />
            <p id="readiness-cash-help" className="mt-1 text-xs text-secondary">Enter 0 if you have no cash set aside. The budget already counts the buyer’s advance.</p>
          </div>
          <dl className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-2">
            <div><dt className="text-sm text-secondary">Cash needed before the balance</dt>
              <dd className="mt-1 font-semibold tabular-nums">{check.needed === null ? "Needs budget details" : money(check.needed)}</dd></div>
            <div><dt className="text-sm text-secondary">Cash shortfall</dt>
              <dd className={`mt-1 font-semibold tabular-nums ${check.gap ? "text-warning" : ""}`}>
                {check.gap === null ? "Needs more information" : check.gap > 0 ? money(check.gap) : "Cash covers the estimate"}
              </dd></div>
          </dl>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {groups.map(group => <section key={group.title} className="min-w-0 rounded-lg border border-line bg-surface p-3 sm:p-4">
          <h3 className="font-semibold">{group.title}</h3>
          {group.title === "Fulfillment" && <div className="mt-1 space-y-1 text-xs text-secondary">
            {plan.size && <p>Planned {plan.size} kg{plan.grade ? ` · ${plan.grade}` : ""}</p>}
            {plan.capacity && <p>Available stock {plan.capacity} kg</p>}
            {plan.buyerTerms?.quantity && <p>Buyer quantity {plan.buyerTerms.quantity} kg{plan.buyerTerms.grade ? ` · ${plan.buyerTerms.grade}` : ""}</p>}
            {plan.buyerTerms?.arrivalDate && <p>Buyer arrival {plan.buyerTerms.arrivalDate}</p>}
            {plan.freight?.arrivalDate && <p>Quoted arrival {plan.freight.arrivalDate}</p>}
          </div>}
          {group.issues.length > 0 ? <ul className="mt-1 divide-y divide-line">
            {group.issues.map(issue => <li key={issue}><ReadinessLink issue={issue}>{readinessActions[issue].label}</ReadinessLink></li>)}
          </ul> : <p className="mt-1 text-sm text-secondary">{group.done}</p>}
        </section>)}
      </div>

      <p className="text-xs text-secondary">This checklist reflects your saved plan and confirmations. Clearance decisions come from the relevant authorities.</p>
      {check.issues.length > 0 && <button type="button" onClick={prioritize} disabled={loading || Boolean(result)}
        className="action-primary disabled:opacity-60">Prioritize one next action with AI</button>}
      <p role="status" className={loading || notice ? "flex items-center gap-2.5 text-sm" : "sr-only"}>
        {loading ? <><span className="ai-spinner" aria-hidden="true" />Preparing readiness guidance…</>
          : notice || (result ? "Next action ready." : "")}
      </p>
      {result && <div className="space-y-2 rounded-lg border border-line bg-intelligence-tint p-3 sm:p-4">
        <p className="text-xs font-semibold text-muted">{result.state === "ai" ? "AI-prioritized action" : "Plan-based action"}</p>
        <h3 className="font-semibold">{readinessActions[result.issue].action}</h3>
        {question && <div>
          <label className="text-sm font-semibold" htmlFor="readiness-buyer-question">Ask the buyer</label>
          <textarea id="readiness-buyer-question" readOnly rows={3} value={question}
            className="mt-1 block w-full rounded-md border border-control bg-background px-3 py-2 text-sm" />
          <button type="button" className="action-secondary mt-2" onClick={async () => {
            try { await navigator.clipboard.writeText(question); setNotice("Question copied."); }
            catch { setNotice("Select the question text to copy it."); }
          }}><Copy size={15} aria-hidden="true" /> Copy question</button>
        </div>}
        <ReadinessLink issue={result.issue}>Open this step <ArrowRight size={16} aria-hidden="true" /></ReadinessLink>
      </div>}
      {check.issues.length === 0 && <p className="rounded-lg border border-line bg-brand-light p-3 text-sm">
        Review the final order and freight quote before you commit.
      </p>}
    </section>
  </details>;
}
