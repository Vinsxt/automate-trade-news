import { z } from "zod";

const months = [
  "januari january", "februari february", "maret march", "april", "mei may", "juni june",
  "juli july", "agustus august", "september", "oktober october", "november", "desember december",
];
const isoDate = z.iso.date();

export function parseLegalDate(value?: string | null): string | null {
  const text = value?.trim().replace(/\s+/g, " ") ?? "";
  if (isoDate.safeParse(text).success && !text.startsWith("0000")) return text;
  const named = /^(\d{1,2}) ([a-z]+) (\d{4})$/i.exec(text);
  const numeric = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(text);
  let parts: [string, number, string] | undefined;
  if (named) parts = [named[1], months.findIndex((names) => names.split(" ").includes(named[2].toLowerCase())) + 1, named[3]];
  // A year-last date with two different components <= 12 can be read two ways.
  if (numeric) {
    const [, first, , second, year] = numeric;
    if (Number(first) > 12 || Number(first) === Number(second)) parts = [first, Number(second), year];
    else if (Number(second) > 12) parts = [second, Number(first), year];
  }
  if (!parts) return null;
  const [day, month, year] = parts;
  const result = `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
  return month > 0 && Number(year) > 0 && isoDate.safeParse(result).success ? result : null;
}

export function officialDate(value?: string | null): string | null {
  return parseLegalDate(value) ?? (/^\d{4}-\d{2}-\d{2}T/.test(value ?? "") &&
    z.iso.datetime({ offset: true }).safeParse(value).success ? parseLegalDate(value!.slice(0, 10)) : null);
}

export function jakartaDate(value: string | Date) {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const valueOf = (field: string) => parts.find((part) => part.type === field)?.value;
  return `${valueOf("year")}-${valueOf("month")?.padStart(2, "0")}-${valueOf("day")?.padStart(2, "0")}`;
}
