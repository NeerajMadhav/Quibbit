/**
 * Draws the baby otter as a grid of palette numbers. No canvas or browser needed, so the app, the icon script and tests share it.
 * Two bodies cover everything: `upright` (standing and sitting, facing you) and `long` (moving, seen from the side, facing right).
 * What is drawn is what you would really see: whatever goes to the side is seen from the side, head included.
 * On a wall its tummy is against the wall, so you see its side and back. It turns only its head, and only partly, to someone it greets.
 * At the top `upright` hangs instead of standing, so every feeling works there too and down stays down.
 * The wall is drawn on its left. For the right wall the picture is mirrored.
 * To add a mood, add one entry to `poses` and its name to `PetMood`.
 */
import { fits, SIZE } from '../../shared/body.ts';
import { BARE, thing } from '../../shared/looks.ts';
import { CREAM, DARK, EYE, FISH, FOAM, FUR, GOLD, Grid, KELP, LIGHT, OUT, palette, PINK, SCARF, SCARF2, SHELL, SNOWY, STONE, TONGUE, WATER, WHITE, type Point } from './grid.ts';
import { band as neckBand, drawAir, drawFace, drawHat, scarf as neckScarf, TOYS, type Toy } from './things.ts';
import { ANTICS, cheerOf, HABITS, lookOf, manner, trail, type Cheer, type Pose } from './antics.ts';
import type { Look, PetMood, Side } from '../../shared/types.ts';

export { palette, SIZE };
export interface Frame { time: number; blink: boolean; mouth: number; /** The whole picture will be mirrored, so signs such as "?" are drawn mirrored to come out right. */ flip?: boolean; /** What it wears and what is in the air. */ wear?: readonly string[]; /** What it plays with, for `play`. */ thing?: string | null; /** What is left of a snowman when it was interrupted, from 1 (all of the snow) to 0. */ heap?: number }
type Eyes = 'open' | 'closed' | 'happy' | 'wide' | 'up' | 'side' | 'dizzy' | 'cross' | 'sleepy' | 'down' | 'heart' | 'star' | 'puppy';
type Mouth = 'smile' | 'open' | 'small' | 'wavy' | 'big' | 'frown' | 'tongue';

/** One eye. `s` is which side of the face it is on. */
function eye(g: Grid, x: number, y: number, eyes: Eyes, blink: boolean, s: number): void {
  if (eyes === 'happy') g.dots([[x - 3, y + 1], [x - 2, y], [x - 1, y - 1], [x, y - 1], [x + 1, y - 1], [x + 2, y], [x + 3, y + 1], [x - 2, y + 1], [x - 1, y], [x, y], [x + 1, y], [x + 2, y + 1]], EYE);
  else if (eyes === 'closed' || (blink && ['open', 'wide', 'up', 'side', 'down'].includes(eyes))) g.dots([[x - 3, y], [x - 2, y], [x - 2, y + 1], [x - 1, y + 1], [x, y + 1], [x + 1, y + 1], [x + 2, y + 1], [x + 2, y], [x + 3, y], [x - 1, y + 2], [x, y + 2], [x + 1, y + 2]], EYE);
  else if (eyes === 'dizzy') g.dots([[x - 2, y - 2], [x - 1, y - 1], [x, y], [x + 1, y + 1], [x + 2, y + 2], [x + 2, y - 2], [x + 1, y - 1], [x - 1, y + 1], [x - 2, y + 2]], EYE);
  else if (eyes === 'heart') { g.dots([[x - 2, y - 2], [x - 1, y - 2], [x + 1, y - 2], [x + 2, y - 2], [x - 1, y + 1], [x, y + 1], [x + 1, y + 1], [x, y + 2]], SCARF); for (const n of [-1, 0]) g.line(x - 2, y + n, x + 2, y + n, SCARF); g.set(x - 1, y - 1, WHITE); }
  else if (eyes === 'star') { g.oval(x, y, 2.7, 3, EYE); const w = Math.floor(g.time * 5 + (s > 0 ? 1 : 0)) % 2; g.dots([[x, y - 2], [x, y - 1], [x, y], [x, y + 1], [x - 1, y - 1], [x + 1, y - 1]], GOLD); g.set(x + (w ? 2 : -2), y - 1, w ? WHITE : GOLD); g.set(x + (w ? -1 : 1), y + 2, WHITE); }
  // Big and wet, with the light trembling in them.
  else if (eyes === 'puppy') { g.oval(x, y, 2.7, 3.1, EYE); const w = Math.floor(g.time * 7) % 2; g.dots([[x - 1, y - 2], [x, y - 2], [x - 1, y - 1], [x, y - 1]], WHITE); g.dots([[x + 1 - w, y + 2], [x - 1 + w, y + 2]], WATER); g.line(x - 3 * s, y - 4, x + 2 * s, y - 3, OUT); }
  // Looking down: lower in the face, flatter, with the light below.
  else if (eyes === 'down') { g.oval(x, y + 1.4, 2.1, 1.4, EYE); g.dots([[x - 1, y + 2]], WHITE); g.line(x - 2, y - 1, x + 2, y - 1, DARK); }
  else {
    const big = eyes === 'wide' ? 2.7 : 2.1; g.oval(x, y, big, big + 0.4, EYE); const dx = eyes === 'side' ? 1 : -1, dy = eyes === 'up' ? -2 : -1; g.dots([[x + dx, y + dy], [x + dx, y + dy + 1], [x + dx + 1, y + dy]], WHITE); g.set(x - dx, y + 2, LIGHT);
    if (eyes === 'cross') { g.line(x - 3, y - 2 - (s < 0 ? 1 : -1), x + 3, y - 2 + (s < 0 ? 1 : -1), FUR, 2); g.line(x - 3, y - 2 - (s < 0 ? 1 : -1), x + 3, y - 2 + (s < 0 ? 1 : -1), OUT); }
    if (eyes === 'sleepy') { g.line(x - 3, y - 2, x + 3, y - 2, FUR, 3); g.line(x - 2, y, x + 2, y, OUT); }
  }
}
/** The head from the side: one eye, one ear, and the nose in front. */
function profile(g: Grid, cx: number, cy: number, eyes: Eyes, mouth: Mouth, blink = false): void {
  const w = Math.sign(g.look), up = eyes === 'up' ? 2 : 0, x = (n: number) => cx + w * n;
  g.oval(x(-1), cy - 1, 9.6, 8.6, FUR); g.oval(x(-1), cy + 3, 9.8, 6.4, FUR); g.oval(x(6), cy + 2 - up, 5.4, 4.6, FUR); g.oval(x(0), cy - 7.4, 4.4, 1.5, LIGHT);
  g.oval(x(5), cy + 6 - up * 0.6, 5.4, 3.2, CREAM); g.oval(x(8), cy + 4.4 - up, 4.4, 3.2, CREAM);
  g.oval(x(-6), cy - 5, 2.6, 2.6, DARK); g.oval(x(-6), cy - 4.7, 1.2, 1.2, LIGHT);
  eye(g, x(3), cy - 1 - up * 0.5, eyes === 'side' ? (w > 0 ? 'side' : 'open') : eyes, blink, -w); g.dots([[x(-1), cy + 4], [x(0), cy + 4], [x(1), cy + 4], [x(0), cy + 5]], PINK);
  g.oval(x(11.4), cy + 1.4 - up, 1.7, 1.5, EYE); g.set(x(11), cy + 0.4 - up, LIGHT); 
  const m = cy + 6 - up; if (mouth === 'big' || mouth === 'open') { g.oval(x(7.4), m + 0.6, mouth === 'big' ? 2.8 : 1.6, mouth === 'big' ? 1.8 : 1, OUT); g.oval(x(7), m + (mouth === 'big' ? 1.6 : 1), mouth === 'big' ? 1.6 : 0.6, 0.5, TONGUE); }
  else { g.dots(mouth === 'frown' ? [[x(10), m + 1], [x(9), m], [x(8), m], [x(7), m + 1]] : mouth === 'small' ? [[x(10), m], [x(9), m], [x(8), m]] : [[x(11), m - 1], [x(10), m], [x(9), m], [x(8), m], [x(7), m], [x(6), m - 1]], OUT); if (mouth === 'tongue') g.dots([[x(9), m + 1], [x(8), m + 1], [x(9), m + 2]], TONGUE); }
  drawFace(g, { x, cy: cy - up * 0.5, w }); drawHat(g, x(-1), cy - 4.4, 0.9, -w * 2, w);
}
/** Wide flat head, tiny low ears, big nose and pale cheeks: the features that make an otter an otter. */
function head(g: Grid, cx: number, cy: number, eyes: Eyes, mouth: Mouth, blink = false, tilt = 0): void {
  if (Math.abs(g.look) === 2) return profile(g, cx, cy, eyes, mouth, blink);
  // Partly turned: the face moves to one side of the head, and the eye on that side looks narrower.
  const way = g.look, nose = cx + way * 3;
  for (const s of [-1, 1]) { const x = cx + s * 11.5 - way, /** An ear twitches now and then, one at a time. */ twitch = (g.time + (s > 0 ? 2.9 : 0)) % (s > 0 ? 6.7 : 5.3) < 0.24 ? 1 : 0, y = cy - 5 - s * tilt - twitch; g.oval(x, y, 2.2, 2.2, FUR); g.oval(x, y, 0.8, 0.8, DARK); }
  g.oval(cx, cy - 1, 11.5, 8.6, FUR); g.oval(cx, cy + 3, 12.6, 6.6, FUR); g.oval(cx + way, cy - 7, 5, 1.6, LIGHT);
  g.oval(cx + way * 2, cy + 6, 9.6, 4, CREAM); g.oval(nose - 4.4, cy + 4.4, 4.8, 3.8, CREAM); g.oval(nose + 4.4, cy + 4.4, 4.8, 3.8, CREAM);
  for (const s of [-1, 1]) { const x = nose + s * (s === way ? 5.4 : 6.6) - (s < 0 ? 0.2 : 0); eye(g, x, cy - 1, eyes, blink, s); if (s !== way) g.dots([[x + s * 2, cy + 3], [x + s * 3, cy + 3], [x + s * 4, cy + 3], [x + s * 3, cy + 4]], PINK); }
  const middle = cx + way; cx = nose; g.line(cx - 2, cy + 1, cx + 2, cy + 1, EYE); g.line(cx - 2, cy + 2, cx + 2, cy + 2, EYE); g.line(cx - 1, cy + 3, cx + 1, cy + 3, EYE); g.dots([[cx - 1, cy + 1], [cx, cy + 1]], LIGHT);
  const m = cy + 5;
  if (mouth === 'smile' || mouth === 'tongue') { g.dots([[cx, m - 1], [cx, m], [cx - 1, m + 1], [cx - 2, m + 1], [cx - 3, m], [cx + 1, m + 1], [cx + 2, m + 1], [cx + 3, m]], OUT); if (mouth === 'tongue') g.dots([[cx, m + 2], [cx + 1, m + 2], [cx, m + 3], [cx + 1, m + 3]], TONGUE); }
  else if (mouth === 'small') g.dots([[cx - 1, m + 1], [cx, m + 1], [cx + 1, m + 1]], OUT);
  else if (mouth === 'frown') g.dots([[cx - 2, m + 2], [cx - 1, m + 1], [cx, m + 1], [cx + 1, m + 1], [cx + 2, m + 2]], OUT);
  else if (mouth === 'wavy') g.dots([[cx - 3, m + 1], [cx - 2, m], [cx - 1, m + 1], [cx, m + 1], [cx + 1, m], [cx + 2, m + 1], [cx + 3, m]], OUT);
  else { const big = mouth === 'big'; g.oval(cx, m + 1.5, big ? 3 : 1.6, big ? 2 : 1.2, OUT); g.oval(cx, m + (big ? 3 : 2), big ? 1.8 : 0.8, 0.5, TONGUE); }
  drawFace(g, { x: (n) => nose + n, cy, w: 0, way }); drawHat(g, middle, cy - 5, 1.04, Math.sign(tilt), 0);
}
const whiskers = (g: Grid, cx: number, cy: number, w = 0) => { if (Math.abs(g.look) === 2) return; if (g.look) { const s = -g.look; g.line(cx + s * 13, cy + 4, cx + s * 16, cy + 3 + w, OUT); g.line(cx + s * 13, cy + 6, cx + s * 16, cy + 7 - w, OUT); return; } for (const s of [-1, 1]) { g.line(cx + s * 13, cy + 4, cx + s * 16, cy + 3 + w, OUT); g.line(cx + s * 13, cy + 6, cx + s * 16, cy + 7 - w, OUT); } };
function scarf(g: Grid, cx: number, y: number, sway = 0): void { if (neckScarf(g, cx, y, sway)) return; g.oval(cx, y, 7, 1.3, SCARF); g.line(cx - 5, y + 1, cx + 5, y + 1, SCARF2); g.line(cx + 5, y + 1, cx + 6 + sway, y + 5, SCARF, 3, 2); g.set(cx + 6 + sway, y + 6, SCARF2); }

