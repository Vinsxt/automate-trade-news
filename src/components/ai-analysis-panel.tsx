"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import type { CoffeeAnalysisView } from "@/lib/ai/coffee-analysis";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";

export function AiAnalysisPanel({ endpoint, fallback, minimumLoadingMs = 2800, comparison = false }: {
  endpoint: string;
  fallback: CoffeeAnalysisView;
  minimumLoadingMs?: number;
  comparison?: boolean;
}) {
  const panelId = useId();
  const [quota, setQuota] = useState<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const active = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<CoffeeAnalysisView | null>(null);
  const [animateResult, setAnimateResult] = useState(true);

  useEffect(() => () => active.current?.abort(), []);

  async function request() {
    if (active.current) return;
    if (open) {
      setOpen(false);
      setAnimateResult(false);
      return;
    }
    setOpen(true);
    if (analysis && (!quota || Date.now() < quota.retryAt)) return;
    setQuota(null);
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    try {
      const result = await withMinimumLoading(async () => {
        const response = await fetch(endpoint, { method: "POST", signal: controller.signal, cache: "no-store" });
        const limited = await readQuotaNotice(response);
        if (limited) setQuota(limited);
        if (!response.ok) throw new Error("Analysis unavailable");
        return await response.json() as CoffeeAnalysisView;
      }, minimumLoadingMs, controller.signal);
      if (!controller.signal.aborted) setAnalysis(result);
    } catch {
      if (!controller.signal.aborted) setAnalysis(fallback);
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  return <div className="overflow-hidden rounded-xl border border-line bg-surface">
    <button type="button" aria-expanded={open} aria-controls={panelId} aria-disabled={loading || undefined}
      className="flex min-h-14 w-full cursor-pointer items-center gap-2.5 bg-intelligence-tint px-3 py-2.5 text-left text-sm font-semibold text-intelligence-ink hover:bg-intelligence/15 focus-visible:outline-offset-[-3px] aria-disabled:cursor-wait sm:px-4"
      onClick={request}>
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-intelligence text-primary-foreground"><Sparkles size={16} aria-hidden="true" /></span>
      {comparison ? "Explain the comparison with AI" : "Predict with AI"}
      <ChevronDown size={16} className={`ml-auto shrink-0 motion-safe:transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
    <div id={panelId} hidden={!open} className="border-t border-line">
      <p role="status" className={loading ? "flex min-h-14 items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink" : "sr-only"}>
        {loading ? <><span aria-hidden="true" className="ai-spinner" />Preparing AI insights…</>
          : analysis ? (comparison ? "Comparison ready." : "Outlook ready.") : ""}
      </p>
      {quota && <p role="status" className="px-4 pt-3 text-sm text-secondary">{quota.message}</p>}
      {analysis && <div className="space-y-4 p-4 text-sm leading-relaxed">
        {analysis.state === "outdated" && <p className="text-xs font-semibold text-muted">Outdated analysis</p>}
        {analysis.state === "data" && <p className="text-xs font-semibold text-muted">{comparison ? "Data-based comparison" : "Data-based outlook"}</p>}
        {comparison && analysis.state === "current" && <p className="text-xs font-semibold text-muted">AI-assisted comparison · {analysis.coverage} BPS</p>}
        <dl className="grid gap-4 sm:grid-cols-3">
          {(comparison ? ["Shipment evidence", "Your next action", "What to verify"] : ["Leading market", "Opportunity", "Caution"]).map((label, index) => <div key={label} className="border-t border-line pt-3">
            <dt className="font-semibold text-ink">{label}</dt>
            <dd className="mt-1">
              {animateResult ? analysis.sections[index]?.match(/\S+\s*/g)?.map((word, position) =>
                <span key={position} className="analysis-word" style={{ animationDelay: `${index * 240 + position * 85}ms` }}>{word}</span>)
                : analysis.sections[index]}
            </dd>
          </div>)}
        </dl>
      </div>}
    </div>
  </div>;
}
