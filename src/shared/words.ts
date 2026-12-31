/**
 * Picks one of several ways to say a thing, so the otter doesn't sound like a machine. Every list is only a fallback for
 * short everyday moments: with a good model, small talk is written fresh each time.
 * Until `lively` is called, the choice follows the turn, so tests get the same answer every time.
 */
let random: (() => number) | null = null;
const used: string[] = [];
export const lively = (r: (() => number) | null): void => { random = r; used.length = 0; };
/** One of the half that was not heard for the longest time, so nothing comes twice in a row. */
export function one(list: readonly string[], turn = 0): string {
  if (!random) return list[Math.abs(turn) % list.length]!;
  const r = random, from = list.map((l) => ({ l, last: used.lastIndexOf(l), by: r() })).sort((a, b) => a.last - b.last || a.by - b.by).slice(0, Math.ceil(list.length / 2)).map((x) => x.l), line = from[Math.floor(random() * from.length)]!;
  used.push(line); if (used.length > 60) used.shift(); return line;
}
/** The same, but nothing that is part of one of these recent lines, as long as something else is left. */
export const oneNew = (list: readonly string[], turn: number, recent: readonly string[]): string => { const fresh = list.filter((l) => !recent.some((r) => r.includes(l))); return one(fresh.length ? fresh : list, turn); };
