import { NextResponse, type NextRequest } from "next/server";
import { accountOrigin, verifiedAccount } from "@/lib/auth/account";
import { isMerchantPublicPath, merchantPrototype } from "@/lib/merchant-prototype";

export async function proxy(request: NextRequest) {
  if (merchantPrototype) {
    return isMerchantPublicPath(request.nextUrl.pathname)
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
