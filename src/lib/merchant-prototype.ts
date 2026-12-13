// This release branch exposes only the merchant prototype. The full product stays on its feature branches.
export const merchantPrototype = true;
export const merchantTrialEnabled = () => merchantPrototype && process.env.PROTOTYPE_RAG_ENABLED === "true" &&
  process.env.VERCEL_ENV !== "preview";
export const prototypeLabel = "Prototipe Publik";
export const prototypeNotice = "Global Trade Intelligence saat ini tersedia sebagai prototipe publik. Fitur riset AI, akun pengguna, dan layanan berlangganan masih dalam tahap pengembangan.";
export const supportEmail = "customersupportgti@gmail.com";

export const merchantLinks = [
  { href: "/tentang", label: "Tentang Kami" },
  { href: "/kontak", label: "Kontak dan Dukungan" },
  { href: "/syarat", label: "Syarat dan Ketentuan" },
  { href: "/privasi", label: "Kebijakan Privasi" },
  { href: "/pengembalian", label: "Pengembalian Dana dan Pembatalan" },
] as const;

const publicPages = new Set<string>([
  "/", "/pricing", "/methodology", "/rankings", "/pilot", "/favicon.ico",
  ...merchantLinks.map(({ href }) => href),
]);

export function isMerchantPublicPath(path: string) {
  const normalized = path.replace(/\/$/, "") || "/";
  return publicPages.has(normalized) ||
    /^\/mulai\/\d{6}$/.test(normalized) ||
    /^\/rankings\/\d{6}\/\d{1,3}$/.test(normalized) ||
    /^\/trade\/[a-z-]+\.webp$/.test(normalized);
}
