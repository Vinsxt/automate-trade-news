import type { LegalRelationship } from "../crawler/types";
import { jakartaDate } from "./dates";
import { instrumentKey, relationshipScope, type ProvisionChange } from "./relationships";
import { normalizeLegalStatus, reportsInapplicable, type LegalStatus } from "./status";

export type RegulationRecord = {
  id: string;
  title: string;
  category: string;
  type?: string | null;
  number?: string | null;
  year?: number | null;
  firstDiscoveredAt: string;
  lastCheckedAt: string;
};
export type DateEvidence = { effectiveOn: string; url: string; locator: string };
export type StatusEvidence = {
  documentId: string;
  sourceUrl: string;
  observedAt: string;
  verifiedOn: string | null;
  reportedStatus: string | null;
  enactedOn: string | null;
  promulgatedOn: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  publishedOn: string | null;
  updatedOn: string | null;
  relationships: LegalRelationship[];
};
export type ExtractedEvidence = {
  documentId: string;
  url: string;
  starts: DateEvidence[];
  otherDates?: { field: "enactedOn" | "promulgatedOn" | "expiresOn"; value: string; url: string; locator: string }[];
  relationships: LegalRelationship[];
  review: ProvisionChange[];
};
export type RelatedRegulation = {
  from: string | null;
  to: string | null;
  kind: LegalRelationship["type"];
  identifier: string;
  evidenceUrl: string;
  observedAt?: string;
  locator: string;
  scope: ReturnType<typeof relationshipScope>;
  evidence?: string;
  provisions: ProvisionChange[];
};

const inverse: Partial<Record<LegalRelationship["type"], LegalRelationship["type"]>> = {
  amended_by: "amends", revoked_by: "revokes", replaced_by: "replaces",
};
const negative = (status: LegalStatus) => status === "REPEALED" || status === "EXPIRED" || status === "NOT_YET_EFFECTIVE";
const uniq = <T,>(values: T[]) => [...new Set(values)];

