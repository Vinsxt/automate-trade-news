import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  hostname: { type: "string", short: "H", default: "127.0.0.1" },
  port: { type: "string", short: "p", default: process.env.PORT ?? "3000" },
  webpack: { type: "boolean" },
} });
const { hostname, port } = values;
if (!["127.0.0.1", "::1"].includes(hostname) || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
  throw new Error("Development requires a loopback hostname (127.0.0.1 or ::1) and a valid port.");
}

const args = ["dev", "--hostname", hostname, "--port", port];
if (values.webpack) args.push("--webpack");
const child = spawn(process.execPath, [fileURLToPath(import.meta.resolve("next/dist/bin/next")), ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    TRADE_LOCAL_DEV_PORT: port,
    TRADE_LOCAL_GUEST_SECRET: randomBytes(32).toString("hex"),
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code, signal) => { process.exitCode = code ?? (signal === "SIGINT" ? 130 : 143); });
