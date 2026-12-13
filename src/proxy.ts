import { NextResponse, type NextRequest } from "next/server";
import { accountOrigin, verifiedAccount } from "@/lib/auth/account";

export async function proxy(request: NextRequest) {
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

export const config = { matcher: ["/account"] };
