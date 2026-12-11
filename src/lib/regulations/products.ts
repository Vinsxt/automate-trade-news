import { PRODUCTS } from "../trade/cohort";
import { PRODUCT_GROUPS } from "../trade/beginner-catalog";

export const productAliases: Record<string, readonly string[]> = {
  "090111": ["biji kopi", "kopi hijau", "kopi tidak disangrai", "green coffee", "kopi"],
  "180400": ["lemak kakao", "minyak kakao", "mentega kakao", "cocoa butter", "kakao"],
  "180500": ["bubuk kakao", "kakao bubuk", "produk olahan kakao", "cocoa powder", "kakao"],
  "151110": ["minyak kelapa sawit mentah", "crude palm oil", "cpo", "kelapa sawit"],
  "151190": ["fraksi minyak sawit", "minyak sawit", "produk turunan kelapa sawit", "palm oil fractions", "kelapa sawit"],
  "400122": ["karet alam spesifikasi teknis", "karet alam", "standard indonesian rubber", "sir", "tsr"],
  "401110": ["ban mobil penumpang", "ban kendaraan bermotor", "industri ban", "passenger car tyres"],
  "610910": ["kaos katun", "kaus katun", "pakaian rajutan", "tekstil dan produk tekstil", "cotton t-shirts"],
  "620342": ["celana panjang katun", "pakaian jadi", "produk tekstil", "woven cotton trousers"],
  "640399": ["alas kaki kulit", "sepatu kulit", "industri alas kaki", "leather-upper footwear"],
  "640411": ["sepatu olahraga", "alas kaki tekstil", "industri alas kaki", "sports footwear"],
  "940360": ["furnitur kayu", "mebel kayu", "produk kayu", "produk kehutanan", "wooden furniture"],
};

export function normalizeHs(value: string) {
  const text = value.trim();
  if (!/^(?:\d{6}|\d{8}|\d{10}|\d{4}(?:[. ]\d{2}){1,3}|\d{2}(?:[. ]\d{2}){2,4})$/.test(text)) return null;
  return text.replace(/[. ]/g, "");
}

export function hasProduct(code: string) {
  return Object.hasOwn(PRODUCTS, code);
}

export function productMention(text: string, code: string) {
  const normalized = " " + text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const dotted = code.slice(0, 4) + " " + code.slice(4);
  return [code, dotted, ...(productAliases[code] ?? [])].some((term) => normalized.includes(" " + term.replaceAll("-", " ") + " "));
}

export function productTopics(codes: string[]) {
  const byCode = codes.map((code) => {
    const aliases = productAliases[code] ?? [];
    return [code, code.slice(0, 4) + "." + code.slice(4), "Ekspor " + aliases.at(-1), aliases[0], PRODUCTS[code], ...aliases.slice(1),
      ...["Ekspor", "Persetujuan Ekspor", "Eksportir Terdaftar", "Bea Keluar", "Larangan Ekspor", "Pembatasan Ekspor",
        "Laporan Surveyor", "Surat Keterangan Asal", "Karantina", "Perizinan", "Sertifikasi"].map((term) => term + " " + aliases.at(-1))];
  });
  return [...new Set(Array.from({ length: Math.max(0, ...byCode.map((topics) => topics.length)) }, (_, i) =>
    byCode.flatMap((topics) => topics[i] ?? [])).flat())].filter((topic) => /^[\p{L}\p{N} .()/-]{2,100}$/u.test(topic));
}

export function productGroup(code: string) {
  return PRODUCT_GROUPS.find((group) => group.codes.includes(code))?.name;
}

export function catalogProduct(code: string) {
  return { hsCode: code, name: PRODUCTS[code], category: productGroup(code) };
}

export function inferProduct(text: string) {
  const normalized = " " + text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const normalize = (term: string) => " " + term.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const matches = Object.entries(PRODUCTS).filter(([code, name]) =>
    [name, ...(productAliases[code] ?? []).filter((alias) => alias.includes(" ") &&
      !["kelapa sawit", "minyak sawit", "karet alam", "industri alas kaki", "produk kehutanan", "pakaian jadi", "produk tekstil"].includes(alias))]
      .some((alias) => normalized.includes(normalize(alias))));
  return matches.length === 1 ? matches[0][0] : undefined;
}
