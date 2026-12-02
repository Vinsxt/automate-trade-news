export type PdfLine = { text: string; columns: string[]; gapBefore: boolean };
export type PdfPage = { number: number; lines: PdfLine[]; original: string; needsOcr: boolean };

export function cleanText(text: string) {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufeff]/g, "")
    .replace(/\u00ad\r?\n/g, "").replace(/\u00ad/g, "").replace(/[\t\u00a0 ]+/g, " ").trim();
}

export async function extractPdf(bytes: Uint8Array): Promise<{ pages: PdfPage[]; parserVersion: string }> {
  const { getDocument, version, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: Uint8Array.from(bytes), stopAtErrors: true, disableFontFace: true, useSystemFonts: false, verbosity: 0,
  });
  try {
    const pdf = await task.promise;
    const pages: PdfPage[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      try {
        const { items } = await page.getTextContent({ disableNormalization: true });
        const viewport = page.getViewport({ scale: 1 });
        const glyphs = items.flatMap((item) => {
          if (!("str" in item) || !item.str.trim()) return [];
          const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
          return [{ text: item.str, x, y: -y, width: item.width, height: item.height }];
        });
        const rows: (typeof glyphs)[] = [];
        for (const glyph of glyphs.sort((a, b) => b.y - a.y || a.x - b.x)) {
          const row = rows.at(-1);
          if (row && row[0].y - glyph.y <= 2) {
            if (!row.some((item) => item.text === glyph.text && Math.abs(item.x - glyph.x) < 0.5 && Math.abs(item.y - glyph.y) < 0.5)) row.push(glyph);
          }
          else rows.push([glyph]);
        }
        const lines = rows.map((row, i): PdfLine => {
          const y = row[0].y;
          const height = Math.max(8, ...row.map((glyph) => glyph.height));
          const columns: string[] = [];
          let right = -Infinity;
          for (const glyph of row.sort((a, b) => a.x - b.x)) {
            const gap = glyph.x - right;
            if (gap > Math.max(19, height * 2.5)) columns.push(glyph.text);
            else columns[columns.length - 1] += (gap > height * 0.12 ? " " : "") + glyph.text;
            right = Math.max(right, glyph.x + glyph.width);
          }
          return { text: columns.join("\t"), columns, gapBefore: i > 0 &&
            Math.min(...rows[i - 1].map((glyph) => glyph.y)) - y > height * 1.65 };
        });
        const original = lines.map((line) => line.text).join("\n");
        const source = items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("");
        const readable = original.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
        const broken = original.match(/[\ufffd\p{Co}]/gu)?.length ?? 0;
        const image = readable >= 20 && readable < 100 && (await page.getOperatorList()).fnArray.some((op) =>
          op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject || op === OPS.paintImageMaskXObject);
        pages.push({ number, lines, original: source, needsOcr: readable < 20 || image || broken > readable * 0.05 });
      } finally {
        page.cleanup();
      }
    }
    return { pages, parserVersion: `pdfjs-${version}/layout-1` };
  } finally {
    await task.destroy();
  }
}
