import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PRODUCTS } from "@/lib/trade/cohort";

async function Destination({ searchParams }: PageProps<"/rankings">) {
  const { product } = await searchParams;
  return redirect(typeof product === "string" && Object.hasOwn(PRODUCTS, product) ? `/mulai/${product}` : "/#products");
}

export default function RankingsPage(props: PageProps<"/rankings">) {
  return <Suspense><Destination {...props} /></Suspense>;
}
