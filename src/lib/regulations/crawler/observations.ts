import { z } from "zod";
import { legislation } from "./adapters/common";

const observationSchema = z.object({
  identityKey: z.string().nullable(),
  legalStatus: z.string().nullable(),
  effectiveOn: z.iso.date().nullable(),
});

export type LegalObservation = z.infer<typeof observationSchema>;

export function observationFields(raw: unknown, identityKey: string): LegalObservation {
  const payload = z.record(z.string(), z.unknown()).safeParse(raw);
  const normalized = observationSchema.safeParse(payload.data?.observation);
  if (normalized.success) return normalized.data;
  const labels = Object.fromEntries(Object.entries(payload.data ?? {})
    .filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const previous = legislation(labels, [], []);
  return { identityKey, legalStatus: previous?.legalStatus ?? null, effectiveOn: previous?.effectiveOn ?? null };
}

export function compareObservations(current: LegalObservation, peer: LegalObservation) {
  const normalize = (value: string) => value.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  return (["identityKey", "legalStatus", "effectiveOn"] as const).flatMap((field) => {
    const observed = current[field];
    const previous = peer[field];
    return observed && previous && normalize(observed) !== normalize(previous) ? [{ field, observed, previous }] : [];
  });
}
