import type { hybridSearch } from "../../src/lib/regulations/hybrid/engine";

// Abridged passages reused from answer.test.ts. See answers.md and beginner-live-verification.md.
// Internal row keys and storage/status records are synthetic. No invented commencement dates.
const pmk = "https://peraturan.go.id/files/bn1115-2022.pdf";
const trade = "https://peraturan.bpk.go.id/Download/317197/no-23-tahun-2023.pdf";
const documents = [
  {
    id: "customs",
    regulation_type: "PMK",
    regulation_number: "155/PMK.04/2022",
    regulation_year: 2022,
    official_url: pmk,
    title: "Ketentuan Kepabeanan di Bidang Ekspor",
  },
  {
    id: "trade",
    regulation_type: "Permendag",
    regulation_number: "23",
    regulation_year: 2023,
    official_url: trade,
    title: "Kebijakan dan Pengaturan Ekspor",
  },
].map((doc) => ({ ...doc, category: "legislation", first_discovered_at: "2026-12-13", last_checked_at: "2026-12-13" }));
export const chunks = [
  {
    id: "declaration",
    document_id: "customs",
    article: "2",
    paragraph: null,
    page_start: 4,
    original_text:
      "Barang yang akan diekspor wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor.",
  },
  {
    id: "checklist",
    document_id: "customs",
    article: "12",
    paragraph: "(4)",
    page_start: 11,
    original_text:
      "kelengkapan pengisian data Pemberitahuan Pabean Ekspor dan dokumen pelengkap pabean. invoice; packing list; bill of lading/airway bill; dokumen pelengkap lainnya",
  },
  {
    id: "licence",
    document_id: "trade",
    article: "2",
    paragraph: null,
    page_start: 4,
    original_text:
      "Dalam hal Ekspor atas barang tertentu, Eksportir wajib memiliki Perizinan Berusaha di bidang Ekspor.",
  },
].map((c, i) => ({
  ...c,
  document_version_id: c.document_id,
  hs_codes: [],
  locator: {},
  page_end: c.page_start,
  extraction_id: c.document_id,
  sequence_no: i,
  content_sha256: c.id,
  source: documents.find((d) => d.id === c.document_id)!,
}));

// Deliberately noisy candidate list. It has no access to the question labels or generation mock.
export async function semantic(query: string) {
  return /export|ekspor|pmk|peb|dokumen|permit|pasal|customs/i.test(query)
    ? ["licence", "declaration", "checklist"].map((id) => ({ id }))
    : [];
}

type Row = Record<string, unknown>;
export function corpus(empty: boolean) {
  const rows = empty ? [] : chunks;
  const tables: Record<string, Row[]> = {
    regulation_documents: documents,
    regulation_chunks: rows,
    regulation_embedding_queue: rows,
    regulation_status_observations: [],
    regulation_document_versions: documents.map(({ id }) => ({
      id,
      document_id: id,
      source_reference_id: id,
      processing_status: "succeeded",
    })),
    regulation_source_references: documents.map(({ id, official_url }) => ({
      id,
      document_id: id,
      official_url,
      last_checked_at: "2026-12-13",
    })),
    regulation_download_receipts: documents.map(({ id }) => ({ version_id: id, state: "stored" })),
  };
  return {
    from(name: string) {
      let data = tables[name];
      if (!data) throw Error(name);
      return {
        select() {
          return this;
        },
        order() {
          return this;
        },
        not() {
          return this;
        },
        range() {
          return { data };
        },
        limit(n: number) {
          return { data: data.slice(0, n) };
        },
        contains() {
          data = [];
          return this;
        }, // no product annex rows in this corpus
        eq(k: string, v: unknown) {
          data = data.filter((r) => r[k] === v);
          return this;
        },
        in(k: string, vs: unknown[]) {
          data = data.filter((r) => vs.includes(r[k]));
          return this;
        },
        maybeSingle() {
          return { data: data[0] };
        },
        then(resolve: (r: { data: Row[] }) => unknown) {
          return resolve({ data });
        },
      };
    },
    rpc(
      name: string,
      a: {
        terms: string[];
        law_type: string;
        law_number: string;
        law_year: number;
        article_no: string;
        candidate_limit: number;
      },
    ) {
      if (name !== "search_regulation_chunks") throw Error(name);
      const data = rows
        .map((c) => {
          const d = c.source;
          const exact_law =
            d.regulation_type.toLowerCase() === a.law_type &&
            d.regulation_year === a.law_year &&
            d.regulation_number.toLowerCase().replace(/\/\d{4}$/, "") === a.law_number;
          const hits = a.terms.filter((term) => c.original_text.toLowerCase().includes(term)).length;
          return {
            chunk_id: c.id,
            exact_law,
            keyword_score: hits + 4 * Number(exact_law) + Number(c.article === a.article_no),
          };
        })
        .filter((r) => r.keyword_score)
        .sort((a, b) => b.keyword_score - a.keyword_score)
        .slice(0, a.candidate_limit);
      return { data };
    },
  } as unknown as Parameters<typeof hybridSearch>[1];
}
