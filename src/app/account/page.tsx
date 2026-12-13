import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { TradeHeader } from "@/components/trade-header";
import { Button } from "@/components/ui/button";
import { freeResearch, verifiedAccount } from "@/lib/auth/account";

const messages = {
  unavailable: "Google sign-in is temporarily unavailable.",
  callback: "Sign-in could not be completed. Start again from this page.",
  logout: "Sign-out could not be completed. Try again.",
} as const;

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  await connection();
  const [store, params] = await Promise.all([cookies(), searchParams]);
  const user = await verifiedAccount(store.getAll(), () => {});
  const error = typeof params.error === "string" && Object.hasOwn(messages, params.error)
    ? messages[params.error as keyof typeof messages] : null;
  return <div className="surface max-w-xl space-y-4 p-5 sm:p-7">
    {error && <p role="alert" className="text-sm text-secondary">{error}</p>}
    {user ? <>
      <p className="break-all text-sm text-secondary">Signed in{user.email && <> as <strong>{user.email}</strong></>}.</p>
      <p className="text-sm text-secondary">Free plan · {freeResearch.daily} AI questions per day and {freeResearch.monthly} per calendar month.</p>
      <Link className="underline" href="/regulations">Open regulation research</Link>
      <form method="post" action="/auth"><Button type="submit" name="action" value="logout" variant="outline">Sign out</Button></form>
    </> : <>
      <p className="text-sm text-secondary">Sign in with Google to use AI research. You can browse trade data without an account.</p>
      <Button asChild><a href="/auth">Continue with Google</a></Button>
    </>}
  </div>;
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return <>
    <TradeHeader />
    <main id="main-content" className="mx-auto max-w-[1320px] space-y-5 px-4 py-10 sm:px-8 lg:px-12">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Account</h1>
      <Suspense fallback={<p>Loading account…</p>}><Account searchParams={searchParams} /></Suspense>
    </main>
  </>;
}
