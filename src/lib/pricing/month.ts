const jakartaDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
});

export function jakartaPricingMonth(now = new Date()) {
  return jakartaDate.format(now).slice(0, 7) + "-01";
}

export function rateDateBefore(month: string, days: number) {
  const cutoff = new Date(month);
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  return cutoff.toISOString().slice(0, 10);
}
