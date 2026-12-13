import type { researchRegulation } from "./research";
import { questionRequirements } from "../hybrid/question";
import { hasConcreteTakeaway } from "./answer";

export type TrialOutcome = "supported" | "missing_evidence" | "incomplete" | "conflicting" | "clarification"
  | "invalid_grounding" | "provider_failure" | "invalid_request" | "internal_failure";

export function researchTrialOutcome(result: Awaited<ReturnType<typeof researchRegulation>>): TrialOutcome {
  const { answer } = result;
  if (result.clarification) return "clarification";
  if (result.generationFailure === "invalid_grounding" || result.generationFailure === "invalid_model_output") return "invalid_grounding";
  if (result.generationFailure || answer.interpretation === "fallback" ||
      answer.warnings.includes("semantic_search_unavailable")) return "provider_failure";
  if (answer.evidenceStatus === "conflicting") return "conflicting";
  if (answer.evidenceStatus === "insufficient") return "missing_evidence";
  const selected = new Set(answer.sections.flatMap((section) => section.content?.trim() ? section.evidenceIds : []));
  const evidence = answer.citations.filter((item) => selected.has(item.id) && item.binding &&
    (answer.mode === "historical" || item.current) && hasConcreteTakeaway(item.takeaway));
  const requirements = questionRequirements(answer.researchContext?.query ?? answer.query);
  const covers = (kind: string) => evidence.some((item) => item.productEvidence?.requirement === kind ||
    (item.applicability === "general_export" && (
      (kind === "documents" && item.identifier?.startsWith("PMK 155/PMK.04/2022") && item.article === "12") ||
      (kind === "licensing" && item.identifier?.startsWith("Permendag 23 Tahun 2023") && item.article === "2")
    )));
  if (answer.evidenceStatus !== "supported" || answer.missingInformation.length ||
      answer.warnings.includes("destination_country_rules_outside_scope") ||
      !evidence.length || !requirements.every(covers)) return "incomplete";
  return "supported";
}
