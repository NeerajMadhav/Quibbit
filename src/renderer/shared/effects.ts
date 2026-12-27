/** What flies up when something is saved, put on or played with. A thing sends up its own colours, and an event its own sign. */
import { SIZE } from '../../shared/body.ts';
import { thing } from '../../shared/looks.ts';
import { signs, tuneOf, type Instrument } from '../../shared/sounds.ts';
import { C, Grid, type Point } from './grid.ts';
import { drawOtter } from './otter.ts';
import { drawAir } from './things.ts';

/** How long one effect lasts, in seconds. */
export const LASTS = 1.5;
const SHAPES: Record<Instrument, Point[]> = {
  bell: [[0, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]], wood: [[0, 0], [1, 0], [0, 1], [1, 1]], drop: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]], paper: [[0, 0], [1, 0], [1, 1], [2, 1]], crunch: [[0, 0], [2, 1]], pop: [[0, -1], [-1, 0], [1, 0], [0, 1]], blow: [[-1, 0], [0, 0], [1, 0], [0, -1], [1, 1], [2, 0]],
  chirp: [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [0, 1]], drum: [[0, -1], [0, 0], [0, 1]], cloth: [[0, 0], [1, 1], [2, 0]], glass: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], spark: [[0, -2], [0, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], croak: [[0, -1], [0, 0], [1, 0], [-1, 1]], horn: [[1, -2], [2, -1], [1, -1], [1, 0], [0, 1], [1, 1]], shaker: [[0, 0], [2, 0], [1, 2]],
};
const picture = (rows: string[], colours: Record<string, number>): [number, number, number][] => rows.flatMap((r, y) => [...r].flatMap((ch, x): [number, number, number][] => (colours[ch] === undefined ? [] : [[x, y, colours[ch]!]])));
const SIGNS = {
  bell: picture(['...o...', '..yyy..', '.yyyyy.', '.yyyyy.', '.yyyyy.', 'ooooooo', '...o...'], { y: C.amber, o: C.orange }), tick: picture(['......g', '.....gg', 'g...gg.', 'gg.gg..', '.ggg...', '..g....'], { g: C.green }), plus: picture(['..t..', '..t..', 'ttttt', '..t..', '..t..'], { t: C.teal }),
  page: picture(['wwwww.', 'wbbbww', 'wwwwww', 'wbbbbw', 'wwwwww', 'wbbbww', 'wwwwww'], { w: C.white, b: C.blue }), arrow: picture(['..v....', '.vv....', 'vvvvvv.', '.vv...v', '..v...v', '...vvv.'], { v: C.violet }), cross: picture(['r...r', '.r.r.', '..r..', '.r.r.', 'r...r'], { r: C.rose }),
};
const FALLBACK: Partial<Record<Instrument, number[]>> = { chirp: [C.rose, C.pink], drop: [C.blue, C.sky], bell: [C.amber, C.yellow], horn: [C.violet, C.amber], wood: [C.tan, C.straw], pop: [C.teal, C.sky], blow: [C.white, C.snow], crunch: [C.tan, C.sand], paper: [C.white, C.lemon], glass: [C.sky, C.lilac] };

const known = new Map<string, number[]>();
/** The colours a thing is mostly made of: what is different in the picture with and without it. */
export function coloursOf(name: string): number[] {
  const had = known.get(name); if (had) return had; const t = thing(name), count = new Map<number, number>(); let out = FALLBACK[tuneOf(name)?.with ?? 'chirp'] ?? [C.amber, C.rose];
  if (t) {
    const frame = { time: 2.6, blink: false, mouth: 0 }, plain = drawOtter('idle', frame); let seen: Uint8Array;
    if (t.kind === 'air') { const g = new Grid(); drawAir(g, name, 2.6); seen = g.px; } else seen = t.kind === 'toy' ? drawOtter(name === 'winter.snowman' ? 'snow' : 'play', { ...frame, time: name === 'winter.snowman' ? 15 : 2.6, thing: name }) : drawOtter('idle', { ...frame, wear: [name] });
    // The otter's own fur and its outline do not count.
    seen.forEach((c, i) => { if (c > 5 && c !== C.ink && c !== plain[i]) count.set(c, (count.get(c) ?? 0) + 1); }); const best = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c); if (best.length) out = best;
  }
  known.set(name, out); return out;
}
/** Draws it `t` seconds after it began, only where the otter is not. */
export function drawEffect(px: Uint8Array, name: string, t: number): Uint8Array {
  const tune = tuneOf(name); if (!tune || t < 0 || t > LASTS) return px; const g = new Grid(), k = t / LASTS; g.px = px.slice();
  const put = (x: number, y: number, c: number) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && !px[y * SIZE + x]) g.set(x, y, c); }, sign = signs[name];
  if (sign) { const list = SIGNS[sign], up = Math.min(1, t * 4), x = SIZE - 9, y = 14 - up * 8 - Math.sin(Math.min(1, t * 2.5) * Math.PI) * 2; if (k < 0.85 || Math.floor(t * 14) % 2) for (const [a, b, c] of list) put(x + a, y + b, c); }
  // Each note throws one more, so a longer tune is a bigger effect.
  const n = tune.notes.length * 2 + 3, colours = coloursOf(name), shape = SHAPES[tune.with];
  for (let i = 0; i < n; i++) { const late = (i / n) * 0.3, q = Math.min(1, Math.max(0, (k - late) / (1 - late))); if (!q || q >= 1) continue; const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 3.6, far = 12 + q * 15 + (i % 3) * 2; if (q > 0.75 && (i + Math.floor(t * 16)) % 2) continue; for (const [dx, dy] of shape) put(SIZE / 2 + Math.cos(a) * far + dx, SIZE * 0.55 + Math.sin(a) * far * 0.95 + q * q * 8 + dy, colours[i % colours.length]!); }
  return g.px;
}
