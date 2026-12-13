import { NextResponse } from "next/server";
import { accountOrigin, accountRequest } from "@/lib/auth/account";

export async function GET(request: Request) {
  const origin = accountOrigin(request);
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("purpose") === "prefetch" || request.headers.has("next-router-prefetch")) {
    return new Response(null, { status: 403 });
  }
  const session = accountRequest(request);
  const client = session.client();
  try {
    const login = client && await client.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: new URL("/auth/callback", origin).href },
    });
    if (login && !login.error && login.data.url) return session.respond(NextResponse.redirect(login.data.url, 303));
  } catch { /* Keep provider error details off redirects. */ }
  return session.respond(NextResponse.redirect(new URL("/account?error=unavailable", origin), 303));
}

export async function POST(request: Request) {
  const origin = accountOrigin(request);
  if (!origin || request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  if (form?.get("action") !== "logout") return new Response(null, { status: 400 });

  const session = accountRequest(request);
  const client = session.client();
  const result = client && await client.auth.signOut({ scope: "local" }).catch(() => null);
  return session.respond(NextResponse.redirect(new URL(result && !result.error ? "/account" : "/account?error=logout", origin), 303));
}
