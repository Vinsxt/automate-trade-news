"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RegulationVerification } from "@/components/regulation-verification";
import { Button } from "@/components/ui/button";
import { formatJakartaTime } from "@/lib/ai/jakarta-time";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";
import type { answerFromEvidence } from "@/lib/regulations/answers/answer";
import type { z } from "zod";
import type { previousQuestion } from "@/lib/regulations/hybrid/query";

type Previous = z.output<typeof previousQuestion>;
type Answer = ReturnType<typeof answerFromEvidence> & { canRetryGeneration?: boolean; researchContext?: Previous; interpretation?: string };
const statusLabels: Record<Answer["evidenceStatus"], string> = {
  supported: "Supported by retrieved evidence", partial: "Partial evidence", insufficient: "Insufficient evidence",
  conflicting: "Conflicting official sources", requires_verification: "Verification needed",
};
const legalLabels: Record<string, string> = {
  ACTIVE: "Active", REPEALED: "Repealed", EXPIRED: "Expired",
  NOT_YET_EFFECTIVE: "Not yet effective", UNKNOWN: "Status unknown",
};
const warningLabels: Record<string, string> = {
  conflicting_official_metadata: "Official sources disagree about one or more regulatory details.",
  unresolved_relationship: "Part of the amendment chain is missing from the corpus.",
  status_needs_reverification: "The legal status needs a fresh check.",
  effective_date_unknown: "The effective date could not be established.",
  status_unknown: "The legal status is unknown.",
  provision_scope_requires_review: "Check which part of the provision is affected.",
  transitional_rules_require_review: "Transitional provisions may affect applicability.",
  guidance_cites_changed_law: "The guidance refers to legislation that has changed.",
  relationship_effective_date_unknown: "The effective date of a related change is unknown.",
  source_reports_inapplicable: "The official source reports the provision as inapplicable.",
  destination_country_rules_outside_scope: "Destination-country import rules are outside this corpus.",
  product_specific_evidence_unavailable: "Only general evidence is available for this product and question.",
  verify_national_tariff_line_and_conditions: "Check the exact Indonesian tariff line and any product conditions.",
  incomplete_hs_code: "Enter a complete tariff code to check product-specific evidence.",
  product_context_unresolved: "The product selection could not be confirmed.",
  commodity_evidence_missing: "The corpus lacks verified evidence specific to this commodity.",
  historical_date_unspecified: "No historical date was supplied.",
  semantic_search_unavailable: "The search used keyword matches.",
};

type Product = { hsCode: string; name: string };

type Question = { query: string; productHs?: string; previous?: Previous };
type DailyQuota = { remaining: number; resetAt: string };
type SessionStatus = { state: "ready"; quota?: DailyQuota; trialRemaining?: number } | { state: "verification_required"; siteKey: string } | { state: "unavailable" | "sign_in_required" };
const quotaStillApplies = (retryAt: number) => Date.now() < retryAt;
const readSession = (signal: AbortSignal): Promise<SessionStatus> =>
  fetch("/api/guest/session", { signal }).then((response) => response.json());
const post = (body: object, signal: AbortSignal): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
});

