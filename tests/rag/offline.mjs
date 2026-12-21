// Preload before the SDK or any network client. Allow local runner IPC only.
import net from "node:net";
function deny() {
  process.exitCode = 1;
  throw new Error("Offline evaluation blocked an unexpected connection");
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (options?.path || (typeof options === "string" && options.startsWith("/"))) {
    return connect.apply(this, args);
  }
  return deny();
};
globalThis.fetch = deny;
