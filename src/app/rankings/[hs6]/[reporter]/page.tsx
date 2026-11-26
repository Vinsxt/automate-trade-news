import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PRODUCTS } from "@/lib/trade/cohort";

async function Destination({ params }: PageProps<"/rankings/[hs6]/[reporter]">) {
  const { hs6, reporter } = await params;
  if (!Object.hasOwn(PRODUCTS, hs6) || !/^\d{1,3}$/.test(reporter)) notFound();
  return redirect(`/mulai/${hs6}?market=${reporter}`);
}

export default function MarketPage(props: PageProps<"/rankings/[hs6]/[reporter]">) {
  return <Suspense><Destination {...props} /></Suspense>;
}
