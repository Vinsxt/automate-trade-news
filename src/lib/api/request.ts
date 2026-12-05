import { localDevelopmentAccess } from "../local-development";

export function allowsAiOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  if (localDevelopmentAccess(request) === null) return true;
  // Local browser and CLI traffic is handled by the loopback gate above.
  if (process.env.NODE_ENV === "production") {
    const configured = process.env.PUBLIC_AI_ORIGIN;
    if (!configured || !origin || origin !== configured) return false;
    try {
      const url = new URL(configured);
      return url.protocol === "https:" && url.origin === configured && request.headers.get("host") === url.host;
    } catch { return false; }
  }
  return !origin || origin === new URL(request.url).origin;
}

export async function readApiJson(request: Request, parent = request.signal) {
  const failed = (status: 400 | 408 | 413 | 415) => ({ status } as const);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return failed(415);
  if (!request.body) return failed(400);
  if (Number(request.headers.get("content-length")) > 8192) {
    void request.body.cancel().catch(() => {});
    return failed(413);
  }

  const signal = AbortSignal.any([parent, AbortSignal.timeout(5_000)]);
  const reader = request.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel, { once: true });
  const pieces: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) { cancel(); return failed(413); }
      pieces.push(value);
    }
    signal.throwIfAborted();
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(pieces)));
    return { status: null, body };
  } catch {
    return failed(signal.aborted ? 408 : 400);
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
