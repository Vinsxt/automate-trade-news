import { localDevelopmentAccess } from "../local-development";

export function publicAiOrigin() {
  const configured = process.env.PUBLIC_AI_ORIGIN;
  if (!configured) return null;
  try {
    const url = new URL(configured);
    return url.protocol === "https:" && url.origin === configured ? url : null;
  } catch { return null; }
}

export function allowsAiOrigin(request: Request, allowMissingOrigin = false) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  if (localDevelopmentAccess(request) === null) return true;
  // Local browser and CLI traffic is handled by the loopback gate above.
  if (process.env.NODE_ENV === "production") {
    const configured = publicAiOrigin();
    return Boolean(configured && request.headers.get("host") === configured.host &&
      (origin === configured.origin || (origin === null && allowMissingOrigin)));
  }
  return !origin || origin === new URL(request.url).origin;
}

async function readApiBody(request: Request, limit: number, parent: AbortSignal) {
  const failed = (status: 400 | 408 | 413) => ({ status } as const);
  if (!request.body) return { status: null, bytes: Buffer.alloc(0) };
  if (Number(request.headers.get("content-length")) > limit) {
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
      if (size > limit) { cancel(); return failed(413); }
      pieces.push(value);
    }
    signal.throwIfAborted();
    return { status: null, bytes: Buffer.concat(pieces) };
  } catch {
    return failed(signal.aborted ? 408 : 400);
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function readApiJson(request: Request, parent = request.signal) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return { status: 415 as const };
  const input = await readApiBody(request, 8192, parent);
  if (input.status) return input;
  try {
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(input.bytes));
    return { status: null, body };
  } catch { return { status: 400 as const }; }
}

export async function hasEmptyApiBody(request: Request) {
  return (await readApiBody(request, 0, request.signal)).status === null;
}