export function resolveRegulationCorpus(input: {
  documents: RegulationRecord[];
  observations: StatusEvidence[];
  extracted?: ExtractedEvidence[];
  asOf: string;
  freshnessDays: number;
  historical?: boolean;
}) {
  const { documents, observations, extracted = [], asOf, freshnessDays, historical } = input;
  const records = new Map(documents.map((record) => [record.id, record]));
  const checked = new Map<string, StatusEvidence>();
  for (const row of observations) {
    const latest = checked.get(row.sourceUrl);
    if (!latest || latest.observedAt < row.observedAt) checked.set(row.sourceUrl, row);
  }
  const current = [...checked.values()];
  const instruments = new Map<string, string[]>();
  for (const row of documents) {
    const key = row.category === "legislation" && row.type && row.number && row.year
      ? instrumentKey(`${row.type} Nomor ${row.number} Tahun ${row.year}`) : null;
    if (key) instruments.set(key, [...(instruments.get(key) ?? []), row.id]);
  }
  const links: RelatedRegulation[] = [];
  const knownRelations = new Set<string>();
  for (const row of [
    ...observations.toSorted((a, b) => b.observedAt.localeCompare(a.observedAt)).map((entry) => ({ documentId: entry.documentId, url: entry.sourceUrl, observedAt: entry.observedAt, relationships: entry.relationships })),
    ...extracted.map((entry) => ({ ...entry, observedAt: undefined })),
  ]) {
    for (const relation of row.relationships) {
      const signature = JSON.stringify([row.documentId, row.url, relation]);
      if (knownRelations.has(signature)) continue;
      knownRelations.add(signature);
      const key = instrumentKey(relation.identifier);
      const matches = key ? instruments.get(key) : undefined;
      const byUrl = relation.href ? checked.get(relation.href)?.documentId : undefined;
      const target = byUrl && (!matches?.length || matches.includes(byUrl)) ? byUrl
        : !byUrl && matches?.length === 1 ? matches[0] : null;
      if (target === row.documentId) continue;
      const direction = inverse[relation.type];
      links.push({
        from: direction ? target : row.documentId, to: direction ? row.documentId : target,
        kind: direction ?? relation.type, identifier: relation.identifier, scope: relationshipScope(relation),
        evidenceUrl: row.url, observedAt: row.observedAt, locator: relation.locator, evidence: relation.evidence,
        provisions: relation.provisions ?? [],
      });
    }
  }

  const resolved = new Map(documents.map((document) => {
    const latest = current.filter((row) => row.documentId === document.id);
    const history = observations.filter((row) => row.documentId === document.id);
    const extractedDates = extracted.filter((row) => row.documentId === document.id);
    const effectiveDateEvidence = extractedDates.flatMap((row) => row.starts);
    const signedDateEvidence = extractedDates.flatMap((row) => row.otherDates ?? []);
    const dateFields = ["enactedOn", "promulgatedOn", "effectiveOn", "expiresOn", "publishedOn", "updatedOn"] as const;
    const conflicts: { field: string; values: { value: string; url: string }[] }[] = [];
    const dates = Object.fromEntries(dateFields.map((field) => {
      const values = latest.flatMap((row) => row[field] ? [{ value: row[field], url: row.sourceUrl }] : []);
      if (field === "effectiveOn") values.push(...effectiveDateEvidence.map((datum) => ({ value: datum.effectiveOn, url: datum.url })));
      values.push(...signedDateEvidence.filter((datum) => datum.field === field).map(({ value, url }) => ({ value, url })));
      const distinct = uniq(values.map(({ value }) => value));
      if (distinct.length > 1 && field !== "publishedOn" && field !== "updatedOn") conflicts.push({ field, values });
      return [field, distinct.length === 1 ? distinct[0] : null];
    })) as Record<(typeof dateFields)[number], string | null>;
    const statuses = (historical ? history.filter((row) => jakartaDate(row.observedAt) <= asOf)
      .filter((row, _, rows) => !rows.some((other) => other.sourceUrl === row.sourceUrl && other.observedAt > row.observedAt)) : latest)
      .flatMap((row) => {
        const value = normalizeLegalStatus(row.reportedStatus);
        return value !== "UNKNOWN" || reportsInapplicable(row.reportedStatus) ?
          [{ value: reportsInapplicable(row.reportedStatus) ? "INACTIVE_UNSPECIFIED" as const : value, url: row.sourceUrl }] : [];
      });
    const statusValues = uniq(statuses.map(({ value }) => value));
    const lastVerifiedOn = history.filter((row) => !historical ||
      (jakartaDate(row.observedAt) <= asOf && row.verifiedOn && row.verifiedOn <= asOf)).flatMap((row) => row.verifiedOn ?? []).sort().at(-1) ?? null;
    const stale = !lastVerifiedOn || (Date.parse(asOf) - Date.parse(lastVerifiedOn)) / 86_400_000 > freshnessDays;
    const startsAfterAsOf = dates.effectiveOn ? dates.effectiveOn > asOf
      : historical && [dates.enactedOn, dates.promulgatedOn].some((date) => date && date > asOf);
    const temporal = startsAfterAsOf ? "NOT_YET_EFFECTIVE"
      : dates.expiresOn && dates.expiresOn < asOf ? "EXPIRED" : null;
    const reported = statusValues.length === 1 && statusValues[0] !== "INACTIVE_UNSPECIFIED" ? statusValues[0] : "UNKNOWN";
    if (statusValues.length > 1 || (temporal === "NOT_YET_EFFECTIVE" && reported === "REPEALED") ||
        (!temporal && dates.effectiveOn && reported === "NOT_YET_EFFECTIVE")) {
      conflicts.push({ field: "status", values: statuses });
    }
    if (dates.effectiveOn && dates.expiresOn && dates.expiresOn < dates.effectiveOn) {
      conflicts.push({ field: "chronology", values: latest.flatMap((row) =>
        [row.effectiveOn, row.expiresOn].flatMap((date) => date ? [{ value: date, url: row.sourceUrl }] : [])) });
    }
    const state: LegalStatus = temporal ?? reported;
    return [document.id, { document, latest, dates, effectiveDateEvidence, signedDateEvidence, conflicts, status: state, stale, lastVerifiedOn,
      inactive: statusValues.includes("INACTIVE_UNSPECIFIED"), warnings: [] as string[] }];
  }));

  for (const edge of links) {
    if (!edge.from || !edge.to) {
      const missing = resolved.get(edge.from ?? edge.to ?? "");
      if (missing) missing.warnings.push("unresolved_relationship");
      continue;
    }
    const source = resolved.get(edge.from)!;
    const target = resolved.get(edge.to)!;
    if (!["amends", "revokes", "replaces"].includes(edge.kind)) continue;
    const date = source.dates.effectiveOn;
    if (!date) target.warnings.push("relationship_effective_date_unknown");
    const conflict = source.conflicts.find((entry) => entry.field === "effectiveOn");
    // An explicit signed repeal can be established after every candidate date even
    // when official sources disagree on the precise day it took effect.
    const supportedDates = date ? [date] : !edge.observedAt && conflict ? conflict.values.map(({ value }) => value) : [];
    const latestStart = supportedDates.sort().at(-1);
    const clearForDate = latestStart && latestStart <= asOf && source.conflicts.every((entry) => entry.field === "effectiveOn");
    if (["revokes", "replaces"].includes(edge.kind) && edge.scope === "document" && clearForDate) {
      if (target.status === "ACTIVE" && target.latest.some((row) => row.verifiedOn && row.verifiedOn >= latestStart && normalizeLegalStatus(row.reportedStatus) === "ACTIVE")) {
        target.conflicts.push({ field: "repeal", values: [
          { value: "REPEALED", url: edge.evidenceUrl },
          ...target.latest.filter((row) => normalizeLegalStatus(row.reportedStatus) === "ACTIVE").map((row) => ({ value: "ACTIVE", url: row.sourceUrl })),
        ] });
      }
      target.status = "REPEALED";
    }
  }

  function applicability(documentId: string, location?: { article?: string | null; paragraph?: string | null; annex?: string | null }) {
    const item = resolved.get(documentId);
    if (!item) return null;
    const warnings = [...item.warnings];
    const related = links.filter((edge) => (edge.from === documentId || edge.to === documentId) &&
      (!historical || !edge.from || resolved.get(edge.from)?.status !== "NOT_YET_EFFECTIVE"));
    const guidance = item.document.category !== "legislation";
    if (item.stale && !guidance) warnings.push("status_needs_reverification");
    if (item.conflicts.length) warnings.push("conflicting_official_metadata");
    if (item.status === "UNKNOWN" && !guidance) warnings.push("status_unknown");
    if (item.inactive) warnings.push("source_reports_inapplicable");
    if (!item.dates.effectiveOn && !guidance) warnings.push("effective_date_unknown");
    if (guidance && related.some((edge) => edge.kind === "references" && edge.to && (
      negative(resolved.get(edge.to)!.status) || links.some((change) => change.to === edge.to && change.scope === "partial" &&
        change.provisions.some((provision) => ["replace", "remove"].includes(provision.operation)) &&
        change.from && (resolved.get(change.from)?.dates.effectiveOn ?? "9999-12-31") <= asOf)
    ))) warnings.push("guidance_cites_changed_law");

    const norm = (value?: string | null) => value?.toUpperCase().replace(/^LAMPIRAN\s+|^AYAT\s+|[()\s]/g, "");
    const matchesProvision = (change: ProvisionChange) => location &&
      ((change.article && norm(change.article) === norm(location.article)) ||
       (change.annex && norm(change.annex) === /^LAMPIRAN\s+([IVXLCDM]+)/i.exec(location.annex ?? "")?.[1]?.toUpperCase()) ||
       (change.annex && norm(change.annex) === norm(location.annex)));
    const changes = related.filter((edge) => edge.to === documentId && edge.from).flatMap((edge) => edge.provisions
      .filter(matchesProvision).map((change) => ({ edge, change, start: change.effectiveOn ?? resolved.get(edge.from!)?.dates.effectiveOn ?? null })));
    const blocked = changes.filter(({ edge, change, start }) => start && start <= asOf && !resolved.get(edge.from!)?.conflicts.length &&
      ["amend", "replace", "remove"].includes(change.operation) && !change.qualifier && !change.paragraph);
    if (changes.some(({ edge, change, start }) => !start ||
      (start <= asOf && (change.qualifier || change.paragraph || resolved.get(edge.from!)?.conflicts.length)))) {
      warnings.push("provision_scope_requires_review");
    }
    if (blocked.length) warnings.push("provision_superseded");
    const localProvisionEvidence = extracted.filter((entry) => entry.documentId === documentId)
      .flatMap(({ review, url }) => review.map((change) => ({ change, url })));
    if (localProvisionEvidence.some(({ change }) => change.operation === "transition")) warnings.push("transitional_rules_require_review");
    for (const { change } of localProvisionEvidence) {
      if (change.operation === "expire" && matchesProvision(change) && change.expiresOn && change.expiresOn < asOf) {
        warnings.push(change.paragraph ? "provision_scope_requires_review" : "provision_expired");
      }
    }
    const excluded = negative(item.status) || !!blocked.length || warnings.includes("provision_expired") || item.inactive;
    const usableForCurrentLaw = !historical && !guidance && !excluded && item.status === "ACTIVE" &&
      !item.stale && !item.conflicts.length && !!item.dates.effectiveOn &&
      !warnings.some((warning) => ["unresolved_relationship", "relationship_effective_date_unknown", "provision_scope_requires_review", "transitional_rules_require_review"].includes(warning));
    return { status: item.status, asOf, firstDiscoveredAt: item.document.firstDiscoveredAt, lastCheckedAt: item.document.lastCheckedAt,
      lastVerifiedOn: item.lastVerifiedOn, dates: item.dates, evidence: item.latest, effectiveDateEvidence: item.effectiveDateEvidence, signedDateEvidence: item.signedDateEvidence,
      excluded, usableForCurrentLaw, warnings: uniq(warnings), conflicts: item.conflicts, related, localProvisionEvidence };
  }

  function relatedIds(id: string) {
    const parents = new Set([id, ...links.filter((edge) => edge.from === id && edge.kind === "amends" && edge.to).map((edge) => edge.to!)]);
    return uniq(links.flatMap((edge) => {
      if (!edge.from || !edge.to || !records.has(edge.from) || !records.has(edge.to)) return [];
      if (edge.from === id) return [edge.to];
      if (edge.to === id || (edge.kind === "amends" && parents.has(edge.to))) return [edge.from];
      return [];
    })).filter((related) => related !== id);
  }

  function identifierFor(id: string | null) {
    const record = id ? records.get(id) : undefined;
    return record?.type && record.number && record.year ? `${record.type} ${record.number} Tahun ${record.year}` : record?.title;
  }

  return { applicability, relatedIds, identifierFor };
}
