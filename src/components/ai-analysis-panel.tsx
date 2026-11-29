"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import type { CoffeeAnalysisView } from "@/lib/ai/coffee-analysis";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";

export function AiAnalysisPanel({ endpoint, fallback, minimumLoadingMs = 2200 }: {
  endpoint: string;
  fallback: CoffeeAnalysisView;
  minimumLoadingMs?: number;
}) {
  const panelId = useId();
  const active = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<CoffeeAnalysisView | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function request() {
    if (active.current) return;
    if (open) {
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setOpen(true);
    setLoading(true);
    setAnalysis(null);
    try {
      const result = await withMinimumLoading(async () => {
        const response = await fetch(endpoint, { method: "POST", signal: controller.signal, cache: "no-store" });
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
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-intelligence text-primary-foreground"><Sparkles size={16} aria-hidden="true" /></span> Predict with AI
      <ChevronDown size={16} className={`ml-auto shrink-0 motion-safe:transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
    <div id={panelId} hidden={!open} className="border-t border-line">
      <p role="status" className={loading ? "flex min-h-14 items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink" : "sr-only"}>
        {loading ? <><span aria-hidden="true" className="ai-spinner" />Preparing AI insights…</>
          : analysis ? "Outlook ready." : ""}
      </p>
      {analysis && <div className="space-y-4 p-4 text-sm leading-relaxed">
        <p className="text-xs text-muted">
          {analysis.state === "outdated" && <strong>Outdated analysis · </strong>}
          {analysis.state === "data" && <strong>Data-based outlook · </strong>}
          {analysis.generatedAt && <>Generated <time dateTime={analysis.generatedAt}>{new Date(analysis.generatedAt).toISOString().slice(0, 10)} UTC</time> · </>}
          BPS · {analysis.coverage}
        </p>
        <dl className="grid gap-4 sm:grid-cols-3">
          {["Leading market", "Opportunity", "Caution"].map((label, index) => <div key={label} className="border-t border-line pt-3">
            <dt className="font-semibold text-ink">{label}</dt>
            <dd className="mt-1">
              {analysis.sections[index]?.match(/\S+\s*/g)?.map((word, position) =>
                <span key={position} className="analysis-word" style={{ animationDelay: `${index * 180 + position * 48}ms` }}>{word}</span>)}
            </dd>
          </div>)}
        </dl>
      </div>}
    </div>
  </div>;
}
