/** Writes a list as a spreadsheet (CSV) or as plain text. Used by every download, so all of them are safe to open and look the same. */
/** "12 sec", "5 min", "2 h 10 min". */
export const lasted = (seconds: number): string => { const s = Math.max(1, Math.round(seconds)), m = Math.round(s / 60); return s < 60 ? `${s} sec` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
export interface Line { at: number; kind: string; title: string; detail: string }
const two = (n: number) => String(n).padStart(2, '0'), day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export function table(rows: Line[], format: 'csv' | 'txt', head: string[], kinds = head[2] !== 'Kind'): string {
  const all = rows.map((r) => ({ ...r, when: new Date(r.at) }));
  if (format === 'txt') { let last = ''; return `${all.map((r) => { const d = day(r.when), top = d === last ? '' : `${last ? '\n' : ''}${d}\n`; last = d; return `${top}${time(r.when)}  ${r.title}${kinds ? ` (${r.kind})` : ''}${r.detail ? `: ${r.detail.replace(/\s*\n\s*/g, ' ')}` : ''}`; }).join('\n')}\n`; }
  // Spreadsheets run cells that start with these signs, so they are made plain text. The first character tells Excel the file is UTF-8.
  const cell = (t: string) => `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  return `\uFEFF${[head, ...all.map((r) => [day(r.when), time(r.when), r.kind, r.title, r.detail])].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
