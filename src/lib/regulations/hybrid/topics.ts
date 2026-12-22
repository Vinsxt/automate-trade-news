const entities = {
  PEB: /\bpeb\b/, NPE: /\bnpe\b/, SKA: /\bska\b/,
  invoice: /\b(?:invoice|faktur)\b/, packing: /\bpacking[ -]list\b/,
  checklist: /\b(?:dokumen pelengkap pabean|supporting (?:customs )?documents)\b/,
};
export type Entity = keyof typeof entities;

export function topics(text: string) {
  const requested = (Object.keys(entities) as Entity[])
    .map(name => ({ name, position: text.search(entities[name]) }))
    .filter(row => row.position >= 0).sort((a,b)=>a.position-b.position).map(row=>row.name);
  const procedures = requested.filter(name => name === "PEB" || name === "SKA" || name === "NPE");
  const comparison = /\b(?:beda(?:nya)?|perbedaan|dibandingkan|masing-masing|different|differences?|compare|versus|vs)\b/.test(text);
  const definition = /\b(?:apa (?:itu|arti(?:nya)?|fungsi|maksud)|definisi|jelaskan|what (?:is|are)|what's|define|explain|meaning)\b/.test(text);
  const timing = /\b(?:kapan|berapa (?:lama|hari|menit)|hari kerja|menit|when|how long|days?|minutes?|timeline)\b/.test(text);
  const cost = /\b(?:biaya|ongkos|berapa bayar|costs?|fees?|how much)\b/.test(text);
  const beginner = /\b(?:ekspor|eksportir|mengekspor|export(?:ing|ed|er)?|(?:jual|menjual).{0,45}luar negeri)\b/.test(text) &&
    /\b(?:mulai|memulai|pemula|pertama|belum pernah|persiapan|(?:di|mem)?persiapkan|siapkan|menjadi eksportir|(?:jual|menjual).{0,45}luar negeri|start(?:ing)?|get started|first|never|prepare|beginner)\b/.test(text);
  return { requested, procedures, comparison, definition, timing, cost, beginner };
}
