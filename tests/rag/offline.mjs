// Preload before the SDK or any network client. Only per-test fetch doubles may respond.
import net from "node:net";
function deny() {
  process.exitCode = 1;
  throw new Error("Offline evaluation blocked an unexpected connection");
}
net.Socket.prototype.connect = deny;
globalThis.fetch = deny;