/** From the side it goes round the neck at a slant, and its end flies behind. `x`, `y` is the middle of the head. */
function band(g: Grid, x: number, y: number, fly = 0): void { if (neckBand(g, x, y, fly)) return; g.line(x - 9, y + 5, x + 1, y + 12, SCARF, 3.4); g.line(x - 8, y + 6.5, x, y + 12.5, SCARF2); g.line(x - 9, y + 6, x - 13 - fly, y + 9 - fly * 0.6, SCARF, 3, 2); g.set(x - 14 - fly, y + 9 - fly * 0.6, SCARF2); }
interface Body { l?: Point; r?: Point; lift?: number; wag?: number; kick?: number; tail?: boolean }
/** Standing or sitting. Paws are end points, so each mood only moves the arms. */
function upright(g: Grid, t: number, o: Body = {}): void {
  if (g.grip !== 'floor') return holding(g, t, o);
  const y = -(o.lift ?? 0), wag = Math.round(Math.sin(t * 2.4) * (o.wag ?? 1.6)), l = o.l ?? [21, 38], r = o.r ?? [31, 38], k = o.kick ?? 0;
  if (o.tail !== false) { g.line(30, 46 + y, 38, 47 + y, DARK, 6, 5); g.line(38, 47 + y, 46, 42 + wag + y, DARK, 5, 2.4); }
  g.oval(26, 32 + y, 7, 8, FUR); g.oval(26, 40 + y, 9, 8, FUR); g.oval(26, 32 + y, 4.6, 6, CREAM); g.oval(26, 40 + y, 6, 6.6, CREAM);
  for (const s of [-1, 1]) { g.oval(26 + s * 6.6, 48 + y - Math.max(0, s * k), 4, 1.6, DARK); g.dots([[26 + s * 5, 49 + y - Math.max(0, s * k)], [26 + s * 8, 49 + y - Math.max(0, s * k)]], LIGHT); }
  for (const [s, p] of [[-1, l], [1, r]] as const) { g.line(26 + s * 6, 30 + y, p[0], p[1] + y, DARK, 4, 3.4); g.oval(p[0], p[1] + y, 1.5, 1.3, LIGHT); }
}

/** Holding on: hips and tail hang down, the paws reach the wall or the edge above. A mood that needs its right paw keeps it. */
function holding(g: Grid, t: number, o: Body): void {
  const free = o.r && !o.l ? o.r : null, s = Math.round(Math.sin(t * 1.6) * 2), k = Math.round(g.pull * 5), y = -(o.lift ?? 0) * 0.4;
  if (g.grip === 'wall') {
    // From the side: tummy against the wall, back to the room. The far arm and leg are darker and drawn first.
    const paw = (from: Point, to: Point, c: number) => { g.line(from[0], from[1], to[0], to[1], c, 4.4, 3.4); g.oval(to[0], to[1], 1.6, 1.8, c === DARK ? DARK : LIGHT); };
    g.line(28, 45, 32, 48, DARK, 6, 5); g.line(32, 48, 37 + s * 0.6, 50, DARK, 5, 2.6);
    if (!free) paw([21, 31 + y], [10, 25 + k], DARK); paw([23, 43], [10, 47 - k * 0.6], DARK);
    g.line(24, 31 + y, 25, 43, FUR, 11, 13); g.line(29, 33 + y, 30.4, 42, DARK, 2);
    paw([23, 44], [10, 42 + k * 0.6], FUR); paw([22, 31 + y], [10, 31 - k], FUR);
    if (free) { g.line(27, 31 + y, free[0], free[1] + y, DARK, 4, 3.4); g.oval(free[0], free[1] + y, 1.5, 1.3, LIGHT); } return;
  }
  g.line(26, 42, 30 - s, 50, DARK, 5, 2.6); g.oval(26 + s * 0.3, 30, 6.6, 8, FUR); g.oval(26 + s * 0.4, 38, 7.4, 6.6, FUR); g.oval(26 + s * 0.4, 35, 4.6, 8, CREAM); g.line(22, 42, 20 + s, 47, FUR, 4); g.line(30, 42, 32 + s, 47, FUR, 4);
  for (const w of [-1, 1]) { if (w > 0 && free) { g.line(32, 30, free[0], free[1], DARK, 4, 3.4); g.oval(free[0], free[1], 1.5, 1.3, LIGHT); continue; } const x = 26 + w * 12 + (w * k) / 2, up = Math.max(0, w * k) * 0.8; g.line(26 + w * 6, 28, 26 + w * 15, 17, DARK, 4); g.line(26 + w * 15, 17, x, 2 + up, DARK, 4); g.oval(x, 1.4 + up, 2.4, 1.4, LIGHT); }
}

interface Long { spine: [Point, Point, Point]; thick?: number; tail: Point; feet: Point[]; belly?: boolean }
/** Seen from the side. The spine is back, middle, shoulders, so arching it gives an otter's bounding run. */
function long(g: Grid, o: Long): void {
  const [a, b, c] = o.spine, w = o.thick ?? 11, hips: Point = [a[0] + 2, a[1] + 3], chest: Point = [c[0] - 1, c[1] + 3];
  g.line(a[0], a[1], (a[0] + o.tail[0]) / 2, (a[1] + o.tail[1]) / 2 + 1, DARK, 7, 5); g.line((a[0] + o.tail[0]) / 2, (a[1] + o.tail[1]) / 2 + 1, o.tail[0], o.tail[1], DARK, 5, 2);
  // The two far legs are darker and drawn first, so the near ones stand out.
  for (const [i, from] of [[1, hips], [3, chest]] as const) { const f = o.feet[i]; if (f) g.line(from[0] + 1, from[1], f[0], f[1], DARK, 4, 3.4); }
  g.line(a[0], a[1], b[0], b[1], FUR, w, w); g.line(b[0], b[1], c[0], c[1], FUR, w, w); g.line(b[0], b[1] + w * 0.34, c[0], c[1] + w * 0.34, LIGHT, 2);
  for (const [i, from] of [[0, hips], [2, chest]] as const) { const f = o.feet[i]; if (f) { g.line(from[0], from[1], f[0], f[1], FUR, 5, 4); g.oval(f[0] + 1, f[1] + 0.6, 1.8, 0.7, LIGHT); } }
}

const heart = (g: Grid, x: number, y: number, c = SCARF) => g.dots([[x - 1, y - 1], [x + 1, y - 1], [x - 2, y], [x - 1, y], [x, y], [x + 1, y], [x + 2, y], [x - 1, y + 1], [x, y + 1], [x + 1, y + 1], [x, y + 2]], c);
const breath = (t: number) => (Math.sin(t * 2.2) > 0.2 ? 1 : 0), wave = (t: number, speed: number) => Math.sin(t * speed);
const dust = (g: Grid, t: number) => { for (let i = 0; i < 3; i++) { const k = (t * 3 + i / 3) % 1; g.oval(8 - k * 7, 49 - k * 4 - i, 1.4 * (1 - k), 1.2 * (1 - k), FOAM); } };
const zed = (g: Grid, t: number, x0: number, y0: number) => { const n = Math.floor(t * 0.9) % 3; for (let i = 0; i <= n; i++) { const x = x0 + i * 4, y = y0 - i * 6, w = 2 + (i > 0 ? 1 : 0), [p, q] = g.flip ? [x, x + w] : [x + w, x]; g.line(x, y, x + w, y, WATER); g.line(p, y, q, y + w, WATER); g.line(x, y + w, x + w, y + w, WATER); } };
/** Four paws moving in turn; `reach` is the length of a step. */
const steps = (p: number, reach: number, y = 49, lift = 2): Point[] => [[12, 0], [15, Math.PI], [29, Math.PI], [32, 0]].map(([x, off]) => [x! + Math.sin(p + off!) * reach, y - Math.max(0, Math.cos(p + off!)) * lift]);

