import { CrawlFailure } from "../crawler/transport";

export async function validatePdf(bytes: Uint8Array, timeoutMs: number, inspectFirstPage?: (text: string) => void) {
  if (Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-" ||
      !/%%EOF\s*$/.test(Buffer.from(bytes.subarray(-2048)).toString("latin1"))) {
    throw new CrawlFailure("invalid_pdf_structure");
  }

  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: Uint8Array.from(bytes), stopAtErrors: true, disableFontFace: true, useSystemFonts: false, verbosity: 0,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        const pdf = await task.promise;
        if (pdf.numPages < 1) throw new Error("Empty document");
        const first = await pdf.getPage(1);
        if (inspectFirstPage) {
          const { items } = await first.getTextContent();
          inspectFirstPage(items.flatMap((item) => "str" in item ? [item.str] : []).join(" "));
        }
        if (pdf.numPages > 1) await pdf.getPage(pdf.numPages);
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CrawlFailure("pdf_validation_timeout", true)), timeoutMs);
      }),
    ]);
  } catch (error) {
    if (error instanceof CrawlFailure) throw error;
    throw new CrawlFailure("pdf_parser_rejected");
  } finally {
    clearTimeout(timer);
    await task.destroy().catch(() => {});
  }
}
