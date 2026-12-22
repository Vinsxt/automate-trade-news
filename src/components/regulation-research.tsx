"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore, useRef, useState, type FormEvent } from "react";
import { RegulationVerification } from "@/components/regulation-verification";
import { Button } from "@/components/ui/button";
import { formatJakartaTime } from "@/lib/ai/jakarta-time";
import { readQuotaNotice } from "@/lib/ai/quota-notice";
import { withMinimumLoading } from "@/lib/ai/minimum-loading";
import { RegulationAnswer, statusLabel, type Answer } from "./regulation-answer";
import type { z } from "zod";
import type { previousQuestion } from "@/lib/regulations/hybrid/query";

type Previous = z.output<typeof previousQuestion>;
const subscribe = () => () => {};
class ResearchError extends Error {}

type Product = { hsCode: string; name: string };

type Question = { query: string; productHs?: string; previous?: Previous };
type DailyQuota = { remaining: number; resetAt: string };
type SessionStatus =
  | { state: "ready"; quota: DailyQuota }
  | { state: "verification_required"; siteKey: string }
  | { state: "unavailable" | "sign_in_required" };
const quotaStillApplies = (retryAt: number) => Date.now() < retryAt;
const readSession = (signal: AbortSignal): Promise<SessionStatus> =>
  fetch("/api/guest/session", { signal }).then((response) => response.json());
const post = (body: object, signal: AbortSignal): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  signal,
});

