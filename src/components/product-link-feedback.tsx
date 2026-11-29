"use client";

import { ArrowUpRight } from "lucide-react";
import { useLinkStatus } from "next/link";

export function ProductLinkFeedback() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" data-pending={pending || undefined} className="product-link-feedback relative grid size-[17px] shrink-0 place-items-center text-brand-strong">
    <ArrowUpRight size={17} />
  </span>;
}
