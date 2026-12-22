import type { hybridSearch } from "../../../src/lib/regulations/hybrid/engine";
import { asOf, documents, rows } from "./inventory";

type Row = Record<string, unknown>;
type Client = { query: (sql: string, values?: unknown[]) => Promise<{ rows: Row[] }> };
export async function seed(pg: Client, source: Record<string, Row[]> = tables) {
  for (const [table, records] of Object.entries({
    regulation_documents: source.regulation_documents,
    regulation_chunks: source.regulation_chunks,
  })) {
    const fields =
      table === "regulation_chunks"
        ? "id,document_id,document_version_id,extraction_id,chunker_version,article,hs_codes,original_text,cleaned_text,section_heading"
        : "id,regulation_type,regulation_number,regulation_year,title,subject,category";
    await pg.query(
      "insert into " +
        table +
        " (" +
        fields +
        ") select " +
        fields +
        " from jsonb_populate_recordset(null::" +
        table +
        ",$1)",
      [JSON.stringify(records)],
    );
  }
  await pg.query("insert into regulation_document_versions select id,id,'fixture' from regulation_documents");
}

// Status snapshot is reduced from the review ledger. Keep missing dates null.
// The unresolved quarantine link withholds a current status assertion.
export const tables: Record<string, Row[]> = {
  regulation_documents: documents,
  regulation_chunks: rows,
  regulation_embedding_queue: rows,
  regulation_document_versions: documents.map(({ id }) => ({
    id,
    document_id: id,
    source_reference_id: id,
    processing_status: "succeeded",
  })),
  regulation_download_receipts: documents.map(({ id }) => ({ version_id: id, state: "stored" })),
  regulation_source_references: documents.map(({ id, official_url }) => ({
    id,
    document_id: id,
    official_url,
    last_checked_at: asOf,
  })),
  regulation_status_observations: documents.map((d) => ({
    document_id: d.id,
    source_reference_id: d.id,
    observed_at: asOf + "T00:00:00Z",
    verified_on: asOf,
    reported_status: d.review.startsWith("Historical") ? "Dicabut" : d.review.includes("unresolved") ? null : "Berlaku",
    effective_on: d.effective_on,
    relationships:
      d.name === "PMK 68/2025"
        ? [
            {
              type: "amends",
              identifier: "PMK 38/2024",
              scope: "partial",
              locator: "Pasal I",
              provisions: [{ operation: "replace", annex: "C" }],
            },
          ]
        : [],
  })),
};

export function adapter(
  pg: Client,
  semanticOnly: boolean,
  candidates: Set<string>,
  noStatus: boolean,
  source = tables,
) {
  return {
    from(table: string) {
      let data = noStatus && table === "regulation_status_observations" ? [] : source[table];
      if (!data) throw Error(table);
      return {
        select() {
          return this;
        },
        order() {
          return this;
        },
        not(k: string) {
          data = data.filter((r) => r[k] != null);
          return this;
        },
        range(a: number, b: number) {
          return { data: data.slice(a, b + 1) };
        },
        eq(k: string, v: unknown) {
          data = data.filter((r) => r[k] === v);
          return this;
        },
        in(k: string, v: unknown[]) {
          data = data.filter((r) => v.includes(r[k]));
          return this;
        },
        contains(_k: string, v: { productEvidence: { productCodes: string[] } }) {
          data = semanticOnly
            ? []
            : data.filter((r) =>
                (r.product as { productCodes: string[] } | undefined)?.productCodes.includes(
                  v.productEvidence.productCodes[0],
                ),
              );
          return this;
        },
        limit(n: number) {
          return { data: data.slice(0, n) };
        },
        maybeSingle() {
          return { data: semanticOnly ? null : data[0] };
        },
        then(resolve: (value: { data: Row[] }) => unknown) {
          return resolve({ data });
        },
      };
    },
    async rpc(name: string, args: Row) {
      if (name !== "search_regulation_chunks") throw Error(name);
      if (semanticOnly) return { data: [] };
      const fields =
        "terms law_type law_number law_year article_no hs_code category_filter year_filter historical candidate_limit index_name namespace_name related_docs linked_articles".split(
          " ",
        );
      const res = await pg.query(
        "select * from search_regulation_chunks(" + fields.map((_, i) => "$" + (i + 1)).join(",") + ")",
        fields.map((k) => args[k] ?? null),
      );
      for (const r of res.rows) candidates.add(String(r.chunk_id));
      return { data: res.rows };
    },
  } as unknown as Parameters<typeof hybridSearch>[1];
}