type Extra = ((g: Grid) => void) | void;

const part = (t: number, from: number, to: number) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k); };
/** How long it plays with one toy, in seconds. Like the snowman, this starts at 0 when the otter starts. */
export const PLAY = 13;
/** A toy pops up a little too big, settles, and shrinks away at the end. */
const pop = (t: number) => (t < 1.15 ? part(t, 0.7, 1.05) * 1.12 : t < 1.35 ? 1.06 : 1) * (1 - part(t, PLAY - 0.9, PLAY - 0.4));
/** Building a snowman, told as one small story, in seconds. Unlike the other moods it starts at 0, when the otter starts. */
export const SNOW = { body: 5, head: 8.5, dress: 11.5, admire: 13.6, melt: 17.4, away: 21, end: 22 };
/** It steps aside to make room for the snowman, and comes back at the end. */
export const aside = (t: number): number => Math.round(10 * (part(t, 0, 0.8) - part(t, SNOW.away, SNOW.end)));
/** How far it stands to the side during this mood, so it can step back smoothly when it is called away. */
export const besides = (mood: PetMood, t: number, id: string | null): number => (mood === 'snow' ? aside(Math.min(t, SNOW.end)) : mood === 'play' && TOYS[id ?? '']?.how === 'beside' ? 10 * (part(t, 0, 0.7) - part(t, PLAY - 0.8, PLAY)) : 0);
/** A ball of snow, lit from above on the left. */
const snowball = (g: Grid, x: number, y: number, rx: number, ry = rx) => { g.oval(x, y, rx, ry, FOAM); g.oval(x - rx * 0.12, y - ry * 0.14, rx * 0.84, ry * 0.84, WHITE); };
/** Everything made of snow, and where the paws are needed, seen in the finished picture. */
function snowman(g: Grid, t: number): Point {
  const melt = part(t, SNOW.melt, SNOW.away), wet = melt * (1 - part(t, SNOW.away, SNOW.end)), /* At the very end the slush, the hat and the carrot sink away together. */ gone = part(t, SNOW.away, SNOW.end - 0.1) * 12, at = (y: number) => 50 - (50 - y) * (1 - melt) + gone, wide = 1 + melt * 0.12, X = 42;
  if (wet > 0.05) { g.oval(X, 50, 8.6 * wet, 0.9, WATER); g.oval(X - 1, 49.7, 5 * wet, 0.4, FOAM); }
  // The first ball gets bigger while it is rolled to and fro. The others are made in its paws and lifted on.
  const base = 1.4 + 5.8 * part(t, 0.8, SNOW.body - 0.4), roll = t < SNOW.body ? Math.sin(t * 4) * 1.4 * Math.min(1, SNOW.body - t) - 5 * (1 - part(t, 0.8, SNOW.body - 0.4)) : 0; let paw: Point = [X + roll - base, 50 - base];
  if (melt < 0.93 && t > 0.7) { snowball(g, X + roll, at(50.2 - base), base * wide, base * (1 - melt)); if (t < SNOW.body) g.set(X + roll + Math.cos(t * 4) * base * 0.5, 50 - base + Math.sin(t * 4) * base * 0.5, SNOWY); }
  for (const [from, to, r, y] of [[SNOW.body, SNOW.head, 5.2, 34], [SNOW.head, SNOW.dress, 4.1, 26]] as const) {
    if (t < from || melt > 0.93) continue; const made = part(t, from, from + (to - from) * 0.5), up = part(t, from + (to - from) * 0.5, to - 0.4), size = 1 + (r - 1) * made, x = 31.5 + size * 0.5 + (X - 31.5 - size * 0.5) * up, h = 37 + (y - 37) * up - Math.sin(up * Math.PI) * 4;
    snowball(g, x, at(h), size * wide, size * (1 - melt * 0.9)); if (t < to) paw = [x - size, h + 1];
  }
  if (t > SNOW.dress) {
    const s = t - SNOW.dress, y = at(26); paw = s < 1.4 ? [37, 25 - s * 3] : [X - 6, 34];
    if (s > 0.3) { g.set(X - 2, y - 1, EYE); g.set(X + 1, y - 1, EYE); for (const k of [31.5, 35]) g.set(X - 0.4, at(k), EYE); } if (s > 0.8) { g.line(X - 1, y + 0.6, X - 4, y + 0.6, FISH); g.set(X - 1, y + 1.6, FISH); }
    if (s > 1.1 && melt < 0.6) { g.line(X + 5, at(33), X + 8, at(29), DARK); g.set(X + 8, at(31), DARK); }
    if (s > 1.4) { const drop = (1 - part(s, 1.4, 1.8)) * 4, top = y - 3 - drop; g.line(X - 5, top, X + 4, top, OUT); for (let i = 1; i < 6; i++) g.line(X - 3, top - i, X + 2, top - i, i === 1 ? SCARF : STONE); }
  }
  return paw;
}
/** A pose that antics.ts describes with numbers, with what belongs to it drawn on top. */
function special(g: Grid, f: Frame, c: Cheer): Extra { const p = c.me(f.time), lift = p.lift ?? 0; upright(g, f.time * 2, p); scarf(g, 26 + Math.round((p.x ?? 0) / 2), 26 - lift + Math.max(0, Math.round((p.y ?? 0) / 2)), p.tilt ?? 0); head(g, 26 + (p.x ?? 0), 16 - lift + (p.y ?? 0), p.eyes ?? 'open', p.mouth ?? 'smile', f.blink, p.tilt ?? 0); c.hold?.(g, f.time); return (e) => c.more(e, f.time, lookOf(f.wear)); }
/** What each returns is drawn after the outline: hearts, water and whiskers look better without one. */
const poses: Record<PetMood, (g: Grid, f: Frame) => Extra> = {
  // Resting
  idle(g, f) { if (g.grip === 'floor') { const p = manner(f.time); if (Object.keys(p).length) return special(g, f, { me: () => p, more: (e) => whiskers(e, 26 + (p.x ?? 0), 16 - (p.lift ?? 0) + (p.y ?? 0), Math.floor(f.time * 8) % 2) }); } const b = breath(f.time); upright(g, f.time); scarf(g, 26, 26 + b); head(g, 26, 16 + b, wave(f.time, 0.7) > 0.75 ? 'side' : 'open', 'smile', f.blink); return (e) => whiskers(e, 26, 16 + b); },
  sit(g, f) { const b = breath(f.time * 0.8); upright(g, f.time * 0.6, { l: [24, 41], r: [28, 41] }); g.oval(26, 42, 3.4, 2, SHELL); g.line(26, 41, 26, 43, SCARF2); scarf(g, 26, 26 + b); head(g, 26, 16 + b, 'open', 'small', f.blink); return (e) => whiskers(e, 26, 16 + b); },
  sleep(g, f) { const b = wave(f.time, 1.3) > 0 ? 1 : 0; g.line(12, 46, 5, 43, DARK, 6, 5); g.line(5, 43, 10, 38, DARK, 5, 3); g.oval(20, 42 - b, 13, 6.6 + b, FUR); g.oval(19, 47, 9, 2, CREAM); g.oval(14, 48, 3, 1.4, LIGHT); scarf(g, 32, 46); head(g, 34, 39, 'closed', 'small'); return (e) => { zed(e, f.time, 38, 24); /* A bubble at its nose grows and shrinks with its breath. */ const n = 0.8 + (wave(f.time, 1.3) + 1) * 1.1; e.oval(38 + n, 43, n, n, WATER); e.set(37 + n, 42, WHITE); }; },
  yawn(g, f) { const k = Math.min(1, Math.abs(wave(f.time, 1.6)) * 1.5), r = Math.round(k * 4); upright(g, f.time * 0.4, { l: [21, 38], r: [33, 27 - r] }); scarf(g, 26, 26); head(g, 26, 16, 'closed', k > 0.4 ? 'big' : 'small'); if (k > 0.4) g.oval(26, 23, 3, 3, OUT), g.oval(26, 25, 2, 0.8, TONGUE); return (e) => { if (k > 0.6) zed(e, 0, 43, 8); }; },
  groom(g, f) { const s = Math.round(wave(f.time, 8) * 2); upright(g, f.time * 0.5, { l: [20 + s, 23], r: [31, 25 - s] }); scarf(g, 26, 26); head(g, 26, 16, 'closed', 'tongue', false, s > 0 ? 1 : 0); g.oval(19 + s, 22, 2, 1.8, LIGHT); g.oval(33, 23 - s, 2, 1.8, LIGHT); return (e) => { if (s > 0) e.dots([[8, 10], [7, 11], [9, 11], [8, 12], [44, 13], [43, 14], [45, 14], [44, 15]], GOLD); }; },
  // Moving
  walk(g, f) { g.look = 2; const p = f.time * 9, bob = Math.abs(wave(f.time, 9)) > 0.6 ? 1 : 0; long(g, { spine: [[13, 41], [20, 40 - bob], [29, 40 - bob]], tail: [2, 39 + wave(f.time, 4.5) * 2], feet: steps(p, 3) }); band(g, 36, 29 - bob); head(g, 36, 29 - bob, 'side', 'smile', f.blink); return (e) => whiskers(e, 36, 29 - bob); },
  run(g, f) { g.look = 2;
    // Otters bound: the back arches, both front paws land, then both back paws catch up.
    const p = f.time * 15, k = Math.sin(p), hop = Math.max(0, Math.cos(p)) * 3, arch = k * 4; long(g, { spine: [[12 + arch * 0.6, 41 - hop], [21, 38 - arch - hop], [30 - arch * 0.4, 40 - hop]], thick: 10, tail: [2 + arch * 0.4, 36 + arch - hop], feet: [[11 + k * 6, 49 - hop], [14 + k * 6, 49 - hop], [32 - k * 6, 49 - hop], [35 - k * 6, 49 - hop]] }); band(g, 37, 28 - hop, 2 + k); head(g, 37, 28 - hop, 'happy', 'big');
    return (e) => { dust(e, f.time); for (const y of [22, 29, 35]) e.line(1, y, 5 + ((f.time * 40 + y) % 5), y, FOAM); };
  },
  crawl(g, f) { g.look = 2; const w = wave(f.time, 5), p = f.time * 5; long(g, { spine: [[12, 45 - w], [20, 45 + w], [29, 45 - w * 0.6]], thick: 9, tail: [1, 46 + w * 2], feet: steps(p, 4, 49, 1) }); g.line(31, 46, 40 + w * 3, 49, FUR, 4, 3.4); band(g, 37, 37); head(g, 37, 40, 'side', 'small', f.blink); return (e) => whiskers(e, 37, 40); },
  climb(g, f) { g.look = 2; const p = f.time * 6; long(g, { spine: [[11, 43], [19, 42], [28, 43]], thick: 10, tail: [1, 45 + wave(f.time, 3) * 2], feet: steps(p, 4, 49, 2) }); band(g, 37, 34); head(g, 37, 34, 'up', 'smile', f.blink); return (e) => whiskers(e, 37, 34); },
  jump(g, f) { g.look = 2; const k = wave(f.time, 12); long(g, { spine: [[12, 40], [20, 35], [29, 31]], thick: 10, tail: [2, 46 + k], feet: [[6, 47], [10, 48], [39, 34 + k], [36, 38 + k]] }); band(g, 36, 20, 2 + k); head(g, 36, 20, 'happy', 'big'); return (e) => { whiskers(e, 36, 20); e.dots([[4, 32], [3, 36], [8, 30]], FOAM); }; },
  slide(g, f) { g.look = 2; const k = wave(f.time, 10) * 0.6; long(g, { spine: [[12, 45], [21, 45], [30, 45]], thick: 9, tail: [1, 41 + k * 2], feet: [[7, 48], [], [22, 47], []].map((x) => (x.length ? x : undefined)) as Point[] }); band(g, 38, 36, 2); head(g, 38, 39, 'happy', 'big'); return (e) => { for (let i = 0; i < 7; i++) { const q = (f.time * 2.4 + i / 7) % 1; e.set(36 - q * 34, 50 - Math.sin(q * 3.1) * (4 + (i % 3) * 2), i % 2 ? WATER : FOAM); } for (const y of [28, 34]) e.line(3, y, 9 + ((f.time * 40 + y) % 6), y, FOAM); }; },
  swing(g, f) { const k = Math.round(wave(f.time, 2.6) * 3); g.line(26, 46, 27 - k, 51, DARK, 4, 3); g.oval(26, 33, 7, 8, FUR); g.oval(26, 41, 7.6, 6.6, FUR); g.oval(26, 34, 4.6, 7, CREAM); g.oval(26, 41, 5, 5, CREAM); g.line(22, 45, 18 - k, 49, FUR, 4); g.line(30, 45, 34 - k, 49, FUR, 4); for (const s of [-1, 1]) { g.line(26 + s * 6, 32, 26 + s * 16, 22, DARK, 4); g.line(26 + s * 16, 22, 26 + s * 3, 4, DARK, 4); g.oval(26 + s * 3, 3, 2, 1.8, LIGHT); } scarf(g, 26, 29, -k); head(g, 26, 20, 'happy', 'big'); },
  drag(g, f) { const s = wave(f.time, 8) * 2; g.line(26, 43, 28 + s, 51, DARK, 5, 3); g.oval(26, 32, 6.6, 7, FUR); g.oval(26, 39, 7, 7, FUR); g.oval(26, 35, 4.4, 8, CREAM); g.line(22, 44, 20 + s, 50, FUR, 4); g.line(30, 44, 32 + s, 50, FUR, 4); g.line(20, 30, 13, 34 + s, DARK, 4); g.line(32, 30, 39, 34 - s, DARK, 4); g.oval(13, 34 + s, 1.5, 1.4, LIGHT); g.oval(39, 34 - s, 1.5, 1.4, LIGHT); scarf(g, 26, 26, 1); head(g, 26, 16, 'wide', 'open'); return (e) => whiskers(e, 26, 16, 1); },
  fall(g, f) { const s = wave(f.time, 18); g.line(26, 42, 34, 48 + s, DARK, 5, 3); g.oval(26, 36, 8, 8, FUR); g.oval(26, 37, 5, 6, CREAM); g.line(19, 32, 9, 24 + s * 2, DARK, 4); g.line(33, 32, 43, 24 - s * 2, DARK, 4); g.line(21, 43, 15, 48, FUR, 4); g.line(31, 43, 37, 48, FUR, 4); scarf(g, 26, 27, -2); head(g, 26, 18, 'wide', 'big'); return (e) => { for (const x of [6, 26, 46]) e.line(x, 1, x, 5, FOAM); }; },
  // Playing
  roll(g, f) { g.oval(26, 38, 12, 11, FUR); g.oval(26, 42, 7, 5, CREAM); g.line(36, 42, 30, 48, DARK, 5, 3); scarf(g, 26, 39); head(g, 26, 30, 'happy', 'big'); g.oval(19, 44, 2.4, 1.8, LIGHT); g.oval(33, 44, 2.4, 1.8, LIGHT); g.turn((Math.floor(f.time * 9) % 8) * (Math.PI / 4)); },
  juggle(g, f) { const s = wave(f.time, 7); upright(g, f.time, { l: [17, 33 - s * 2], r: [35, 33 + s * 2] }); scarf(g, 26, 26); head(g, 26, 17, 'up', 'tongue'); return (e) => { for (let i = 0; i < 3; i++) { const q = (f.time * 0.9 + i / 3) % 1, x = 11 + q * 30, y = 28 - Math.sin(q * Math.PI) * 25; e.oval(x, y, 1.8, 1.6, STONE); e.set(x - 1, y - 1, WHITE); } }; },
  eat(g, f) { const c = wave(f.time, 9) > 0; upright(g, f.time * 0.6, { l: [21, 27], r: [31, 27] }); scarf(g, 26, 30); head(g, 26, 16, 'happy', c ? 'open' : 'small'); g.oval(25, 26, 5.6, 2, FISH); g.dots([[31, 24], [32, 23], [31, 25], [32, 25], [32, 27], [31, 27], [32, 28], [33, 23], [33, 28]], FISH); g.dots([[21, 25]], EYE); g.oval(21, 28, 1.6, 1.3, LIGHT); g.oval(30, 28, 1.6, 1.3, LIGHT); return (e) => { if (c) e.dots([[14, 27], [38, 25], [36, 30]], FISH); }; },
  dance(g, f) { const s = wave(f.time, 6), up = s > 0, hop = Math.round(Math.abs(s) * 2); upright(g, f.time * 3, { l: up ? [13, 21] : [16, 37], r: up ? [36, 37] : [39, 21], lift: hop, kick: s * 3 }); scarf(g, 26, 26 - hop, Math.round(s * 2)); head(g, 26 + Math.round(s * 1.6), 16 - hop, 'happy', 'smile', false, Math.round(s)); return (e) => { const n = (x: number, y: number) => { e.oval(x, y, 1.2, 0.9, KELP); const d = e.flip ? -1 : 1; e.line(x + d, y, x + d, y - 5, KELP); e.set(x + 2 * d, y - 4, KELP); }; n(5, 14 - Math.round(s * 2)); n(45, 11 + Math.round(s * 2)); }; },
  swim(g, f) { g.look = 1;
    // Floating on its back with a shell on its tummy, as sea otters do.
    const b = Math.round(wave(f.time, 2)); g.line(41, 42 + b, 48, 37 + b, FUR, 5, 3); g.oval(48, 36 + b, 2, 2, LIGHT); g.oval(33, 43 + b, 13, 5, FUR); g.oval(33, 41 + b, 9, 3, CREAM); g.oval(33, 37 + b, 3, 2, SHELL); g.line(33, 36 + b, 33, 38 + b, SCARF2); g.line(26, 40 + b, 30, 38 + b, DARK, 3); g.line(40, 41 + b, 36, 38 + b, DARK, 3); head(g, 16, 34 + b, f.blink ? 'closed' : 'happy', 'smile');
    return (e) => { for (let x = 0; x < SIZE; x++) { const y = 45 + Math.round(Math.sin(x * 0.5 + f.time * 3) * 0.9), edge = Math.abs(x - 26) > 23 ? 2 : 0; for (let k = y + edge; k < SIZE - edge; k++) e.set(x, k, k === y + edge ? FOAM : WATER); } };
  },
  // Feelings
  happy(g, f) { const hop = Math.abs(Math.round(wave(f.time, 7) * 3)); upright(g, f.time * 3, { l: [13, 27], r: [39, 27], lift: hop }); scarf(g, 26, 26 - hop); head(g, 26, 16 - hop, 'happy', 'big'); return (e) => whiskers(e, 26, 16 - hop); },
  love(g, f) { const b = breath(f.time); upright(g, f.time * 2, { l: [22, 28], r: [30, 28] }); scarf(g, 26, 26 + b); head(g, 26, 16 + b, f.time % 3.2 < 1.7 ? 'heart' : 'happy', 'smile', false, 1); return (e) => { whiskers(e, 26, 16 + b); for (let i = 0; i < 3; i++) { const q = (f.time * 0.5 + i / 3) % 1; heart(e, [6, 45, 40][i]! + Math.round(Math.sin(q * 9) * 1.5), Math.round(24 - q * 21)); } }; },
  giggle(g, f) { const s = Math.round(wave(f.time, 22)); upright(g, f.time * 4, { l: [22 + s, 38], r: [30 + s, 38], kick: s * 2 }); scarf(g, 26, 26); head(g, 26 + s, 17, 'happy', 'big', false, s); return (e) => { e.dots([[7, 9], [9, 11], [8, 5], [44, 9], [42, 11], [43, 5]], GOLD, s, 0); e.dots([[15 + s, 19], [36 + s, 19]], WATER); }; },
  wave(g, f) { const s = Math.round(wave(f.time, 9) * 3); upright(g, f.time * 2, { r: [40 + s, 17] }); scarf(g, 26, 26); head(g, 25, 16, 'open', 'big', f.blink); g.oval(40 + s, 16, 2.4, 2.2, LIGHT); return (e) => { e.line(46, 11, 48, 9, KELP); e.line(47, 16, 49, 16, KELP); }; },
  curious(g, f) { const l = Math.round(wave(f.time, 1.8) * 2); upright(g, f.time, { l: [21, 36], r: [31, 36], lift: 1 }); scarf(g, 26, 25); head(g, 27 + l, 15, l < 0 ? 'open' : 'side', 'small', f.blink, l > 0 ? 2 : -2); return (e) => { whiskers(e, 27 + l, 15, wave(f.time, 14) > 0 ? 1 : 0); e.sign([[46, 3], [47, 3], [48, 4], [47, 5], [47, 6], [47, 8]], KELP, 47); }; },
  grumpy(g, f) { const p = wave(f.time, 5) > 0.6 ? 1 : 0; upright(g, f.time * 0.4, { l: [29, 35], r: [23, 34], kick: p * 2 }); scarf(g, 26, 26); head(g, 26, 16, 'cross', 'frown'); return (e) => { const q = (f.time * 1.4) % 1; for (const s of [-1, 1]) e.oval(26 + s * (15 + q * 6), 9 - q * 5, 1.6 * (1 - q) + 0.4, 1.2 * (1 - q) + 0.3, FOAM); }; },
  dizzy(g, f) { const s = Math.round(wave(f.time, 4) * 2); upright(g, f.time, { l: [18, 41], r: [34, 41] }); scarf(g, 26 + s, 27); head(g, 26 + s, 18, 'dizzy', 'wavy', false, s); return (e) => { for (let i = 0; i < 4; i++) { const a = f.time * 5 + (i * Math.PI) / 2, x = 26 + s + Math.cos(a) * 14, y = 6 + Math.sin(a) * 3; e.dots([[x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]], GOLD); } }; },
  confused(g, f) { upright(g, f.time * 0.5, { r: [37, 22] }); scarf(g, 26, 26); head(g, 25, 17, 'open', 'wavy', f.blink, 2); g.oval(37, 21, 1.8, 1.8, LIGHT); return (e) => e.sign([[43, 2], [44, 1], [45, 1], [46, 2], [46, 3], [45, 4], [44, 5], [44, 6], [44, 8]], SCARF, 44.5, Math.round(wave(f.time, 3)) + 1); },
  // Helping
  listen(g, f) { const b = breath(f.time); upright(g, f.time, { r: [40, 19] }); scarf(g, 26, 26 + b); head(g, 25, 16 + b, 'wide', 'small', f.blink, 1); g.oval(40, 18, 2, 2.4, LIGHT); return (e) => { const n = Math.floor(f.time * 3) % 3; for (let i = 0; i <= n; i++) e.line(44 + i * 2, 11 - i, 44 + i * 2, 13 + i, KELP); }; },
  think(g, f) { upright(g, f.time * 0.5, { r: [30, 28] }); scarf(g, 26, 26); head(g, 26, 16, 'up', 'small', f.blink); g.oval(31, 26, 2.2, 1.6, LIGHT); return (e) => { const n = Math.floor(f.time * 2.5) % 4; for (let i = 0; i < n; i++) e.oval(38 + i * 4, 6 - (i === 1 ? 1 : 0), 1, 1, KELP); }; },
  talk(g, f) { const s = wave(f.time, 5), y = 16 - (f.mouth > 0.5 ? 1 : 0); upright(g, f.time, { l: [16, 36 - Math.max(0, s) * 4], r: [36, 32 + s * 3] }); scarf(g, 26, 26); head(g, 26, y, 'open', f.mouth > 0.45 ? 'big' : f.mouth > 0.12 ? 'open' : 'smile', f.blink); return (e) => whiskers(e, 26, y); },
  celebrate(g, f) { if (g.grip === 'floor') return special(g, f, cheerOf(f.thing)); const hop = Math.abs(Math.round(wave(f.time, 6) * 5)); upright(g, f.time * 3, { l: [12, 19], r: [40, 19], lift: hop }); scarf(g, 26, 27 - hop); head(g, 26, 17 - hop, 'happy', 'big'); return (e) => { for (let i = 0; i < 18; i++) { const x = (i * 17 + 3) % SIZE, y = (i * 23 + f.time * 22) % 44; if (!e.get(x, Math.round(y))) { const c = [GOLD, SCARF, WATER, KELP][i % 4]!; e.set(x, y, c); e.set(x + 1, y, c); } } }; },
  /** The habit of its look. `thing` says which. */
  season(g, f) { return special(g, f, HABITS[(f.thing ?? 'winter') as Look] ?? HABITS.winter); },
  encourage(g, f) { const p = Math.round(Math.abs(wave(f.time, 5)) * 3); upright(g, f.time, { r: [40, 24 - p] }); scarf(g, 26, 26); head(g, 25, 16, 'happy', 'big'); g.oval(40, 23 - p, 2.2, 2.2, LIGHT); return (e) => e.dots([[45, 15 - p], [47, 18 - p], [43, 12 - p], [46, 14 - p]], GOLD); },
  alert(g, f) { const x = 41 + wave(f.time, 12); upright(g, f.time * 2, { r: [39, 27] }); scarf(g, 26, 26); head(g, 24, 16, 'wide', 'open', f.blink); g.oval(x, 20, 3.4, 3.6, GOLD); g.line(x - 4, 24, x + 4, 24, GOLD); g.set(x, 26, SCARF2); g.set(x, 16, GOLD); return (e) => e.dots([[47, 13], [48, 12], [36, 13], [35, 12]], SCARF); },
  drink(g, f) { const tip = wave(f.time, 1.6) > -0.2, y = tip ? 26 : 33; upright(g, f.time * 0.5, { l: [22, y + 3], r: [30, y + 3] }); scarf(g, 26, 26); head(g, 26, tip ? 15 : 16, tip ? 'happy' : 'open', 'small', f.blink); g.line(23, y - 3, 23, y + 4, FOAM, 3); g.line(29, y - 3, 29, y + 4, FOAM, 3); g.oval(26, y + 1, 3.4, 4.2, WATER); g.line(23, y - 3, 29, y - 3, WHITE); g.oval(21, y + 3, 1.6, 1.4, LIGHT); g.oval(31, y + 3, 1.6, 1.4, LIGHT); return (e) => { const q = (f.time * 0.8) % 1; if (!tip) e.dots([[40, 24 - q * 8], [41, 25 - q * 8], [40, 25 - q * 8], [39, 25 - q * 8], [40, 26 - q * 8]], WATER); }; },
  stretch(g, f) { const s = Math.round(wave(f.time, 1.7) * 4), up = Math.round(Math.abs(wave(f.time, 1.7)) * 2); upright(g, f.time * 0.6, { l: [15 + s, 12 - up], r: [37 + s, 12 - up], lift: 1 }); scarf(g, 26, 25, Math.round(s / 2)); head(g, 26 + Math.round(s / 2), 16, 'happy', 'small', false, Math.round(s / 2)); g.oval(15 + s, 11 - up, 2, 1.8, LIGHT); g.oval(37 + s, 11 - up, 2, 1.8, LIGHT); return (e) => e.dots([[7, 20], [6, 22], [45, 20], [46, 22]], GOLD); },
  // Here `mouth` carries how full its lungs are, so its tummy grows and shrinks with the guide.
  breathe(g, f) { const b = Math.max(0, Math.min(1, f.mouth)), up = Math.round(b * 2); upright(g, f.time * 0.3, { l: [20, 40], r: [32, 40] }); g.oval(26, 39 - b, 8.4 + b * 3.4, 8 + b * 2, FUR); g.oval(26, 39 - b, 5.6 + b * 3.2, 6.4 + b * 2, CREAM); g.oval(21 - b, 41, 2, 1.6, LIGHT); g.oval(31 + b, 41, 2, 1.6, LIGHT); scarf(g, 26, 26 - up); head(g, 26, 16 - up, 'closed', b > 0.02 && b < 0.98 ? 'small' : 'smile'); return (e) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + f.time * 0.3, r = 19 + b * 5; e.set(26 + Math.cos(a) * r, 25 + Math.sin(a) * r, i % 2 ? WATER : FOAM); } }; },
  work(g, f) { const s = wave(f.time, 13) > 0 ? 1 : 0; upright(g, f.time * 0.5, { l: [20, 37 - s], r: [32, 36 + s] }); scarf(g, 26, 26); head(g, 26, 17, wave(f.time, 0.6) > 0.7 ? 'open' : 'down', 'small', f.blink); for (let y = 36; y < 45; y++) g.line(18, y, 34, y, STONE); g.line(16, 45, 36, 45, FOAM); g.line(16, 46, 36, 46, STONE); g.oval(26, 40, 1.4, 1.2, GOLD); g.oval(17, 44 - s, 1.6, 1.3, LIGHT); g.oval(35, 43 + s, 1.6, 1.3, LIGHT); return (e) => whiskers(e, 26, 17); },
  // Everyday things, the same ones people do.
  /** A film, with 3D glasses and popcorn. The screen is where you are. */
  watch(g, f) {
    const q = (f.time * 0.45) % 1, up = q < 0.5 ? Math.sin(q * 2 * Math.PI) : 0, py = Math.round(35 - up * 11), px = Math.round(34 - up * 4); upright(g, f.time * 0.4, { l: [18, 41], r: [px, py] }); scarf(g, 26, 26);
    for (let y = 37; y < 46; y++) { const w = 5 - (y - 37) * 0.15; for (let x = Math.ceil(24 - w); x <= 24 + w; x++) g.set(x, y, Math.floor((x - 18) / 2) % 2 ? WHITE : SCARF); } for (const [x, y] of [[20, 36], [23, 35], [26, 36], [28, 36], [22, 34], [25, 34]] as const) g.oval(x, y, 1.5, 1.3, (x + y) % 3 ? WHITE : GOLD); g.oval(18, 41, 1.8, 1.7, LIGHT);
    head(g, 26, 17, 'open', up > 0.6 ? 'open' : 'smile', false); for (let y = 13; y < 18; y++) { g.line(16, y, 24, y, y === 13 || y === 17 ? WHITE : SCARF); g.line(28, y, 36, y, y === 13 || y === 17 ? WHITE : WATER); } g.line(24, 14, 28, 14, WHITE); for (const x of [16, 24, 28, 36]) g.line(x, 13, x, 17, WHITE); g.oval(px, py, 1.9, 1.7, LIGHT); if (up > 0.1) g.set(px, py - 2, WHITE);
    return (e) => { const n = (f.time * 0.9) % 1; e.set(30 + n * 9, 32 - Math.sin(n * Math.PI) * 6 + n * 14, WHITE); };
  },
  /** Headphones on, eyes closed, nodding along. */
  music(g, f) {
    const s = wave(f.time, 5), b = s > 0 ? 1 : 0; upright(g, f.time * 1.5, { l: [17, 36 - b], r: [35, 35 + b], kick: b }); scarf(g, 26, 26 + b); head(g, 26, 16 + b, 'closed', 'smile', false, Math.round(wave(f.time, 2.5) * 1.4));
    const y = 16 + b; for (const [x1, y1, x2, y2] of [[13, 13, 15, 7], [15, 7, 20, 3], [20, 3, 32, 3], [32, 3, 37, 7], [37, 7, 39, 13]] as const) g.line(x1, y1 + b, x2, y2 + b, STONE, 2); for (const x of [13, 39]) { g.oval(x, y, 2.6, 4, SCARF); g.oval(x, y - 1, 1.2, 1.6, SCARF2); }
    return (e) => { for (let i = 0; i < 2; i++) { const q = (f.time * 0.4 + i / 2) % 1, d = e.flip ? -1 : 1, x = 45 + Math.sin(q * 7) * 2, ny = 22 - q * 17, c = i ? WATER : GOLD; e.oval(x, ny, 1.2, 0.9, c); e.line(x + d, ny, x + d, ny - 4, c); e.set(x + 2 * d, ny - 4, c); } };
  },
  /** Scrolling. Now and then it likes something. */
  phone(g, f) {
    const s = f.time % 1.6 < 0.4 ? 1 : 0; upright(g, f.time * 0.4, { l: [21, 38], r: [32, 37 - s * 2] }); scarf(g, 26, 26); for (let y = 31; y < 43; y++) g.line(23, y, 29, y, STONE); g.line(23, 31, 29, 31, FOAM); g.oval(26, 34, 1, 1, GOLD); g.oval(22, 39, 1.7, 1.6, LIGHT); g.oval(31, 37 - s * 2, 1.7, 1.6, LIGHT); head(g, 26, 17, 'down', f.time % 6 > 4.4 ? 'open' : 'small', f.blink);
    return (e) => { whiskers(e, 26, 17); const q = (f.time % 6) - 4.4; if (q > 0) heart(e, 38 + Math.round(q * 2), Math.round(30 - q * 11), SCARF); };
  },
  /** Its own little notebook, on its lap. */
  write(g, f) {
    const q = (f.time * 0.5) % 1, x = Math.round(23 + q * 7), y = 37 + (Math.floor(f.time * 0.5) % 3) * 2 + (wave(f.time, 16) > 0 ? 1 : 0); upright(g, f.time * 0.4, { l: [17, 41], r: [36, 36] }); scarf(g, 26, 26); for (let r = 35; r < 45; r++) g.line(18, r, 33, r, WHITE); g.line(18, 45, 33, 45, KELP); for (let r = 35; r < 45; r += 2) g.set(18, r, STONE);
    for (let i = 0; i < Math.floor(f.time * 0.5) % 3; i++) g.line(21, 38 + i * 2, 30 - i, 38 + i * 2, STONE); g.line(21, 38 + (Math.floor(f.time * 0.5) % 3) * 2, x, 38 + (Math.floor(f.time * 0.5) % 3) * 2, STONE); g.line(x, y, x + 6, y - 7, GOLD, 1.8); g.set(x, y, EYE); g.oval(17, 41, 1.7, 1.6, LIGHT); g.oval(x + 5, y - 4, 2, 1.8, LIGHT); head(g, 26, 17, q > 0.9 ? 'up' : 'down', 'small', f.blink);
    return (e) => whiskers(e, 26, 17);
  },
  /** A small game in both paws. It leans into every turn. */
  game(g, f) {
    const s = Math.round(wave(f.time, 2.6) * 2), k = wave(f.time, 15) > 0 ? 1 : 0; upright(g, f.time * 0.8, { l: [18, 38 - s], r: [34, 38 + s] }); scarf(g, 26, 26); for (let y = 0; y < 8; y++) g.line(18, 34 + y - s, 34, 34 + y + s, WATER); for (let y = 1; y < 6; y++) g.line(22, 35 + y - s / 2, 30, 35 + y + s / 2, EYE); g.set(20, 37 - s, WHITE); g.set(20, 39 - s, WHITE); g.set(32, 38 + s, k ? GOLD : SCARF); g.set(24 + (Math.floor(f.time * 5) % 5), 38, KELP); g.oval(17, 39 - s, 1.9, 1.8, LIGHT); g.oval(35, 39 + s + k, 1.9, 1.8, LIGHT);
    head(g, 26 + Math.round(s / 2), 17, f.time % 5 > 4 ? 'happy' : 'down', f.time % 5 > 4 ? 'big' : 'small', false, s); return (e) => { if (f.time % 5 > 4) e.dots([[43, 14], [45, 11], [47, 15], [8, 13], [6, 10]], GOLD); };
  },
  proud(g, f) { const b = breath(f.time); upright(g, f.time, { l: [17, 37], r: [35, 37], lift: b }); const chest = g.grip !== 'wall'; if (chest) g.oval(26, 32 - b, 6, 6, CREAM); scarf(g, 26, 25 - b); if (chest) { g.oval(26, 34 - b, 2.4, 2.4, GOLD); g.set(25, 33 - b, WHITE); } head(g, 26, 14 - b, 'closed', 'smile'); return (e) => { whiskers(e, 26, 14 - b); const s = Math.floor(f.time * 3) % 2; e.dots([[43, 8], [42, 9], [44, 9], [43, 10], [8, 13], [7, 14], [9, 14], [8, 15]], GOLD, 0, s); }; },
  shy(g, f) { const s = Math.round(wave(f.time, 2.2)); upright(g, f.time * 0.8, { l: [18, 23], r: [34, 23] }); scarf(g, 26, 27); const peep = f.time % 3.4 > 2.1; head(g, 26 + s, 17, peep ? 'puppy' : 'closed', 'smile', false, s); for (const k of [-1, 1]) { g.oval(26 + s + k * 9, 21, 2.4, 1.5, PINK); g.oval(26 + k * 11, 24, 2.2, 2, LIGHT); } return (e) => heart(e, 45, 8 + s, PINK); },
  surprised(g, f) { const k = Math.abs(wave(f.time, 9)) > 0.5 ? 1 : 0; upright(g, f.time * 3, { l: [12, 24 - k], r: [40, 24 - k], lift: 2 + k }); scarf(g, 26, 24 - k); head(g, 26, 14 - k, 'wide', 'big'); return (e) => { for (const x of [21, 26, 31]) e.line(x, 0, x + (x - 26) * 0.2, 2 - k, GOLD); for (const s of [-1, 1]) e.line(26 + s * 20, 9 - k, 26 + s * 23, 7 - k, GOLD); }; },
  excited(g, f) { const hop = Math.abs(Math.round(wave(f.time, 11) * 4)), s = Math.round(wave(f.time, 11) * 2); upright(g, f.time * 5, { l: [14, 23 + s], r: [38, 23 - s], lift: hop, kick: s }); scarf(g, 26, 26 - hop, s); head(g, 26, 16 - hop, 'star', 'big', false, s > 0 ? 1 : -1); return (e) => { const n = Math.floor(f.time * 6) % 3; [[6, 8], [46, 6], [47, 24]].forEach(([x, y], i) => { const r = i === n ? 2 : 1; e.line(x! - r, y!, x! + r, y!, GOLD); e.line(x!, y! - r, x!, y! + r, GOLD); }); }; },
  sad(g, f) { const b = breath(f.time * 0.6), q = (f.time * 0.5) % 1; upright(g, f.time * 0.3, { l: [22, 42], r: [30, 42] }); scarf(g, 26, 28 + b); head(g, 26, 19 + b, f.time % 4 < 2.9 ? 'puppy' : 'closed', 'frown', false, 1); return (e) => { const x = g.look === -2 ? 16 : 36; e.dots([[x, 23 + b + q * 14], [x, 24 + b + q * 14], [x - 1, 25 + b + q * 14], [x, 25 + b + q * 14], [x + 1, 25 + b + q * 14]], WATER); }; },
  bored(g, f) { const s = wave(f.time, 5) > 0 ? 1 : 0; upright(g, f.time * 0.4, { l: [18, 28], r: [33, 40 - s] }); scarf(g, 26, 28); head(g, 25, 19, 'sleepy', 'small', false, -2); g.oval(17, 26, 2.4, 2, LIGHT); return (e) => { const q = (f.time * 0.4) % 1; e.oval(41 + q * 5, 26 - q * 3, 1.8 * (1 - q) + 0.4, 1.3 * (1 - q) + 0.3, FOAM); }; },
  hug(g, f) { const b = breath(f.time), s = Math.round(wave(f.time, 2)); upright(g, f.time, { l: [19, 36], r: [33, 36] }); scarf(g, 26, 26 + b); for (const k of [-1, 1]) g.oval(26 + k * 3, 34, 4, 3.4, SCARF); for (let i = 0; i < 7; i++) g.line(26 - 6 + i, 35 + i, 26 + 6 - i, 35 + i, SCARF); g.set(23, 33, WHITE); g.oval(20, 37, 2.2, 1.9, LIGHT); g.oval(32, 37, 2.2, 1.9, LIGHT); head(g, 26 + s, 17 + b, 'closed', 'smile', false, s); return (e) => { const q = (f.time * 0.5) % 1; heart(e, 44, Math.round(20 - q * 16), PINK); }; },
  cool(g, f) { const s = Math.round(wave(f.time, 3)); upright(g, f.time * 2, { l: [20, 38], r: [38, 26 + s] }); scarf(g, 26, 26); head(g, 26, 16 + (s > 0 ? 1 : 0), 'open', 'smile', false, s); const y = 15 + (s > 0 ? 1 : 0); for (const k of [-1, 1]) for (let i = -1; i <= 2; i++) g.line(26 + k * 6.6 - 4, y + i, 26 + k * 6.6 + 4, y + i, EYE); g.line(15, y - 1, 37, y - 1, EYE); const gleam = Math.floor(f.time * 4) % 9; g.dots([[17 + gleam, y], [18 + gleam, y]], WHITE); g.oval(38, 25 + s, 2, 1.8, LIGHT); },
  sing(g, f) { const s = wave(f.time, 4), o = wave(f.time, 7) > 0; upright(g, f.time * 2, { l: [23, 29], r: [38, 28 - s * 3] }); scarf(g, 26, 27); head(g, 26 + Math.round(s), 16, 'closed', o ? 'big' : 'open', false, Math.round(s)); g.line(23, 27, 22, 32, STONE, 2); g.oval(23.4, 25.6, 1.8, 1.8, EYE); g.oval(23, 30, 1.6, 1.4, LIGHT); return (e) => { for (let i = 0; i < 2; i++) { const q = (f.time * 0.45 + i / 2) % 1, x = 42 + Math.sin(q * 8) * 3, y = 18 - q * 14; e.oval(x, y, 1.2, 0.9, i ? SCARF : KELP); const d = e.flip ? -1 : 1; e.line(x + d, y, x + d, y - 4, i ? SCARF : KELP); } }; },
  // The otter reads, so you see the cover, and the edge of the pages above it.
  read(g, f) { const turn = (f.time * 0.35) % 1, k = turn > 0.85 ? Math.round((turn - 0.85) * 60) : 0; upright(g, f.time * 0.4, { l: [18, 40], r: [34, 40] }); scarf(g, 26, 26); g.line(18, 34, 25, 35, WHITE, 2); g.line(34, 34, 27, 35, WHITE, 2); if (k) g.line(26, 35, 34 - k, 30 + Math.abs(k - 4) * 0.5, WHITE, 1.6); for (const s of [-1, 1]) for (let y = 35; y < 44; y++) g.line(26 + s, y + 1, 26 + s * 8, y, KELP); g.line(26, 36, 26, 45, OUT); g.line(20, 38, 23, 39, GOLD); g.line(20, 40, 22, 41, GOLD); g.oval(17, 40, 1.7, 1.6, LIGHT); g.oval(35, 40, 1.7, 1.6, LIGHT); head(g, 26, 17, 'down', 'small', f.blink); },
  relieved(g, f) { const q = (f.time * 0.45) % 1, b = Math.round((1 - q) * 2); upright(g, f.time * 0.7, { l: [20, 40], r: [31, 31] }); scarf(g, 26, 27 - b); head(g, 26, 17 - b, 'closed', q < 0.6 ? 'open' : 'smile'); g.oval(31, 31, 1.8, 1.6, LIGHT); return (e) => { if (q < 0.7) e.oval(39 + q * 10, 23 - b - q * 3, 0.6 + q * 2.4, 0.5 + q * 1.8, FOAM); }; },
  // Only its head and paws show, as if it came up from behind the edge. Turned with the edge, so it peeks in from any side.
  peek(g, f) { const k = Math.min(1, Math.max(0, 0.75 + wave(f.time, 1.3))), y = 54 - Math.round(k * 12); head(g, 26, y, wave(f.time, 0.9) > 0 ? 'side' : 'wide', 'small', f.blink); for (const s of [-1, 1]) { g.oval(26 + s * 15, 50, 2.8, 2, DARK); g.oval(26 + s * 15, 50.4, 1.6, 1, LIGHT); } },
  hang(g, f) { const s = Math.round(wave(f.time, 1.6) * 2); g.grip = 'top'; upright(g, f.time); scarf(g, 26, 27, s); head(g, 26, 17, wave(f.time, 0.8) > 0.4 ? 'side' : 'open', 'smile', f.blink); return (e) => whiskers(e, 26, 17); },
  // The ball is a thing of its own (features/pet/ball.ts). Time starts at each kick, so the foot moves when the ball does, and the eyes follow it.
  ball(g, f) { const t = f.time % 1.2, foot = Math.round(Math.max(0, 1 - Math.abs(t - 0.06) / 0.16) * 8), high = t > 0.12 && t < 0.42; g.look = 1; upright(g, f.time * 2, { l: [15, 32 - foot * 0.5], r: [36, 34 - foot * 0.6] }); if (foot) { g.line(30, 44, 34 + foot * 0.8, 47 - foot * 0.5, FUR, 6, 4.4); g.oval(35 + foot * 0.8, 46 - foot * 0.5, 2, 2.6, DARK); g.oval(32.6, 48.4, 4, 1.2, foot > 3 ? FUR : DARK); } scarf(g, 26, 26, foot ? -1 : 1); head(g, 27, 16 + (high ? 0 : 1), high ? 'side' : 'down', foot > 3 ? 'big' : high ? 'smile' : 'tongue', f.blink); return (e) => { if (foot > 3) e.dots([[47, 38], [49, 41], [48, 35]], FOAM); }; },
  // The three moments of a ball game: about to jump, reaching for it, and having it. The ball itself is a window of its own.
  ready(g, f) { const s = Math.round(wave(f.time, 13) * 1.5), low = 2; g.look = 1; upright(g, f.time * 4, { l: [17, 40], r: [36, 38], lift: -low + 1, kick: s }); scarf(g, 26 + s, 28); head(g, 27 + s, 18 + low, 'open', wave(f.time, 5) > 0 ? 'tongue' : 'smile', f.blink, s); return (e) => { if (wave(f.time, 13) > 0) e.dots([[6, 42], [5, 45], [47, 36]], FOAM); }; },
  reach(g, f) { const s = Math.round(wave(f.time, 11) * 2); upright(g, f.time * 4, { l: [9, 22], r: [43, 22], lift: 1, kick: s }); for (const [x, y, k] of [[9, 7 + s, 1], [43, 7 - s, -1]] as const) { g.line(x, 21, x + k, y, DARK, 4, 3.4); g.oval(x + k, y, 2, 1.8, LIGHT); } scarf(g, 26, 26); head(g, 26, 18, 'up', 'big'); },
  hold(g, f) { const b = breath(f.time), s = Math.round(wave(f.time, 4)); upright(g, f.time * 3, { l: [19, 36], r: [33, 36] }); scarf(g, 26, 26 + b); head(g, 26 + s, 16 + b, 'happy', 'big', false, s); return (e) => { const n = Math.floor(f.time * 4) % 2; for (const [x, y] of [[6, 12], [46, 10]] as const) { const r = n ? 2 : 1; e.line(x - r, y, x + r, y, GOLD); e.line(x, y - r, x, y + r, GOLD); } }; },
  snow(g, f) {
    const t = Math.min(f.time, SNOW.end), move = aside(t), s = wave(f.time, 7), busy = t > 0.8 && t < SNOW.admire, melting = t >= SNOW.melt + 0.4 && t < SNOW.away, glad = t >= SNOW.admire && !melting && t < SNOW.away, laugh = melting && t > SNOW.melt + 2, hop = glad ? Math.abs(Math.round(wave(f.time, 7) * 3)) : 0;
    const [x, y] = snowman(new Grid(), t), paw: Point = [Math.min(46, x + move + 0.5), y + (t < SNOW.body ? s : 0)]; if (move > 4) g.look = 1; const shake = laugh ? Math.round(wave(f.time, 22)) : 0;
    upright(g, f.time * (glad ? 3 : 1), busy ? { l: [Math.min(38, paw[0] - 5), Math.min(40, paw[1] + 3)], r: paw } : glad ? { l: [13, 27], r: [39, 27], lift: hop } : melting ? (laugh ? { l: [22 + shake, 38], r: [30 + shake, 38] } : { l: [15, 28], r: [37, 28] }) : {});
    scarf(g, 26, 26 - hop); head(g, 26 + shake, 16 - hop + (busy && t < SNOW.body ? 1 : 0), glad || laugh ? 'happy' : melting ? 'wide' : busy ? (t < SNOW.body ? 'down' : 'side') : 'open', glad || laugh ? 'big' : melting ? 'open' : busy && t < SNOW.body ? 'tongue' : 'smile', f.blink); g.shift(move); snowman(g, t);
    return (e) => { const n = Math.round(9 * Math.min(part(t, 0, 1.5), 1 - part(t, SNOW.melt, SNOW.end - 0.5))); for (let i = 0; i < n; i++) { const q = (f.time * (0.16 + (i % 3) * 0.05) + i * 0.37) % 1, fx = Math.round((i * 19 + 5) % SIZE + Math.sin(f.time * 1.3 + i) * 2), fy = Math.round(q * 46); if (!e.get(fx, fy)) e.set(fx, fy, i % 2 ? SNOWY : WHITE); } };
  },
  // One of the toys of its look. Each kind of toy has its own way to be used.
  play(g, f) {
    const toy: Toy = TOYS[f.thing ?? ''] ?? TOYS['spring.strawberry']!, t = Math.min(f.time, PLAY), k = pop(t), s = wave(f.time, 6), on = k > 0.5, own = ANTICS[f.thing ?? ''], use = on && t > 1.2 && t < PLAY - 1, me: Pose = (use && own?.me?.(t)) || {}, [ox, oy] = (use && own?.toy?.(t)) || [0, 0], rise = me.lift ?? 0;
    const last = (e: Grid) => { if (on) toy.puff?.(e, f.time); if (use) own?.more?.(e, t); }, paw = (p: [number, number]): [number, number] => [p[0] + ox, p[1] + oy], stand = (time: number, o: Body) => upright(g, time, { ...o, ...(me.lift === undefined ? {} : { lift: me.lift }), ...(me.kick === undefined ? {} : { kick: me.kick }), ...(me.l ? { l: me.l } : {}), ...(me.r ? { r: me.r } : {}) });
    const face = (x: number, y: number, eyes: Eyes, mouth: Mouth, tilt = 0) => head(g, x + (me.x ?? 0), y - rise + (me.y ?? 0), me.eyes ?? eyes, me.mouth ?? mouth, f.blink, me.tilt ?? tilt);
    const put = (x: number, y: number) => { x += ox; y += oy; if (k <= 0.05) return; const d = new Grid(); d.flip = g.flip; toy.draw(d, x, y, f.time); d.outline(); g.stamp(d, x, y, k); };
    if (toy.how === 'beside') {
      const move = Math.round(10 * (part(t, 0, 0.7) - part(t, PLAY - 0.8, PLAY))), pat = t > 1 && t < 4, hop = t >= 4 && t < 8.5 ? Math.abs(Math.round(s * 3)) : 0, glad = hop > 0 || (t >= 4 && t < 8.5); if (move > 4) g.look = 1; const jump = me.lift ?? hop;
      stand(f.time * (glad ? 3 : 1), pat ? { r: [44, 36 + s * 2] } : glad ? { l: [13, 27], r: [39, 27], lift: hop } : t >= 8.5 && t < PLAY - 1 ? { r: [44, 34] } : {}); scarf(g, 26 + Math.round((me.x ?? 0) / 2), 26 - jump); face(26, 16 - jump + rise, pat ? 'side' : glad || t < PLAY - 1 && t > 8.5 ? 'happy' : 'open', glad ? 'big' : 'smile'); g.shift(move); put(42, 50); return last;
    }
    if (toy.how === 'over') { g.wear = { ...g.wear }; if (on) delete g.wear.hat; const b = breath(f.time); stand(f.time, on ? { r: paw([40, 31]) } : {}); scarf(g, 26, 28 + b - rise); face(26, 19 + b, wave(f.time, 0.9) > 0 ? 'up' : 'happy', 'smile'); put(40, 30); if (on) g.oval(40 + ox, 31 + oy, 1.8, 1.6, LIGHT); return last; }
    if (toy.how === 'sip' || toy.how === 'eat') {
      const eat = toy.how === 'eat', near = wave(f.time, eat ? 2.2 : 1.4) > -0.2, y = near ? 28 : 34, chew = wave(f.time, 9) > 0; /* Thrown up in the air, the paws stay and wait for it. */ const far = Math.abs(oy) > 6 ? 0 : 1; stand(f.time * 0.5, on ? { l: [20 + ox * far, y + 1 + oy * far], r: [32 + ox * far, y + 1 + oy * far] } : {}); scarf(g, 26, 27 - rise); face(26, near && !eat ? 15 : 16, near ? 'happy' : eat ? 'closed' : 'open', eat ? (near ? 'open' : chew ? 'small' : 'smile') : 'small'); put(26, y); if (on) for (const x of [20, 32]) g.oval(x + ox * far, y + 1 + oy * far, 1.6, 1.4, LIGHT);
      return (e) => { last(e); if (on && eat && !near && chew) e.dots([[17, 26], [35, 25], [33, 29]], toy.crumb ?? GOLD); if (on && !eat && !near) for (const i of [0, 1]) { const q = (f.time * 0.6 + i / 2) % 1; if (toy.steam) e.line(24 + i * 4 + Math.sin(q * 6), y - 7 - q * 5, 24 + i * 4 + Math.sin(q * 6), y - 8 - q * 5, FOAM); } };
    }
    if (toy.how === 'show') { const look = wave(f.time, 1.2) > 0; stand(f.time * 0.6, on ? { l: paw([18, 39]), r: paw([34, 39]) } : {}); scarf(g, 26, 26); face(26, look ? 17 : 16, look ? 'down' : 'happy', look ? 'small' : 'smile'); put(26, 38); if (on) for (const x of [18, 34]) g.oval(x + ox, 40 + oy, 1.7, 1.5, LIGHT); return last; }
    if (toy.how === 'toss') { const q = (f.time * 0.8) % 1, up = Math.sin(q * Math.PI); stand(f.time * 2, { l: [18, 31 - (q < 0.15 ? 4 : 0)], r: [34, 31 - (q < 0.15 ? 4 : 0)] }); scarf(g, 26, 28 - rise); face(26, 19, up > 0.3 ? 'up' : 'happy', up > 0.3 ? 'tongue' : 'big'); put(42, 32 - up * 22); return last; }
    if (toy.how === 'blow') { const blow = wave(f.time, 1.8) > -0.3; stand(f.time * 0.7, on ? { r: paw([37, 26]) } : {}); scarf(g, 26, 26 - rise); g.look = 0; face(26, 16, blow ? 'closed' : 'happy', blow ? 'small' : 'smile', 1); put(38, 24); if (on) g.oval(37 + ox, 27 + oy, 1.7, 1.5, LIGHT); return last; }
    const up = Math.round(s * 1.4); stand(f.time * 2, on ? { r: paw([40, 24 + up]) } : {}); scarf(g, 26, 26 - rise); face(25, 16, wave(f.time, 1) > 0 ? 'side' : 'happy', 'big', 1); put(40, 24 + up); if (on) g.oval(40 + ox, 24 + up + oy, 1.9, 1.7, LIGHT); return last;
  },
  // It writes for itself, so you see the back of the paper, and the pencil moving above it.
  note(g, f) { const s = Math.round(wave(f.time, 9)); upright(g, f.time * 0.6, { l: [19, 40], r: [33, 36] }); g.line(31 + s, 36, 35 + s, 29, GOLD, 1.8); g.set(35 + s, 28, PINK); g.oval(33 + s, 34, 1.9, 1.7, LIGHT); for (let y = 36; y < 46; y++) g.line(20, y, 32, y, y > 43 ? FOAM : WHITE); g.oval(19, 41, 1.8, 1.6, LIGHT); scarf(g, 26, 26); head(g, 26, 17, 'down', 'smile', f.blink); return (e) => whiskers(e, 26, 17); },
};

