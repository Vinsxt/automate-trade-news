import { fork } from "node:child_process";
import { createServer } from "node:http";
import next from "next";

if (
  !process.connected ||
  process.env.NODE_ENV !== "development" ||
  process.env.TRADE_OWNER_OFFLINE !== "1" ||
  process.env.VERCEL ||
  process.env.VERCEL_ENV ||
  process.env.CI
)
  throw Error("Use dev:rag-offline.");
const hostname = "127.0.0.1",
  port = 3142,
  host = hostname + ":" + port;
const app = next({ dev: true, hostname, port });
const handle = app.getRequestHandler();
const pending = new Map();
let sequence = 0;
const server = createServer(async (req, res) => {
  const h = req.headers;
  if (
    req.socket.remoteAddress !== hostname ||
    h.host !== host ||
    h["sec-fetch-site"] === "cross-site" ||
    Object.keys(h).some((k) => k === "forwarded" || k.startsWith("x-forwarded-")) ||
    (h.origin && h.origin !== "http://" + host)
  )
    return res.writeHead(403).end();
  if (req.url !== "/__owner/ask") {
    if (req.url.startsWith("/api/") || !["GET", "HEAD"].includes(req.method)) return res.writeHead(404).end();
    return handle(req, res);
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" || h.origin !== "http://" + host || h["content-type"] !== "application/json")
    return res.writeHead(403).end();
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      if (body.length > 8192) return res.writeHead(413).end();
    }
    const input = JSON.parse(body);
    const id = ++sequence;
    pending.set(id, res);
    res.on("close", () => pending.delete(id));
    worker.send({ id, input });
  } catch {
    res.writeHead(400).end();
  }
});
const worker = fork(new URL("./worker.ts", import.meta.url), [], {
  execArgv: ["--conditions=react-server", "--import", "./tests/rag/offline.mjs", "--import", "tsx"],
});
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  server.closeAllConnections();
  if (worker.connected) worker.disconnect();
}
for (const signal of ["SIGINT", "SIGTERM", "disconnect"]) process.on(signal, stop);
worker.on("exit", (code) => {
  stop();
  process.exit(code ?? 1);
});
server.on("error", () => {
  console.error("Cannot open the offline research port.");
  stop();
});
worker.on("message", async ({ ready, id, status, answer }) => {
  if (ready) {
    try {
      await app.prepare();
      if (!stopping)
        server.listen(port, hostname, () => console.log("Offline research at http://" + host + "/regulations"));
    } catch {
      console.error("Could not start Next development.");
      stop();
    }
    return;
  }
  pending
    .get(id)
    ?.writeHead(status, { "Content-Type": "application/json" })
    .end(JSON.stringify(answer ?? {}));
});
