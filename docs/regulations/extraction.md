# Regulatory text extraction

After ingestion confirms originals in Storage, the operator can run the Node
extraction worker. It takes the oldest confirmed pending versions first,
verifies their stored bytes against SHA-256, and processes up to 20 per
invocation by default. It uses the same server-only Supabase credentials as
download ingestion.

## Setup

Download the pinned multilingual E5 tokenizer asset into an operator-managed
location. The worker checks its SHA-256 before reading the queue. This is a
one-time setup step and requires no model weights or inference API.

```sh
curl --fail --location --output /path/to/e5-tokenizer.json \
  https://huggingface.co/intfloat/multilingual-e5-large/resolve/65606222138ddc487ab5c3bb2e772d8ce06b3ff5/tokenizer.json
npm run extract:regulations -- --tokenizer /path/to/e5-tokenizer.json --limit 20
```

`REGULATION_E5_TOKENIZER` can supply the path. The pinned asset is from the
[model publisher](https://huggingface.co/intfloat/multilingual-e5-large/tree/65606222138ddc487ab5c3bb2e772d8ce06b3ff5).
Pinecone documents a [507-token input limit](https://docs.pinecone.io/models/multilingual-e5-large).
The worker counts the prefix, body, and tokenizer special tokens locally.
It aims for roughly 380 tokens when splitting larger sections, keeps a
complete article when it fits, and overlaps fallback windows by up to about
40 tokens. Short articles and individual table rows can be smaller.

## Parser and evidence

The existing PDF.js dependency exposes each page's glyph content and coordinates.
It handled the three previously captured government originals, including a
rotated PMK, a 500-page Permendag amendment with multi-page tariff tables, and
the DJBC Customs Law PDF. PDF.js can account for viewport rotation and retain
coordinates for table detection. The [pdf-parse wrapper](https://github.com/mehmet-kozan/pdf-parse)
offers page-level text and table helpers. Direct PDF.js avoids a second PDF
dependency and keeps layout and page-order decisions visible in the worker.

The extraction stores parser output before cleaning plus searchable text. The
PDF reader keeps page references and uses chapter, article, ayat, list, and
annex markers. It removes clear margin numbers and recurring URL-only margin
text. It rejoins layout wraps and discretionary soft hyphens while retaining
printed hyphens, footnotes, punctuation, negation, thresholds, and dates.
Document titles and identifiers in embedding context come from source metadata
already captured at discovery.

HTML guidance keeps heading, FAQ question, answer, source URL through its
document reference, section anchors where available, and links. Simple HTML
table rows keep their column labels. Ambiguous PDF table pages keep their raw
page text and page references in the extraction report. Their rows stay out of
the embedding queue. For example, annexes in the amendment repeat headings
across pages while continuing merged requirements cells. Assigning those
requirements to individual commodity rows requires review.

Empty, sparse image, and visibly corrupt PDF pages are flagged for OCR or
review. The original stays in private Storage. A future local OCR stage can
render flagged pages and use [Tesseract Indonesian language data](https://github.com/tesseract-ocr/tessdata/blob/main/ind.traineddata).
It should validate legal numbers, identifiers, and table layout before publishing
OCR-derived chunks.

## Persistence and review

The operator-only extraction transaction saves the original parser text,
cleaned text, versioned chunks, and quality report together. The report
includes page counts, character and token counts, empty and OCR page numbers,
table page numbers, usable pages, chunk count, and warnings. A partially usable
document can contribute reliable prose while its flagged pages need review.
An empty or fully withheld document produces zero embedding candidates.
Unexpected failures leave the queue entry retryable.

The `regulation_embedding_queue` exposes the active chunks that passed the extraction checks
for each confirmed version. A reprocess preserves prior revisions and activates
the successful result in one transaction. Unchanged text and configuration
produce the same chunk IDs. After changing parser or chunking behavior, bump the
corresponding version and select originals explicitly with `--version <uuid>`.
The normalized content hash is available for deduplication. Identify reusable
embeddings with the full input text and model as well, since different verified
context can change the vector for the same wording.

Two corpus regression tests are optional because their official source files
are kept outside the repository. Set `REGULATION_TEST_SAMPLES` to the
directory containing the original captures. The extraction test also needs the
pinned tokenizer at `REGULATION_E5_TOKENIZER`. It uses `bpk-pdf.body`,
`amendment-pdf.body`, `djbc-pdf.body`, and `djbc-faq.body` to check real PDF
pagination, table handling, FAQ segmentation and E5 token budgets. The legal
evidence test uses `amendment-pdf.body` to check the exact inserted articles
and replaced annexes in the signed fifth amendment. The PP 2/2026 smoke test
covers a different original. Use previously authorized captures and follow
the [source access rules](source-research.md).

See [regulatory validity](validity.md) for amendment evidence recorded during
extraction and the status checks applied when retrieving chunks.

The [Pinecone operator](vectors.md) validates and publishes the eligible chunk revisions.
