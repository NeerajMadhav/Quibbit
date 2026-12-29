/** The square of palette numbers that everything is drawn in, its colours, and the few shapes all drawings are made of. */
import { ABOVE_HEAD, FRAME_H, FRAME_W, SIZE, SPARE } from '../../shared/body.ts';

/** 0 is transparent. */
const base = ['', '#33201a', '#8a5a3c', '#6d4430', '#fbeedb', '#a87450', '#ffffff', '#1d1210', '#f2a08f', '#d9534f', '#f26b4e', '#c84a33', '#ffd166', '#6cc3d8', '#c3e9f0', '#e9b98f', '#4f9a80', '#8f9aa3', '#f4a261', '#a9d2f2'] as const;
const more = { red: '#e5484d', darkred: '#a82f3c', pink: '#f7a8c4', rose: '#e86a97', orange: '#f08c3a', amber: '#f6b73c', yellow: '#ffe27a', lemon: '#fff3b8', lime: '#9bd15b', green: '#4fae5b', pine: '#2f7a4a', teal: '#3fb6a8', sky: '#8fd3f4', blue: '#4a90d9', navy: '#2b4a7d', violet: '#9b7be0', plum: '#6a4a9c', lilac: '#cdb8f5', sand: '#ecd09a', straw: '#e3b960', tan: '#c08a4e', wood: '#8d5a34', bark: '#5f3c26', snow: '#dff1fb', grey: '#a9b4bd', slate: '#5b6873', black: '#2a2530' } as const;
export const palette: readonly string[] = [...base, ...Object.values(more)];
/** The colours of the things it wears and plays with, by name. */
export const C = { ...(Object.fromEntries(Object.keys(more).map((k, i) => [k, base.length + i])) as Record<keyof typeof more, number>), white: 6, ink: 7 };
export const [OUT, FUR, DARK, CREAM, LIGHT, WHITE, EYE, PINK, TONGUE, SCARF, SCARF2, GOLD, WATER, FOAM, SHELL, KELP, STONE, FISH, SNOWY] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
export type Point = [number, number];
/** Which part of the picture is shown: the square of the otter alone, a larger square for playing in a small preview, or everything. */
export type Cut = 'otter' | 'play' | 'all';
const wideCut = (FRAME_W - FRAME_H) / 2; export const CUTS: Record<Cut, { x: number; y: number; w: number; h: number }> = { otter: { x: SPARE, y: ABOVE_HEAD, w: SIZE, h: SIZE }, play: { x: wideCut, y: 0, w: FRAME_H, h: FRAME_H }, all: { x: 0, y: 0, w: FRAME_W, h: FRAME_H } };
export function cut(px: Uint8Array, name: Cut = 'otter'): Uint8Array { const c = CUTS[name]; if (name === 'all') return px; const out = new Uint8Array(c.w * c.h); for (let y = 0; y < c.h; y++) out.set(px.subarray((y + c.y) * FRAME_W + c.x, (y + c.y) * FRAME_W + c.x + c.w), y * c.w); return out; }
/** The names of what it wears now. See shared/looks.ts. */
export interface Wear { hat?: string; neck?: string; face?: string }

/** The sizes once more, close by, because the grid needs them for every single dot. */
const WIDE = FRAME_W, HIGH = FRAME_H, END = SIZE, SIDE = SPARE, TOP = ABOVE_HEAD, RIGHT = SIZE + SPARE;
export class Grid {
  /** The whole picture, with the room around the square. */ px = new Uint8Array(WIDE * HIGH); /** What it holds on to, and how far through a pull it is, from -1 to 1. */ grip: 'floor' | 'wall' | 'top' = 'floor'; pull = 0;
  /** How the head is seen: 0 is from the front, 1 is partly turned to the right, 2 is fully from the side. Negative is to the left. */ look = 0; flip = false; /** What it wears, and the time, so that things can move a little. */ wear: Wear = {}; time = 0;
  /** Below its feet, behind the wall and above the top edge there is nothing to draw on. */
  has(x: number, y: number): boolean { return x >= (this.grip === 'wall' ? 0 : -SIDE) && y >= (this.grip === 'top' ? 0 : -TOP) && x < RIGHT && y < END; }
  set(x: number, y: number, c: number): void { x = Math.round(x); y = Math.round(y); if (this.has(x, y)) this.px[(y + TOP) * WIDE + x + SIDE] = c; }
  get(x: number, y: number): number { return this.has(x, y) ? this.px[(y + TOP) * WIDE + x + SIDE]! : 0; }
  oval(cx: number, cy: number, rx: number, ry: number, c: number): void { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / (rx + 0.35)) ** 2 + ((y - cy) / (ry + 0.35)) ** 2 <= 1) this.set(x, y, c); }
  /** A line whose thickness can taper, used for tails, limbs and bodies. */
  line(x0: number, y0: number, x1: number, y1: number, c: number, from = 1, to = from): void { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)); for (let i = 0; i <= n; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, w = from + (to - from) * k; if (w <= 1) this.set(x, y, c); else this.oval(x, y, w / 2, w / 2, c); } }
  dots(list: Point[], c: number, dx = 0, dy = 0): void { for (const [x, y] of list) this.set(x + dx, y + dy, c); }
  /** Moves everything drawn so far to the left. */
  shift(n: number): void { if (!n) return; const old = this.px; this.px = new Uint8Array(old.length); for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE - n; x++) this.px[y * WIDE + x] = old[y * WIDE + x + n]!; }
  /** A sign that must stay readable. It is mirrored around its own middle when the picture will be. */
  sign(list: Point[], c: number, middle: number, dy = 0): void { this.dots(this.flip ? list.map(([x, y]) => [2 * middle - x, y]) : list, c, 0, dy); }
  turn(angle: number): void { const old = this.px, c = Math.cos(angle), s = Math.sin(angle), mx = 26, my = 34; this.px = new Uint8Array(old.length); for (let y = -TOP; y < END; y++) for (let x = -SIDE; x < RIGHT; x++) { const u = Math.round(c * (x - mx) + s * (y - my) + mx), v = Math.round(-s * (x - mx) + c * (y - my) + my); if (this.has(u, v)) this.px[(y + TOP) * WIDE + x + SIDE] = old[(v + TOP) * WIDE + u + SIDE]!; } }
  /** Puts a finished drawing on top, grown to `k` of its size around `x`, `y`. */
  stamp(from: Grid, x: number, y: number, k = 1): void { for (let v = -TOP; v < END; v++) for (let u = -SIDE; u < RIGHT; u++) { const c = k === 1 ? from.get(u, v) : from.get(Math.round(x + (u - x) / k), Math.round(y + (v - y) / k)); if (c) this.set(u, v, c); } }
  /** A single dark outline around the whole shape keeps it readable on any wallpaper. */
  outline(): void { const add: number[] = []; for (let y = -TOP; y < END; y++) for (let x = -SIDE; x < RIGHT; x++) if (this.has(x, y) && !this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push((y + TOP) * WIDE + x + SIDE); for (const i of add) this.px[i] = OUT; }
}
