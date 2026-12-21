import { NextResponse } from "next/server";
import { accountOrigin, accountRequest } from "@/lib/auth/account";

export async function GET(request: Request) {
  const origin = accountOrigin(request, true);
  if (!origin) return new Response(null, { status: 403 });
  const session = accountRequest(request);
  const client = session.client();
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const flowId = params.get("sb_flow_id");
  const exchanged = client && code && code.length <= 256
    ? await client.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined).catch(() => null) : null;
  const response = NextResponse.redirect(new URL(exchanged && !exchanged.error ? "/account" : "/account?error=callback", origin), 303);
  response.headers.set("Cache-Control", "private, no-store");
  return session.respond(response);
}