/** Pulling itself along: up or down a wall, or hand over hand along the top. */
const onEdge: Partial<Record<PetMood, (g: Grid, f: Frame) => Extra>> = {
  climb(g, f) { const top = g.grip === 'top'; g.pull = wave(f.time, top ? 5 : 7); if (top) g.look = 1; upright(g, f.time * 2); scarf(g, top ? 26 : 25, 27, g.pull > 0 ? 1 : 0); head(g, top ? 26 : 24, 17, top ? 'side' : 'up', 'smile', f.blink); return (e) => whiskers(e, 26, 17); },
  slide(g, f) { upright(g, f.time * 5); scarf(g, 25, 26, -2); head(g, 24, 17, 'wide', 'big'); return (e) => { for (const x of [38, 42, 46]) { const q = (f.time * 3 + x) % 1; e.line(x, 8 - q * 6, x, 12 - q * 6, FOAM); } }; },
};
/** Round the corner of a side edge: half a face and the paws that hold the edge. The other half is still behind it. */
function round(g: Grid, f: Frame): void { const k = Math.min(1, Math.max(0, 0.75 + wave(f.time, 1.3))), x = Math.round(k * 8) - 6; g.look = 0; head(g, x, 27, wave(f.time, 0.9) > 0 ? 'side' : 'wide', 'small', f.blink); for (const y of [38, 43]) { g.oval(1, y, 2.6, 2, DARK); g.oval(1.6, y, 1.4, 1, LIGHT); } }
/** Busy with the wall itself, it looks at the wall. Curious, it looks out over the screen. Everything else is meant for you, so it turns its head halfway. */
const AT_WALL: Partial<Record<PetMood, number>> = { idle: -2, climb: -2, slide: -2, sad: -2, curious: 2 };
export function drawOtter(mood: PetMood, frame: Frame, side: Side = 'floor'): Uint8Array {
  const g = new Grid(), m = fits(mood, side), wall = side === 'left' || side === 'right'; g.flip = frame.flip ?? false; g.time = frame.time; for (const id of frame.wear ?? []) { if (id === BARE) g.wear.neck = id; const k = thing(id)?.kind; if (k === 'hat' || k === 'neck' || k === 'face') g.wear[k] = id; } g.grip = wall ? 'wall' : side; if (wall) g.look = AT_WALL[m] ?? -1;
  if (frame.heap && side === 'floor') { const h = frame.heap; g.oval(40, 50.4 - h * 3, 8 + (1 - h) * 3, h * 3, FOAM); g.oval(39, 50 - h * 3, 6, h * 2.4, WHITE); }
  const paws = side === 'floor' && (m === 'walk' || m === 'run' || m === 'crawl' || m === 'slide') ? lookOf(frame.wear) : 'none';
  const extras = (wall && m === 'peek' ? round : (side !== 'floor' && onEdge[m]) || poses[m])(g, frame); g.outline(); extras?.(g); trail(g, paws, frame.time, m === 'run' || m === 'slide'); return g.px;
}
export const moods = Object.keys(poses) as PetMood[];
/** While it goes somewhere, the weather stays behind. */
const GOING = new Set<PetMood>(['walk', 'run', 'crawl', 'climb', 'jump', 'slide', 'swing', 'drag', 'fall', 'roll', 'peek', 'snow', 'reach']);
/** What is in the air around it. Kept apart from the otter, so a snowflake never catches a click. */
export function withAir(px: Uint8Array, mood: PetMood, frame: Frame): Uint8Array { const id = frame.wear?.find((x) => thing(x)?.kind === 'air'); if (!id || GOING.has(mood)) return px; const g = new Grid(); g.px = px.slice(); drawAir(g, id, frame.time); return g.px; }
