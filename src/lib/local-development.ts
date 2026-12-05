export function localDevelopmentAccess(request: Request): 403 | 503 | null {
  const port = process.env.TRADE_LOCAL_DEV_PORT;
  if (process.env.NODE_ENV !== "development" || !port || process.env.CI ||
      process.env.VERCEL || process.env.VERCEL_ENV || process.env.CODESPACES) return 503;

  // The launcher establishes the loopback listener. Request headers can only restrict access further.
  const host = request.headers.get("host");
  const allowedHosts = ["localhost", "127.0.0.1", "[::1]"].map((name) => port === "80" ? name : `${name}:${port}`);
  if (!host || !allowedHosts.includes(host) || request.headers.get("sec-fetch-site") === "cross-site") return 403;
  const origin = request.headers.get("origin");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedFor = request.headers.get("x-forwarded-for");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if ((origin !== null && origin !== `http://${host}`) || request.headers.has("forwarded") ||
      (forwardedHost !== null && forwardedHost !== host) || (forwardedProto !== null && forwardedProto !== "http") ||
      (forwardedFor !== null && !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(forwardedFor))) return 403;
  return null;
}
