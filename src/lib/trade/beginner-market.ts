const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function usd(value: number) {
  if (Math.abs(value) >= 1e9) return `US$${number.format(value / 1e9)} billion`;
  if (Math.abs(value) >= 1e6) return `US$${number.format(value / 1e6)} million`;
  return `US$${number.format(value)}`;
}

export function metric(value: number | null, unit: string, signed = false) {
  return value === null ? "Unavailable" : `${signed && value > 0 ? "+" : ""}${number.format(value)}${unit}`;
}

export function referenceYears(end: number) {
  return Array.from({ length: 4 }, (_, index) => String(end - 3 + index));
}