export function RegulationResearch({
  product,
  products,
  offline,
}: {
  offline: boolean;
  product?: Product;
  products: Product[];
}) {
  const [result, setResult] = useState<Answer>();
  const [context, setContext] = useState<Pick<Answer, "researchContext" | "facts" | "answerLanguage" | "query">>();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [selection, setSelection] = useState(product?.hsCode ?? "");
  const endpoint = offline ? "/__owner/ask" : "/api/regulations/ask";
  const id = context?.answerLanguage === "id";
  const lastQuestion = useRef<Question | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const quota = useRef<Awaited<ReturnType<typeof readQuotaNotice>>>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  const [dailyQuota, setDailyQuota] = useState<DailyQuota>();
  const [challenge, setChallenge] = useState<{ siteKey: string; question: Question }>();
  const startingStatus = useRef<AbortController | null>(null);
  useEffect(() => {
    const initial = new AbortController();
    startingStatus.current = initial;

    if (!offline)
      void readSession(initial.signal)
        .then((data) => {
          if (initial.signal.aborted) return;
          if (data.state === "ready") setDailyQuota(data.quota);
          if (data.state === "sign_in_required") setSignInRequired(true);
        })
        .catch(() => {});
    return () => {
      initial.abort();
      controller.current?.abort();
    };
  }, [offline]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controller.current || challenge) return;
    if (quota.current && quotaStillApplies(quota.current.retryAt)) {
      setError(quota.current.message);
      return;
    }
    const fields = new FormData(event.currentTarget);
    const query = String(fields.get("query") ?? "").trim();
    const productHs = String(fields.get("productHs") ?? "");
    if (query.length < 2 || !/[\p{L}\p{N}]/u.test(query)) {
      setError("Enter a question with at least two characters and a letter or number.");
      return;
    }
    startingStatus.current?.abort();
    await submit({ query, ...(productHs && { productHs }), previous: context?.researchContext });
  }

  async function submit(question: Question, canVerify = true) {
    const pending = new AbortController();
    controller.current = pending;
    setLoading(true);
    setResult(undefined);
    setError("");
    try {
      const answer = await withMinimumLoading(
        async () => {
          const response = await fetch(endpoint, post(question, pending.signal));
          const remaining = response.headers.get("X-Research-Remaining");
          const resetAt = response.headers.get("X-Research-Reset");
          if (remaining !== null && resetAt) setDailyQuota({ remaining: Number(remaining), resetAt });
          const limited = await readQuotaNotice(response);
          if (limited) {
            quota.current = limited;
            throw new ResearchError(limited.message);
          }
          if (!offline && response.status === 401 && canVerify) {
            const session = await readSession(pending.signal);
            if (session.state === "sign_in_required") {
              setSignInRequired(true);
              throw new ResearchError("Your session expired. Sign in again to continue.");
            }
            if (session.state === "verification_required") return { siteKey: session.siteKey };
          }
          if (response.status === 400)
            throw new ResearchError("Check your question, HS code and date. Use a valid date up to today.");
          if (response.status === 401)
            throw new ResearchError("Your session expired. Refresh the page and sign in again.");
          if (!response.ok) throw new ResearchError("Regulation search is temporarily unavailable. Try again.");
          return (await response.json()) as Answer;
        },
        offline ? 0 : 2800,
        pending.signal,
      );
      if ("siteKey" in answer) {
        setChallenge({ siteKey: answer.siteKey, question });
      } else {
        if (answer.researchContext) {
          setContext({
            query: answer.query,
            researchContext: answer.researchContext,
            facts: answer.facts,
            answerLanguage: answer.answerLanguage,
          });
          setSelection(answer.researchContext.productHs ?? "");
        }
        lastQuestion.current = question;
        setResult(answer);
      }
    } catch (cause) {
      if (!pending.signal.aborted)
        setError(
          cause instanceof ResearchError
            ? cause.message
            : "Could not reach research. Check your connection and try again.",
        );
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
        const { error } = (await response.json()) as { error: { resetAt: string } };
        const message = `Human verification is at capacity. Try again after ${formatJakartaTime(error.resetAt)}.`;
        quota.current = { message, retryAt: Date.parse(error.resetAt) };
        setChallenge(undefined);
        setError(message);
        return;
      }
      if (!response.ok) {
        return response.status >= 500
          ? "Human verification is temporarily unavailable. Try again."
          : "Human verification couldn’t complete. Try again.";
      }
      const data = (await response.json()) as SessionStatus;
      if (data.state !== "ready") return "Human verification is temporarily unavailable. Try again.";
      pending.signal.throwIfAborted();
      setDailyQuota(data.quota);
      setChallenge(undefined);
      await submit(challenge.question, false);
    } finally {
      if (controller.current === pending) controller.current = null;
    }
  }

  function reset(clearInput = true) {
    setContext(undefined);
    lastQuestion.current = undefined;
    setSelection("");
    setResult(undefined);
    setError("");
    const input = form.current?.querySelector("textarea");
    if (input && clearInput) {
      input.value = "";
      input.focus();
    }
  }
  const facts = context?.facts;
  const details = [
    facts?.commodity ?? products.find((p) => p.hsCode === facts?.hsCode)?.name,
    facts?.hsCode && "HS " + facts.hsCode,
    facts?.destination && (id ? "Tujuan " : "To ") + facts.destination,
    facts?.processing &&
      (id ? (facts.processing === "roasted" ? "Sudah disangrai" : "Belum disangrai") : facts.processing),
    facts?.shipmentDate && (id ? "Tanggal pengiriman " : "Shipment date ") + facts.shipmentDate,
  ].filter(Boolean);
  return (
    <>
      {offline && (
        <aside className="rounded-xl border border-line bg-brand-light px-4 py-3 text-sm text-brand-strong">
          <strong>Local evaluation · Evaluasi lokal</strong>
          <p>Offline keyword search · No AI calls or quota · Snapshot 21 Dec 2026</p>
          <p lang="id">Pencarian lokal tanpa kuota. Periksa kembali status hukum sebelum mengirim barang.</p>
        </aside>
      )}
      <search>
        <form ref={form} className="surface space-y-4 p-4 sm:p-6" action={endpoint} method="post" onSubmit={ask}>
          {context && (
            <div className="space-y-2 border-b border-line pb-4 text-sm" lang={id ? "id" : "en"}>
              <strong>{id ? "Konteks pertanyaan terakhir" : "Last question context"}</strong>
              <div className="flex flex-wrap gap-2">
                {!details.length && <span className="[overflow-wrap:anywhere]">{context.query}</span>}
                {details.map((value, i) => (
                  <span key={i} className="rounded-lg bg-brand-light px-3 py-1 capitalize text-brand-strong">
                    {value}
                  </span>
                ))}
              </div>
              <p className="text-secondary">
                {id
                  ? "Hanya pertanyaan terakhir yang digunakan untuk tindak lanjut."
                  : "Follow-ups use only the last resolved question."}
              </p>
            </div>
          )}
          <div className="space-y-2">
            <label htmlFor="regulation-product-select" className="block font-semibold">
              Product (optional)
            </label>
            <select
              id="regulation-product-select"
              name="productHs"
              value={selection}
              disabled={!ready || loading || Boolean(challenge)}
              onChange={(e) => {
                reset(false);
                setSelection(e.target.value);
              }}
              className="min-h-12 w-full rounded-lg border border-line bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">General export research</option>
              {products.map((item) => (
                <option key={item.hsCode} value={item.hsCode}>
                  {item.name} · HS {item.hsCode}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="regulation-question" className="block font-semibold">
              Your export question
            </label>
            <textarea
              id="regulation-question"
              name="query"
              required
              minLength={2}
              maxLength={360}
              rows={3}
              disabled={!ready}
              readOnly={loading || Boolean(challenge)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  form.current?.requestSubmit();
                }
              }}
              aria-describedby="question-help"
              className="w-full resize-y rounded-lg border border-line bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p id="question-help" className="text-sm text-secondary">
              Include a product, tariff code (HS) or regulation number. Ctrl or ⌘ + Enter to submit.
            </p>
          </div>
          {dailyQuota && !signInRequired && (
            <p className="text-sm text-secondary" role="status">
              {dailyQuota.remaining} daily research {dailyQuota.remaining === 1 ? "request" : "requests"} remaining.
              Resets <time dateTime={dailyQuota.resetAt}>{formatJakartaTime(dailyQuota.resetAt)}</time>.
            </p>
          )}
          {challenge && (
            <>
              <RegulationVerification siteKey={challenge.siteKey} verify={verify} />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  controller.current?.abort();
                  setChallenge(undefined);
                }}
              >
                Cancel verification
              </Button>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" disabled={!ready || loading || Boolean(challenge)}>
              {loading ? "Checking sources…" : "Ask about regulations"}
            </Button>
            <Button type="button" variant="outline" disabled={loading || Boolean(challenge)} onClick={() => reset()}>
              New research
            </Button>
          </div>
          {signInRequired && (
            <p className="text-sm text-secondary">
              <Link className="underline" href="/account">
                Sign in with Google
              </Link>{" "}
              to use AI research.
            </p>
          )}
        </form>
      </search>
      <p role="status" aria-live="polite" className={loading ? "text-sm text-secondary" : "sr-only"}>
        {loading
          ? "Retrieving official sources and checking their status."
          : result
            ? `${statusLabel(result)}${result.generation === "evidence" && result.citations.length ? (result.answerLanguage === "id" ? ". Kutipan resmi tersedia." : ". Official excerpts available.") : ""}`
            : ""}
      </p>
      {error && (
        <p role="alert" className="surface p-4">
          {error}
        </p>
      )}
      {result && <RegulationAnswer result={result} />}
      {result && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const input = form.current?.querySelector("textarea");
            input?.focus();
            input?.select();
          }}
        >
          {result.answerLanguage === "id" ? "Ajukan pertanyaan lanjutan" : "Ask a follow-up"}
        </Button>
      )}
      {result?.canRetryGeneration && !offline && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (lastQuestion.current && !controller.current) void submit(lastQuestion.current);
          }}
        >
          Retry answer generation
        </Button>
      )}
    </>
  );
}
