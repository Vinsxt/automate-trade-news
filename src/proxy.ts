import { NextResponse, type NextRequest } from "next/server";
import { localGuestSession } from "@/lib/auth/guest-session";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (request.method !== "GET" || request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch") {
    return response;
  }
  const session = localGuestSession(request, true);
  if (session.cookie) {
    response.cookies.set(session.cookie);
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = { matcher: ["/", "/regulations", "/mulai/:path*"] };
