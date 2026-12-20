export const accountId = "82ad70a8-709e-4834-a25e-55721b232088";
export const accountSubject = accountId.replaceAll("-", "");
export const accountUser = {
  id: accountId, email: "exporter@example.test", is_anonymous: false,
  identities: [{ provider: "google" }],
};

export function accountCookie(production = false, token = "fixture-access") {
  const session = {
    access_token: token, refresh_token: "fixture-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "faked-client-user", user_metadata: { plan: "pro" } },
  };
  return `${production ? "__Host-" : ""}trade-account=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
}
