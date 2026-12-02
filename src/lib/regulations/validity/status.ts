export type LegalStatus = "ACTIVE" | "REPEALED" | "EXPIRED" | "NOT_YET_EFFECTIVE" | "UNKNOWN";

export function normalizeLegalStatus(raw?: string | null): LegalStatus {
  const label = raw?.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!]$/, "") ?? "";
  if (/^(?:berlaku(?:\s*\((?:telah )?diubah\))?|masih berlaku|aktif)$/.test(label)) return "ACTIVE";
  if (/^(?:dicabut|dicabut dan dinyatakan tidak berlaku|tidak berlaku \(dicabut\))$/.test(label)) return "REPEALED";
  if (/^(?:kedaluwarsa|kadaluwarsa|masa berlaku (?:habis|berakhir)|berakhir)$/.test(label)) return "EXPIRED";
  if (/^(?:belum berlaku|belum efektif)$/.test(label)) return "NOT_YET_EFFECTIVE";
  return "UNKNOWN";
}

export function reportsInapplicable(raw?: string | null) {
  return /^tidak berlaku[.!]?$/i.test(raw?.trim() ?? "");
}
