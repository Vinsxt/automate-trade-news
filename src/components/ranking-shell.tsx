import Link from "next/link";
import type { ReactNode } from "react";
import { BPS_URL } from "@/lib/bps/exports";
import { merchantPrototype } from "@/lib/merchant-prototype";
import { TradeHeader } from "./trade-header";

export function RankingShell({ children, beginner = false }: { children: ReactNode; beginner?: boolean }) {
  return (
    <div className="research-shell flex min-h-screen flex-col">
      <TradeHeader />
      <main id="main-content" tabIndex={-1} className={`mx-auto w-full flex-1 space-y-6 px-4 py-7 sm:px-8 sm:py-10 ${beginner ? "max-w-5xl" : "max-w-6xl"}`}>
      {children}
      {!merchantPrototype && <footer className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line pt-3 text-sm text-muted">
        <Link className="inline-flex min-h-11 items-center underline" href="/methodology">Methodology</Link>
        <p>Data source: <a className="underline" href={BPS_URL}>BPS Statistics Indonesia</a>.</p>
      </footer>}
      </main>
    </div>
  );
}

export const formatNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function SnapshotDate({ publishedAt, stale }: { publishedAt: string; stale: boolean }) {
  const date = new Date(publishedAt);
  return <span>Published <time dateTime={publishedAt}>{date.toISOString().slice(0, 10)} UTC</time>{stale && " · Over one year old"}</span>;
}
