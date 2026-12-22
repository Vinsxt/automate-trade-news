import { digest } from "../expanded/inventory";
import { reviewDate } from "../validation/review";

// Batch C source review. Ellipses mark omissions. No commencement or current-law
// assertion for PER-9, whose partial repeals still require provision review.
const passages = [
  {
    title: "Tata Laksana Kepabeanan di Bidang Ekspor",
    regulation_type: "PER",
    regulation_number: "9/BC/2023",
    regulation_year: 2023,
    category: "legislation",
    article: "1",
    section_heading: "Angka 24",
    page_start: 4,
    official_url: "https://jdih.kemenkeu.go.id/api/download/190002a9-b48e-4666-8190-8731bbef4b29/PER_9_BC_2023.pdf",
    original_text:
      "24. Nota Pelayanan Ekspor […] NPE adalah nota […] untuk melindungi pemasukan barang yang akan diekspor ke Kawasan Pabean dan/atau pemuatannya ke sarana pengangkut.",
  },
  {
    title: "Invoice dan Packing List",
    category: "guidance",
    article: null,
    page_start: null,
    section_heading: "Invoice dan Packing List",
    official_url: "https://kanwilaceh.beacukai.go.id/mandatory/invoice-packing-list.html",
    original_text:
      "Invoice adalah dokumen komersial […] rincian transaksi, seperti harga barang […] syarat pembayaran. […] Packing List adalah dokumen […] barang yang dikemas […] jumlah, berat, dan volume.",
  },
];

export function addSupplement(source: Record<string, Record<string, unknown>[]>) {
  for (const { original_text, article, page_start, section_heading, ...doc } of passages) {
    const id = digest(doc.official_url)
      .slice(0, 32)
      .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
    source.regulation_documents.push({ ...doc, id, first_discovered_at: reviewDate, last_checked_at: reviewDate });
    const chunk = {
      id,
      document_id: id,
      document_version_id: id,
      extraction_id: id,
      sequence_no: 0,
      chunker_version: "fixture",
      original_text,
      page_start,
      page_end: page_start,
      article,
      section_heading,
      hs_codes: [],
      locator: {},
      content_sha256: digest(original_text),
    };
    source.regulation_chunks.push(chunk);
    source.regulation_embedding_queue.push(chunk);
    source.regulation_document_versions.push({
      id,
      document_id: id,
      source_reference_id: id,
      processing_status: "succeeded",
    });
    source.regulation_source_references.push({
      id,
      document_id: id,
      official_url: doc.official_url,
      last_checked_at: reviewDate,
    });
    source.regulation_download_receipts.push({ version_id: id, state: "stored" });
    source.regulation_status_observations.push({
      document_id: id,
      source_reference_id: id,
      reported_status: null,
      verified_on: reviewDate,
      observed_at: reviewDate + "T00:00:00Z",
      relationships: [],
    });
  }
}
