import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Tokenizer } from "@huggingface/tokenizers";
import { cleanText } from "./extract-pdf";
import type { EvidencePart, EvidenceSection } from "./legal";

export const chunkerVersion = "id-legal-1/e5-6560622";
export const maxTokens = 507;
const target = 380;
const overlap = 40;
export const digest = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");
export type CountTokens = (text: string) => number;

export async function loadE5Counter(path: string): Promise<CountTokens> {
  const bytes = await readFile(path);
  if (digest(bytes) !== "62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626") {
    throw new Error("invalid_e5_tokenizer_checksum");
  }
  const tokenizer = new Tokenizer(JSON.parse(bytes.toString("utf8")), {});
  return (text) => tokenizer.encode(text, { add_special_tokens: true }).ids.length;
}

type Context = {
  documentId: string;
  versionId: string;
  title: string;
  identifier: string;
  guidance: boolean;
  parserVersion?: string;
};

type Chunk = {
  id: string; sequence_no: number; original_text: string; cleaned_text: string; embedding_text: string;
  normalized_sha256: string; token_count: number; chapter?: string; article?: string; annex?: string;
  section_heading?: string; paragraph?: string; page_start?: number; page_end?: number;
  locator: Pick<EvidenceSection, "anchor" | "links" | "question" | "productEvidence">;
};

export function chunkEvidence(sections: EvidenceSection[], context: Context, count: CountTokens) {
  const chunks: Chunk[] = [];
  for (const [sectionIndex, section] of sections.entries()) {
    const prefix = [
      `passage: ${context.guidance ? "Panduan resmi" : "Dokumen regulasi"}: ${context.identifier}`,
      `Judul: ${context.title}`,
      section.explanation !== section.heading && section.explanation,
      section.chapter,
      section.annex,
      section.article && `Pasal ${section.article}`,
      section.heading && section.heading !== section.question && section.heading,
      section.question && `Pertanyaan: ${section.question}\nJawaban:`,
    ].filter(Boolean).join("\n") + "\n";
    if (count(prefix) >= maxTokens - 8) throw new Error("chunk_context_too_long");

    const prefixTokens = count(prefix);
    const fits = (text: string, limit: number) => count(prefix + text) <= limit;
    let previous: EvidencePart[] = [];
    function emit(parts: EvidencePart[]) {
      const cleaned = parts.map((part) => part.text).join("\n");
      const embedding = prefix + cleaned;
      const tokenCount = count(embedding);
      if (tokenCount > maxTokens) throw new Error("chunk_token_limit");
      const pages = parts.flatMap((part) => part.page === undefined ? [] : [part.page]);
      const pageStart = pages[0];
      const pageEnd = pages.at(-1);
      const sequence = chunks.length;
      const contentHash = digest(cleaned.normalize("NFC"));
      const idHash = digest(JSON.stringify([
        context.documentId, context.versionId, chunkerVersion, context.parserVersion, sectionIndex, sequence, pageStart, pageEnd, contentHash,
      ]));
      const id = `${idHash.slice(0, 8)}-${idHash.slice(8, 12)}-8${idHash.slice(13, 16)}-a${idHash.slice(17, 20)}-${idHash.slice(20, 32)}`;
      chunks.push({
        id, sequence_no: sequence, original_text: parts.map((part) => part.original).join("\n"),
        cleaned_text: cleaned, embedding_text: embedding, normalized_sha256: contentHash, token_count: tokenCount,
        chapter: section.chapter, article: section.article, annex: section.annex, section_heading: section.heading,
        paragraph: parts.find((part) => part.marker)?.marker, page_start: pageStart, page_end: pageEnd,
        locator: { anchor: section.anchor, links: section.links, question: section.question, productEvidence: section.productEvidence },
      });
    }

    if (fits(section.parts.map((part) => part.text).join("\n"), maxTokens)) {
      emit(section.parts);
      continue;
    }

    for (const part of section.parts) {
      if (!fits(part.text, maxTokens)) {
        if (previous.length) emit(previous);
        previous = [];
        // Split on original string offsets so tokenizer normalization never rewrites legal wording.
        if (part.atomic) throw new Error("oversized_table_row");
        const words = part.original.match(/\S+\s*/gu) ?? [];
        let start = 0;
        while (start < words.length) {
          let end = start;
          let text = "";
          while (end < words.length && fits(cleanText(text + words[end]).replace(/\s+/g, " "), Math.min(maxTokens, Math.max(target, prefixTokens + 80)))) {
            text += words[end++];
          }
          if (end === start) {
            if (!fits(words[start], maxTokens)) throw new Error("unsplittable_provision_token");
            text = words[end++];
          }
          emit([{ ...part, original: text.trim(), text: cleanText(text).replace(/\s+/g, " ") }]);
          if (end === words.length) break;
          let back = end;
          let tail = "";
          while (back > start + 1 && count(words[back - 1] + tail) <= overlap) tail = words[--back] + tail;
          start = back;
        }
      } else {
        const candidate = [...previous, part].map((item) => item.text).join("\n");
        if (previous.length && !fits(candidate, target)) {
          emit(previous);
          previous = [];
        }
        previous.push(part);
      }
    }
    if (previous.length) emit(previous);
  }
  return chunks;
}
