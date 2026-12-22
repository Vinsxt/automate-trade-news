import { fork } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

if (
  (process.env.NODE_ENV && process.env.NODE_ENV !== "development") ||
  ["CI", "VERCEL", "VERCEL_ENV", "VERCEL_URL", "CODESPACES", "NETLIFY", "RENDER", "RAILWAY_ENVIRONMENT"].some(
    (key) => key in process.env,
  )
) {
  throw Error("Offline research requires local development.");
}
if ([".env", ".env.local", ".env.development", ".env.development.local"].some(existsSync)) {
  throw Error("Use a separate worktree without environment files for offline research.");
}
const modules = resolve(".deploy/rag/node_modules");
const bin =
  process.env.PGBIN || resolve(modules, "@embedded-postgres", process.platform + "-" + process.arch, "native/bin");
if (!existsSync(resolve(bin, "initdb")) || !existsSync(resolve(modules, "pg"))) {
  throw Error("Prepare local PostgreSQL and pg as described in docs/regulations/owner-manual-testing.md.");
}
// Start Next with an allowlist. Never pass account credentials or provider configuration.
const server = fork(new URL("./server.mjs", import.meta.url), [], {
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    PGBIN: bin,
    NODE_PATH: modules,
    TRADE_OWNER_OFFLINE: "1",
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