export function RegulationResearch({ product, products, trial = false }: { product?: Product; products: Product[]; trial?: boolean }) {
  const [result, setResult] = useState<Answer>();
  const previous = useRef<Previous | undefined>(undefined);
  const lastQuestion = useRef<Question | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const quota = useRef<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  const [dailyQuota, setDailyQuota] = useState<DailyQuota>();
  const [trialRemaining, setTrialRemaining] = useState<number>();
  const [challenge, setChallenge] = useState<{ siteKey: string; question: Question; requestId: string }>();
  const startingStatus = useRef<AbortController | null>(null);
  useEffect(() => {
    const initial = new AbortController();
    startingStatus.current = initial;
    void readSession(initial.signal).then((data) => {
      if (initial.signal.aborted) return;
      if (data.state === "ready") { setDailyQuota(data.quota); setTrialRemaining(data.trialRemaining); }
      if (data.state === "sign_in_required") setSignInRequired(true);
    }).catch(() => {});
    return () => { initial.abort(); controller.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!trial || trialRemaining === undefined) return;
    // Jakarta midnight is 17:00 UTC. Discard the stale snapshot on an open tab.
    const now = Date.now();
    const nextDay = 86_400_000 - ((now + 7 * 3_600_000) % 86_400_000);
    const timer = window.setTimeout(() => setTrialRemaining(undefined), nextDay);
    return () => window.clearTimeout(timer);
  }, [trial, trialRemaining]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controller.current || challenge) return;
    if (quota.current && quotaStillApplies(quota.current.retryAt)) { setError(quota.current.message); return; }
    const fields = new FormData(event.currentTarget);
    const query = String(fields.get("query") ?? "").trim();
    const productHs = String(fields.get("productHs") ?? "");
    if (query.length < 2) { setError("Enter a question with at least two characters."); return; }
    startingStatus.current?.abort();
    await submit({ query, ...(productHs && { productHs }), previous: previous.current });
  }

  async function submit(question: Question, canVerify = true, requestId = crypto.randomUUID()) {
    const pending = new AbortController();
    controller.current = pending;
    setLoading(true);
    setResult(undefined);
    setError("");
    if (trial) setTrialRemaining(undefined);
    try {
      const answer = await withMinimumLoading(async () => {
        const response = await fetch("/api/regulations/ask", {
          ...post(question, pending.signal), headers: { "Content-Type": "application/json", "X-Research-Request-Id": requestId },
        });
        const credits = response.headers.get("X-Trial-Remaining");
        if (credits !== null) setTrialRemaining(Number(credits));
        if (trial && response.status === 429 && !response.headers.has("Retry-After")) {
          throw new Error("Kapasitas uji coba sudah habis.");
        }
        const remaining = response.headers.get("X-Research-Remaining");
        const resetAt = response.headers.get("X-Research-Reset");
        if (remaining !== null && resetAt) setDailyQuota({ remaining: Number(remaining), resetAt });
        const limited = await readQuotaNotice(response);
        if (trial && response.status === 429 && credits === "0") {
          return null;
        }
        if (limited) { quota.current = limited; throw new Error(limited.message); }
        if (response.status === 401 && canVerify) {
          const session = await readSession(pending.signal);
          if (session.state === "sign_in_required") {
            setSignInRequired(true);
            throw new Error("Sign in to use AI research.");
          }
          if (session.state === "verification_required") return { siteKey: session.siteKey };
          if (session.state === "ready") return { siteKey: null };
        }
        if (!response.ok) throw new Error(trial ? "Riset regulasi sementara tidak tersedia. Coba lagi nanti." : "Regulation search is temporarily unavailable. Try again.");
        return await response.json() as Answer;
      }, 2800, pending.signal);
      if (!answer) return;
      if ("siteKey" in answer) {
        if (answer.siteKey) setChallenge({ siteKey: answer.siteKey, question, requestId });
        else {
          await submit(question, false, requestId);
        }
      } else {
        if (answer.researchContext) previous.current = answer.researchContext;
        lastQuestion.current = question;
        setResult(answer);
      }
    } catch (cause) {
      if (!pending.signal.aborted) setError(cause instanceof Error ? cause.message : "Regulation search is temporarily unavailable. Try again.");
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setLoading(false);
    }
  }

  async function verify(token: string) {
    if (!challenge) return "Submit your question to start verification.";
    const pending = new AbortController();
    controller.current = pending;
    try {
      const response = await fetch("/api/guest/session", post({ token }, pending.signal));
      pending.signal.throwIfAborted();
      if (response.status === 429) {
        const { error } = await response.json() as { error: { resetAt: string } };
        const message = `Human verification is at capacity. Try again after ${formatJakartaTime(error.resetAt)}.`;
        quota.current = { message, retryAt: Date.parse(error.resetAt) };
        setChallenge(undefined);
        setError(message);
        return;
      }
      if (!response.ok) {
        return response.status >= 500 ? "Human verification is temporarily unavailable. Try again."
          : "Human verification couldn’t complete. Try again.";
      }
      const data = await response.json() as SessionStatus;
      if (data.state !== "ready") return "Human verification is temporarily unavailable. Try again.";
      pending.signal.throwIfAborted();
      setDailyQuota(data.quota);
      setTrialRemaining(data.trialRemaining);
      setChallenge(undefined);
      await submit(challenge.question, false, challenge.requestId);
    } finally {
      if (controller.current === pending) controller.current = null;
    }
  }

  const sources = new Map(result?.citations.map((citation) => [citation.id, citation]));
  const answerMode = result?.evidenceStatus === "supported"
    ? result.generation === "gemini" || result.generation === "cache" || result.interpretation === "gemini"
      ? trial ? "Jawaban dengan bantuan AI" : "AI-assisted answer"
      : result.generation === "direct" ? trial ? "Jawaban langsung dari peraturan" : "Direct regulatory evidence answer" : null
    : result?.citations.length ? trial ? "Kutipan resmi" : "Official excerpts" : null;
  const resultStatus = result?.evidenceStatus === "partial" && trial ? "Bukti sebagian"
    : result ? statusLabels[result.evidenceStatus] : null;
  const warningText = (warning: string) => warning === "product_specific_evidence_unavailable" && !result?.citations.length
    ? "The corpus has no verified evidence for this product and question." : warningLabels[warning];
  return <>
    <search>
      <form ref={form} className="surface space-y-4 p-4 sm:p-6" action="/api/regulations/ask" method="post" onSubmit={ask}>
        <div className="space-y-2">
          <label htmlFor="regulation-product-select" className="block font-semibold">{trial ? "Produk (opsional)" : "Product (optional)"}</label>
          <select id="regulation-product-select" name="productHs" key={product?.hsCode} defaultValue={product?.hsCode ?? ""} disabled={Boolean(challenge)}
            className="min-h-12 w-full rounded-lg border border-line bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">{trial ? "Riset ekspor umum" : "General export research"}</option>
            {products.map((item) => <option key={item.hsCode} value={item.hsCode}>{item.name} · HS {item.hsCode}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="regulation-question" className="block font-semibold">{trial ? "Pertanyaan ekspor Anda" : "Your export question"}</label>
          <textarea id="regulation-question" name="query" required minLength={2} maxLength={360} rows={3}
            placeholder={trial ? "Contoh: Dokumen apa saja yang diperlukan untuk ekspor?" : "Example: What basic documents do I need to start exporting?"}
            readOnly={Boolean(challenge)} aria-describedby="question-help" className="w-full resize-y rounded-lg border border-line bg-background p-3 text-base placeholder:text-muted/75 focus-visible:ring-2 focus-visible:ring-ring" />
          <p id="question-help" className="text-sm text-secondary">{trial ? "Untuk contoh di atas, pilih Riset ekspor umum. Jika perlu, sertakan produk, kode HS, atau nomor peraturan." : "Include a product name, HS code, or regulation number if you know it."}</p>
        </div>
        {signInRequired && <p className="text-sm text-secondary"><Link className="underline" href="/account">Sign in with Google</Link> to use AI research.</p>}
        {dailyQuota && !signInRequired && <p className="text-sm text-secondary" role="status">
          {dailyQuota.remaining} daily research {dailyQuota.remaining === 1 ? "request" : "requests"} remaining.
          Resets <time dateTime={dailyQuota.resetAt}>{formatJakartaTime(dailyQuota.resetAt)}</time>.
        </p>}
        {trial && trialRemaining !== undefined && <p className="text-sm text-secondary" role="status">{trialRemaining === 0
          ? "Kuota bersama hari ini habis. Coba lagi pukul 00.00 WIB."
          : `Sisa kuota bersama hari ini ${trialRemaining} dari 5 pertanyaan.`}</p>}
        {challenge && <>
          <RegulationVerification siteKey={challenge.siteKey} verify={verify} />
          <Button type="button" variant="outline" onClick={() => {
            controller.current?.abort();
            setChallenge(undefined);
          }}>Cancel verification</Button>
        </>}
        <Button type="submit" size="lg" disabled={loading || Boolean(challenge) || (trial && trialRemaining === 0)}>{trial
          ? loading ? "Memeriksa sumber…" : "Ajukan pertanyaan"
          : loading ? "Checking sources…" : "Ask about regulations"}</Button>
      </form>
    </search>
    <p role="status" aria-live="polite" className={loading ? "text-sm text-secondary" : "sr-only"}>
      {loading ? "Retrieving official sources and checking their status." : result
        ? [resultStatus, answerMode].filter(Boolean).join(". ") : ""}
    </p>
    {error && <p role="alert" className="surface p-4">{error}</p>}
    {result && <section aria-labelledby="regulation-result" className="space-y-5">
      <div className="surface space-y-3 p-4 sm:p-6">
        <h2 id="regulation-result" className="section-title">{resultStatus}</h2>
        <p>{result.answer}</p>
        {answerMode && <p className="text-sm font-semibold">{answerMode}</p>}
        {result.missingInformation?.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-secondary">
          {result.missingInformation.map((missing) => <li key={missing}>{missing}</li>)}
        </ul>}
        {result.canRetryGeneration &&
          <Button type="button" variant="outline" onClick={() => { if (lastQuestion.current) void submit(lastQuestion.current); }}>Retry answer generation</Button>}
        <p className="text-sm text-secondary">
          {result.coverage.jurisdiction} · {result.mode === "historical" ? "Historical as of" : "Checked for"} <time dateTime={result.asOf}>{result.asOf}</time>
          {" · "}{result.coverage.latestRelevantVerification ? <>Latest verification <time dateTime={result.coverage.latestRelevantVerification}>{result.coverage.latestRelevantVerification}</time></> : "Verification date unavailable"}
        </p>
        {result.warnings.some(warningText) &&
          <ul className="list-disc space-y-1 pl-5 text-sm text-secondary">
            {result.warnings.flatMap((warning) => warningText(warning) ? [<li key={warning}>{warningText(warning)}</li>] : [])}
          </ul>}
      </div>
      {result.sections.map((section, index) => <article key={index} className="surface space-y-3 p-4 sm:p-6">
        <h3 className="section-title">{section.title}</h3>
        {section.content && <p>{section.content} {section.evidenceIds.map((id) =>
          <a key={id} className="ml-1 underline" href={`#regulation-source-${id}`}>[{id}]</a>)}</p>}
        {!section.content && section.evidenceIds.flatMap((id) => {
          const source = sources.get(id);
          if (!source) return [];
          return [<div key={id} className="space-y-1">
            <p className="text-sm text-secondary">{source.binding ? "Legislation" : "Official guidance"}</p>
            <blockquote className="whitespace-pre-line break-words border-l-2 border-line pl-3">{source.text}</blockquote>
            <a className="inline-flex min-h-12 items-center underline" href={`#regulation-source-${id}`}>[{id}] Source details</a>
          </div>];
        })}
      </article>)}
      {result.citations.length > 0 && <section aria-labelledby="official-sources" className="surface space-y-3 p-4 sm:p-6">
        <h3 id="official-sources" className="section-title">Official sources</h3>
        {result.citations.map((source) => <article id={`regulation-source-${source.id}`} key={source.id} className="scroll-mt-4 space-y-2 border-t border-line pt-3">
          <h4 className="font-semibold">[{source.id}] {source.title}</h4>
          <p className="text-sm text-secondary">{[source.identifier, source.article ? `Pasal ${source.article}` : source.section, source.paragraph,
            source.annex, source.pageStart ? `PDF p. ${source.pageStart}${source.pageEnd && source.pageEnd !== source.pageStart ? `–${source.pageEnd}` : ""}` : null].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-secondary">Effective {source.effectiveDate ?? "date unavailable"} · Verified {source.verifiedOn ?? "date unavailable"}{source.legalStatus && ` · ${legalLabels[source.legalStatus] ?? "Status unknown"}`}</p>
          {source.applicability === "general_export" && <p className="text-sm text-secondary">General export provision</p>}
          {source.productEvidence && <p className="text-sm text-secondary">
            {[source.productEvidence.edition, source.productEvidence.original,
              source.annex ? `Row ${source.productEvidence.row}` : source.productEvidence.row, source.productEvidence.conditions].join(" · ")}
          </p>}
          {source.sourceUrls.map((url, i) => <a key={url} className="mr-4 inline-flex min-h-12 items-center underline" href={url}>
            {i === 0 ? "Official record" : `Official attachment ${i}`}
          </a>)}
          <details>
            <summary className="flex min-h-12 cursor-pointer items-center font-medium underline">Original excerpt and context</summary>
            <div className="space-y-3 pb-3">
              <blockquote className="whitespace-pre-line break-words">{source.text}</blockquote>
              {source.context.map((entry, i) => <blockquote key={i} className="whitespace-pre-line break-words text-secondary">{entry.text}</blockquote>)}
              {source.amendments.length > 0 && <ul className="list-disc pl-5 text-sm">{source.amendments.map((entry, i) =>
                <li key={i}>{entry.kind} · {entry.identifier}{entry.unresolved ? " · Verification needed" : ""}
                  {entry.sourceUrl && <> · <a className="underline" href={entry.sourceUrl}>Official amendment evidence</a></>}
                </li>)}</ul>}
            </div>
          </details>
        </article>)}
      </section>}
    </section>}
  </>;
}
