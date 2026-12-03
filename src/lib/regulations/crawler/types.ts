import type { CheerioAPI } from "cheerio";

export const sourceIds = ["bpk", "kemendag", "djbc", "ditjen_pp"] as const;
export type SourceId = (typeof sourceIds)[number];
export type RequestKind = "LISTING" | "SEARCH_RESULTS" | "REGULATION_DETAIL" | "GUIDANCE_PAGE" | "RELATED_REGULATION";

export type DiscoveryLink = {
  href: string;
  kind: RequestKind;
  title?: string;
};

export type LegalRelationship = {
  href?: string;
  identifier: string;
  type: "amends" | "amended_by" | "revokes" | "revoked_by" | "replaces" | "replaced_by" | "implements" | "references";
  locator: string;
  scope?: "document" | "partial" | "unknown";
  provisions?: import("../validity/relationships").ProvisionChange[];
  evidence?: string;
};

export type GuidanceContent = {
  sourceUrl: string;
  publishedAt: string | null;
  updatedAt: string | null;
  sections: { heading: string; text: string }[];
  faq: { question: string; answer: string }[];
  links: { title: string; url: string }[];
};

export type DiscoveredDocument = {
  title: string;
  category: "legislation" | "guidance" | "faq" | "procedure";
  type?: string;
  number?: string;
  year?: number;
  authority?: string;
  sourceInstitution?: string;
  subject?: string;
  description?: string;
  enactedOn?: string;
  promulgatedOn?: string;
  effectiveOn?: string;
  legalStatus?: string;
  expiresOn?: string;
  publishedOn?: string;
  updatedOn?: string;
  raw: Record<string, string>;
  pdfLinks: string[];
  annexLinks?: string[];
  relationships: LegalRelationship[];
  guidance?: string;
  guidanceContent?: GuidanceContent;
};

export type SourceAdapter = {
  id: SourceId;
  hosts: readonly string[];
  seeds: readonly string[];
  categories: readonly DiscoveredDocument["category"][];
  search?(topic: string): string;
  candidateKey?(document: DiscoveredDocument): string | undefined;
  classify(url: URL): RequestKind | undefined;
  isDownload(url: URL): boolean;
  inspect($: CheerioAPI, url: URL, kind: RequestKind): { links: DiscoveryLink[]; document?: DiscoveredDocument };
};
