import { NextResponse, type NextRequest } from "next/server";
import { accountOrigin, verifiedAccount } from "@/lib/auth/account";
import { isMerchantPublicPath, merchantPrototype, merchantTrialEnabled } from "@/lib/merchant-prototype";

export async function proxy(request: NextRequest) {
  if (merchantPrototype) {
    const path = request.nextUrl.pathname;
    const method = request.method;
    const trial = merchantTrialEnabled() && (
      (path === "/regulations" && (method === "GET" || method === "HEAD")) ||
      (path === "/api/guest/session" && (method === "GET" || method === "POST")) ||
      (path === "/api/regulations/ask" && method === "POST")
    );
    return isMerchantPublicPath(path) || trial
      ? NextResponse.next()
      : new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.pathname !== "/account") return NextResponse.next();
  if (!accountOrigin(request) || request.headers.has("next-router-prefetch")) return NextResponse.next();
  let response = NextResponse.next();
  await verifiedAccount(request.cookies.getAll(), (writes) => {
    for (const { name, value } of writes) request.cookies.set(name, value);
    response = NextResponse.next({ request });
    for (const { name, value, options } of writes) response.cookies.set(name, value, options);
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static/|_next/image$).*)"] };
