import { matchesParagraph } from "../hybrid/reference";
import { questionRequirements } from "../hybrid/question";
import { understandQuery } from "../hybrid/query";
import { instrumentKey } from "../validity/relationships";
import { applicableAt, completeList, hasConcreteTakeaway, isCustomsChecklist, type answerFromEvidence } from "./answer";

export type ResearchOutcome = "supported" | "missing_evidence" | "incomplete" | "conflicting" | "clarification"
  | "invalid_grounding" | "provider_failure" | "invalid_request" | "internal_failure";

export function researchOutcome(result: {
  answer: ReturnType<typeof answerFromEvidence> & { interpretation: string; researchContext?: { query: string } };
  clarification?: boolean;
  generationFailure?: string;
}): ResearchOutcome {
  const { answer } = result;
  if (result.clarification) return "clarification";
  if (result.generationFailure === "invalid_grounding" || result.generationFailure === "invalid_model_output") return "invalid_grounding";
  if (result.generationFailure || answer.interpretation === "fallback" ||
      answer.generation !== "direct" && answer.warnings.includes("semantic_search_unavailable")) return "provider_failure";
  if (answer.evidenceStatus === "conflicting") return "conflicting";
  if (answer.evidenceStatus === "insufficient") return "missing_evidence";
  const selected = new Set(answer.sections.flatMap((section) => section.content?.trim() ? section.evidenceIds : []));
  const evidence = answer.citations.filter((item) => selected.has(item.id) && item.binding &&
    applicableAt(item, answer) && hasConcreteTakeaway(item.takeaway));
  const question = answer.researchContext?.query ?? answer.query;
  const query = understandQuery(question);
  if (query.law && query.article && evidence.some(item =>
    instrumentKey(item.identifier ?? "") !== query.law || item.article?.toUpperCase() !== query.article ||
    (query.paragraph && !matchesParagraph(item.paragraph, query.paragraph)) ||
    item.warnings.some(w => ["provision_superseded", "provision_scope_requires_review",
      "unresolved_relationship", "transitional_rules_require_review"].includes(w)))) return "incomplete";
  const requirements = questionRequirements(question);
  const covers = (kind: string) => evidence.some((item) => item.productEvidence?.requirement === kind ||
    (answer.generation === "direct" && kind === "documents" && item.productEvidence?.requirement === "certification") ||
    (kind === "documents" && isCustomsChecklist(item) && (query.generalExport === "documents" ||
      (query.supportingDocuments && completeList(item)) ||
      query.article === "12" && query.law === instrumentKey(item.identifier ?? ""))) ||
    (kind === "licensing" && item.applicability === "general_export" && item.identifier?.startsWith("Permendag 23 Tahun 2023") && item.article === "2"));
  const exportDeclaration = evidence.some((item) => item.applicability === "general_export" && item.identifier?.startsWith("PMK 155/PMK.04/2022") && item.article === "2");
  const hs = query.hsCode;
  if ((query.generalExport === "documents" && (!exportDeclaration || !covers("documents"))) ||
      (hs && !evidence.some((item) => item.hsCodes.includes(hs))) ||
      (answer.generation !== "direct" && (!requirements.length || query.generalExport === "licensing"))) return "incomplete";
  if (answer.evidenceStatus !== "supported" || answer.missingInformation.length ||
      answer.warnings.some((warning) => ["destination_country_rules_outside_scope", "historical_date_unspecified",
        "incomplete_hs_code", "product_context_unresolved"].includes(warning)) ||
      !evidence.length || !requirements.every(covers)) return "incomplete";
  return "supported";
}
