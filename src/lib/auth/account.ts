import "server-only";

import { createServerClient, type CookieOptions, type SetAllCookies } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { localDevelopmentAccess } from "../local-development";

export const accountSubject = (id: string) => id.replaceAll("-", "").toLowerCase();
const userId = z.uuid();
const cookieName = () => process.env.NODE_ENV === "production" ? "__Host-trade-account" : "trade-account";
const hasSession = (cookies: { name: string }[]) => cookies.some(({ name }) =>
  name === cookieName() || name.startsWith(cookieName() + "."));

export function accountOrigin(request: Request, oauthCallback = false) {
  // The browser returns from Supabase by cross-site GET. PKCE authenticates the exchange.
  const local = oauthCallback ? new Request(request.url, { headers: new Headers(request.headers) }) : request;
  if (oauthCallback) local.headers.delete("sec-fetch-site");
  if (localDevelopmentAccess(local) === null) return `http://${request.headers.get("host")}`;
  const configured = URL.parse(process.env.ACCOUNT_AUTH_ORIGIN?.trim() ?? "");
  if (configured?.protocol === "https:" && configured.href === configured.origin + "/" &&
      request.headers.get("host") === configured.host) return configured.origin;
  return null;
}

export function createAccountClient(getAll: () => { name: string; value: string }[], setAll: SetAllCookies) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  const cookieOptions: CookieOptions = { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" };
  return createServerClient(url, key, {
    cookieOptions: { ...cookieOptions, name: cookieName() },
    cookies: { getAll, setAll },
    global: { fetch: (input, init) => {
      const timeout = AbortSignal.timeout(5_000);
      return fetch(input, { ...init, cache: "no-store",
        signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    } },
  });
}

export async function verifiedAccount(cookies: { name: string; value: string }[], setAll: SetAllCookies) {
  if (!hasSession(cookies)) return null;
  const client = createAccountClient(() => cookies, setAll);
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    const user = data.user;
    if (error || !user || user.is_anonymous || !userId.safeParse(user.id).success ||
        !user.identities?.some((identity) => identity.provider === "google")) return null;
    return { id: user.id, email: user.email };
  } catch { return null; }
}

export function accountRequest(request: Request) {
  const incoming = request instanceof NextRequest ? request : new NextRequest(request.url, { headers: request.headers });
  const writes: Parameters<SetAllCookies>[0] = [];
  const setAll: SetAllCookies = (values) => {
    for (const cookie of values) {
      if (cookie.name.endsWith("-code-verifier") && cookie.options.maxAge) {
        cookie.options = { ...cookie.options, maxAge: Math.min(cookie.options.maxAge, 600) };
      }
      writes.push(cookie);
    }
  };
  return {
    client: () => createAccountClient(() => incoming.cookies.getAll(), setAll),
    async subject() {
      if (!accountOrigin(request)) return null;
      const user = await verifiedAccount(incoming.cookies.getAll(), setAll);
      return user ? accountSubject(user.id) : null;
    },
    respond(response: Response) {
      if (!writes.length) return response;
      const result = new NextResponse(response.body, response);
      for (const { name, value, options } of writes) result.cookies.set(name, value, options);
      result.headers.set("Cache-Control", "private, no-store");
      return result;
    },
  };
}
