import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { TradeHeader } from "@/components/trade-header";
import { Button } from "@/components/ui/button";
import { accountSubject, verifiedAccount } from "@/lib/auth/account";
import { readAccountQuota } from "@/lib/ai/account-quota";
import { formatJakartaTime } from "@/lib/ai/jakarta-time";

const messages = {
  unavailable: "Google sign-in is temporarily unavailable.",
  callback: "Sign-in could not be completed. Start again from this page.",
  logout: "Sign-out could not be completed. Try again.",
} as const;

function Allowance({ name, used, limit, remaining, resetAt }: {
  name: string; used: number; limit: number; remaining: number; resetAt: string;
}) {
  return <div className="rounded-lg border border-line bg-background p-4">
    <dt className="text-sm font-semibold text-ink">{name}</dt>
    <dd className="mt-1 text-sm text-secondary">
      <p className="tabular-nums"><strong className="text-ink">{remaining} remaining</strong> · {used} of {limit} used</p>
      <p className="mt-1">Resets <time dateTime={resetAt}>{formatJakartaTime(resetAt)}</time></p>
    </dd>
  </div>;
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  await connection();
  const [store, params] = await Promise.all([cookies(), searchParams]);
  const user = await verifiedAccount(store.getAll(), () => {});
  const pool = process.env.NODE_ENV === "production" ? "production" : "local";
  const quota = user && await readAccountQuota(pool, accountSubject(user.id)).catch(() => null);
  const error = typeof params.error === "string" && Object.hasOwn(messages, params.error)
    ? messages[params.error as keyof typeof messages] : null;
  return <div className="surface space-y-4 p-5 sm:p-7">
    {error && <p role="alert" className="text-sm text-secondary">{error}</p>}
    {user ? <>
      <p className="break-all text-sm text-secondary">Signed in{user.email && <> as <strong>{user.email}</strong></>}.</p>
      {quota ? <>
        <h2 className="text-xl font-semibold text-ink">{quota.plan === "pro" ? "Pro plan" : "Free plan"}</h2>
        {quota.expiresAt && <p className="text-sm text-secondary">Pro access expires <time dateTime={quota.expiresAt}>{formatJakartaTime(quota.expiresAt)}</time>.</p>}
        <dl className="grid gap-3 sm:grid-cols-2">
          <Allowance name="Daily research" {...quota.daily} />
          <Allowance name={quota.plan === "pro" ? "Current billing period" : "Calendar month"} {...quota.period} />
        </dl>
      </> : <p role="status" className="text-sm text-secondary">Plan and allowance are temporarily unavailable.</p>}
      <div className="flex flex-wrap items-center gap-4">
        <Link className="underline" href="/regulations">Open regulation research</Link>
        <form method="post" action="/auth"><Button type="submit" name="action" value="logout" variant="outline">Sign out</Button></form>
      </div>
    </> : <>
      <p className="text-sm text-secondary">Sign in with Google to use AI research. You can browse trade data without an account.</p>
      <Button asChild><a href="/auth">Continue with Google</a></Button>
    </>}
  </div>;
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return <>
    <TradeHeader />
    <main id="main-content" className="mx-auto max-w-[960px] space-y-8 px-4 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Account</h1>
      <Suspense fallback={<p>Loading account…</p>}><Account searchParams={searchParams} /></Suspense>
      <section aria-labelledby="research-plans" className="space-y-3">
        <h2 id="research-plans" className="text-xl font-semibold text-ink">Research plans</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="surface space-y-2 p-5">
            <h3 className="font-semibold text-ink">Free</h3>
            <p className="text-sm text-secondary">5 questions per day · 50 per calendar month</p>
          </div>
          <div className="surface space-y-2 p-5">
            <h3 className="font-semibold text-ink">Pro</h3>
            <p className="text-sm text-secondary">20 questions per day · 300 per 30-day period</p>
            <p className="text-sm text-secondary">Manually renewable. Upgrades are not available yet.</p>
          </div>
        </div>
      </section>
    </main>
  </>;
}
