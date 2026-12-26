/** The otter's body and its ball: what makes sense on each side, and whether both obey the same simple physics. */
import { describe, expect, it } from 'vitest';
import { Behaviour, type Situation } from '../../src/features/pet/behaviour.ts';
import { drawOtter, moods } from '../../src/renderer/shared/otter.ts';
import { Ball, REACH, type Room, type Touch } from '../../src/features/pet/ball.ts';
import { Swing } from '../../src/renderer/pet/swing.ts';
import { BALL, fits, GRAVITY, ROPE, SIZE } from '../../src/shared/body.ts';
import type { PetMood, Side } from '../../src/shared/types.ts';

const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const area = { left: 60, right: 1800, floor: 1000, top: 120 }, free: Situation = { held: null, alert: false, voice: 'off', busy: false, quiet: false, still: false, away: false, night: false, focused: false, battery: false, pointer: null, activity: 'normal', roam: 'all' };
const otter = (seed: number) => { const b = new Behaviour(seeded(seed * 7919)); b.x = 900; b.y = 1000; return b; };
const run = (b: Behaviour, seconds: number, see: (b: Behaviour) => boolean | void = () => {}, o: Partial<Situation> = {}, dt = 0.033) => { for (let i = 0; i < seconds / dt; i++) { b.tick(dt, area, { ...free, ...o }); if (see(b)) return true; } return false; };

describe('what fits each side', () => {
  const WALL: PetMood[] = ['climb', 'slide', 'peek'], TOP: PetMood[] = ['climb', 'swing', 'peek', 'hang'];
  it('only ever does what makes sense where it is, over many hours', () => {
    const seen: Record<Side, Set<string>> = { floor: new Set(), left: new Set(), right: new Set(), top: new Set() };
    for (const seed of [1, 2, 3, 4, 5, 6]) run(otter(seed), 14_400, (b) => { seen[b.side].add(b.mood); }, { activity: 'playful' }, 0.1);
    for (const s of ['left', 'right'] as const) for (const m of seen[s]) expect(fits(m as PetMood, s), `${m} on ${s}`).toBe(m);
    for (const m of seen.top) expect(fits(m as PetMood, 'top'), `${m} at the top`).toBe(m);
    // Swinging and hanging need something above, slipping needs a wall.
    expect(seen.floor).not.toContain('swing'); expect(seen.floor).not.toContain('hang'); expect(seen.left).not.toContain('swing');
    for (const m of TOP) expect(seen.top).toContain(m); for (const m of WALL) expect([...seen.left, ...seen.right]).toContain(m); expect(seen.floor.size).toBeGreaterThan(20);
  });
  it('always comes down again by itself', () => { for (const seed of [3, 8, 11]) { const b = otter(seed); let up = 0, most = 0; run(b, 14_400, () => { up = b.side === 'floor' ? 0 : up + 0.1; most = Math.max(most, up); }, {}, 0.1); expect(most).toBeGreaterThan(5); expect(most).toBeLessThan(600); } });
  it('shows every feeling on every side, and never an empty or broken picture', () => { for (const side of ['floor', 'left', 'right', 'top'] as const) for (const m of moods) for (const time of [0, 0.4, 1.3]) expect(drawOtter(m, { time, blink: false, mouth: 0 }, side).filter(Boolean).length, `${m} ${side}`).toBeGreaterThan(150); const face = (m: PetMood) => drawOtter(m, { time: 0.4, blink: false, mouth: 0 }, 'top').join(''); expect(new Set(['idle', 'sad', 'happy', 'grumpy', 'wave'].map((m) => face(m as PetMood))).size).toBe(5); });
  it('shows on a wall what you would see from here: its side and back, never its tummy, and at most part of its face', () => {
    const CREAM = 4, count = (m: PetMood, side: Side, from: number, to: number) => { const px = drawOtter(m, { time: 0.4, blink: false, mouth: 0 }, side); let n = 0; for (let y = from; y < to; y++) for (let x = 0; x < SIZE; x++) if (px[y * SIZE + x] === CREAM) n++; return n; };
    for (const m of moods) if (fits(m, 'left') === m && !['jump', 'fall', 'drag', 'peek'].includes(m)) for (const side of ['left', 'right'] as const) expect(count(m, side, 31, SIZE), `tummy of ${m}`).toBe(0);
    // Climbing it looks at the wall: one eye, and nothing of the face on the far side.
    const eyes = (px: Uint8Array) => { let left = 0, right = 0; px.forEach((v, i) => { if (v === 7 && Math.floor(i / SIZE) < 22) { if (i % SIZE < 26) left++; else right++; } }); return [left, right]; }; for (const m of ['climb', 'idle'] as const) { const [l, r] = eyes(drawOtter(m, { time: 0.4, blink: false, mouth: 0 }, 'left')); expect(l).toBeGreaterThan(10); expect(r).toBeLessThan(3); }
  });
  it('is seen from the side while it moves along the floor', () => { for (const m of ['walk', 'run', 'crawl', 'jump', 'slide'] as const) for (const time of [0, 0.2, 0.5]) { const px = drawOtter(m, { time, blink: false, mouth: 0 }), nose = [...px].map((v, i) => (v === 7 ? i % SIZE : 0)); expect(Math.max(...nose), m).toBeGreaterThan(44); } });
  it('keeps signs readable when it faces left', () => { const sign = (flip: boolean) => [...drawOtter('confused', { time: 0, blink: false, mouth: 0, flip })].map((v, i) => (v === 10 && Math.floor(i / SIZE) < 11 && i % SIZE > 40 ? i % SIZE : -1)).filter((x) => x >= 0); const a = sign(false), b = sign(true); expect(a.length).toBe(b.length); expect(b.map((x) => 89 - x).sort()).toEqual([...a].sort()); });
  it('touches what it holds: the wall, or the edge above', () => { const col = (px: Uint8Array) => { let x = SIZE, y = SIZE; px.forEach((v, i) => { if (v) { x = Math.min(x, i % SIZE); y = Math.min(y, Math.floor(i / SIZE)); } }); return [x, y]; }; for (const time of [0, 0.3, 0.6, 1]) { expect(col(drawOtter('climb', { time, blink: false, mouth: 0 }, 'left'))[0]).toBeLessThanOrEqual(9); expect(col(drawOtter('climb', { time, blink: false, mouth: 0 }, 'top'))[1]).toBeLessThanOrEqual(1); } });
  it.each([['climb', ['top']], ['swing', ['top']]] as const)('asked to %s from the floor, it goes where that is possible', (mood, where) => { const b = otter(4); b.perform(mood, area); expect(run(b, 40, () => (where as readonly string[]).includes(b.side) && b.mood === mood)).toBe(true); });
  it('swings with room on both sides', () => { for (const x of [60, 900, 1800]) { const b = otter(5); b.side = 'top'; b.x = x; b.y = 120; b.perform('swing', area); expect(run(b, 40, () => b.mood === 'swing')).toBe(true); expect(b.x).toBeGreaterThanOrEqual(240); expect(b.x).toBeLessThanOrEqual(1620); } });
  it('comes down when it may only use the floor', () => { const b = otter(4); b.perform('climb', area); run(b, 40, () => b.side === 'top'); run(b, 30, () => {}, { roam: 'floor' }); expect([b.side, b.y]).toEqual(['floor', 1000]); });
  it('stays where you put it down: gently against an edge it holds on, in the open it falls', () => { for (const [x, y, s] of [[60, 500, 'left'], [1800, 500, 'right'], [900, 120, 'top'], [900, 500, 'floor']] as const) { const b = otter(2); b.tick(0.03, area, { ...free, held: { x, y } }); b.toss(20, 10, area, true); expect(b.side).toBe(s); run(b, 1); expect(b.y === 1000).toBe(s === 'floor'); } });
});

describe('weight', () => {
  it('gets going and stops smoothly', () => { const b = otter(6); b.perform('run', area); let last = 0, x = b.x, most = 0; run(b, 3, () => { const v = Math.abs(b.x - x) / 0.033; x = b.x; if (b.mood === 'run') { expect(v - last).toBeLessThan(45); most = Math.max(most, v); } last = b.mood === 'run' ? v : 0; }); expect(most).toBeGreaterThan(150); });
  it('bounces after a fall, lower each time, and ends on the floor', () => { const b = otter(1); b.tick(0.016, area, { ...free, held: { x: 900, y: 300 } }); b.toss(0, 0); const tops: number[] = []; let y = b.y, up = false; run(b, 4, () => { if (b.y < y) up = true; else if (up && b.y > y) { tops.push(1000 - y); up = false; } y = b.y; }, { quiet: true }, 0.016); expect(tops.length).toBeGreaterThanOrEqual(1); expect(tops[0]).toBeLessThan(120); expect([...tops].sort((a, c) => c - a)).toEqual(tops); expect(b.y).toBe(1000); });
  it('tires while holding on', () => { const b = otter(1); b.side = 'top'; b.y = 120; const e = b.needs.energy; for (let i = 0; i < 100; i++) b.tick(0.1, area, { ...free, still: true }); expect(b.needs.energy).toBeLessThan(e); });
});

describe('the ball', () => {
  const room: Room = { left: 0, right: 1860, floor: 1000, top: 0 }, ball = (x = 900, seed = 5) => { const t = new Ball(seeded(seed)); t.x = x; t.y = 1000; return t; }, reach = REACH * 2;
  const roll = (t: Ball, seconds: number, touch: Touch = {}, see: () => void = () => {}) => { for (let i = 0; i < seconds * 30; i++) { t.step(1 / 30, room, touch); see(); } };
  /** The otter and its ball together, as in the app. */
  const together = (b: Behaviour, t: Ball, seconds: number, see: () => boolean | void = () => {}, o: Partial<Situation> = {}) => { for (let i = 0; i < seconds * 30; i++) { b.tick(1 / 30, { ...area, ball: { x: t.x, reach } }, { ...free, ...o }); t.step(1 / 30, room, { play: b.mood === 'ball' && b.side === 'floor' ? { x: b.x + b.facing * reach, way: b.facing } : null, bump: b.stride ? { x: b.x, speed: b.stride } : null }); if (see()) return true; } return false; };
  const tops = (t: Ball, seconds: number, touch: Touch = {}) => { const out: number[] = []; let y = t.y, up = false; roll(t, seconds, touch, () => { if (t.y < y) up = true; else if (up && t.y > y) { out.push(1000 - y); up = false; } y = t.y; }); return out; };
  it('has a sensible size: about a quarter of the otter, whatever size is chosen', () => { expect(BALL % 2).toBe(1); expect(BALL / 44).toBeGreaterThan(0.2); expect(BALL / 44).toBeLessThan(0.3); });
  it('lies where it was left, and then costs nothing', () => { const t = ball(300); roll(t, 5); expect([t.x, t.y, t.moving]).toEqual([300, 1000, false]); });
  it('falls, bounces lower each time and comes to rest', () => { const t = ball(); t.y = 700; const h = tops(t, 5); expect(h.length).toBeGreaterThan(2); expect(h[0]).toBeLessThan(130); expect([...h].sort((a, c) => c - a)).toEqual(h); expect(t.moving).toBe(false); });
  it('rolls out after a throw, bounces off the edges, and never leaves the screen', () => { for (const v of [-1500, -400, 700, 1500]) { const t = ball(); t.y = 600; t.toss(v, -900); roll(t, 20, {}, () => { expect(t.x).toBeGreaterThanOrEqual(11); expect(t.x).toBeLessThanOrEqual(1849); expect(t.y).toBeLessThanOrEqual(1000); expect(t.y).toBeGreaterThanOrEqual(22); }); expect(t.moving).toBe(false); } });
  it('hops with your voice, and rests when you are quiet', () => { const t = ball(); expect(Math.max(...tops(t, 1, { loud: 0.7 }))).toBeGreaterThan(4); roll(t, 2); expect(t.moving).toBe(false); });
  it.each([[300, 900], [1500, 900], [12, 400], [1848, 1500], [905, 900]])('ball at %i, otter at %i: it goes there first, and then plays facing it', (x, from) => {
    const b = otter(3), t = ball(x); b.x = from; b.perform('ball', { ...area, ball: { x, reach } }); expect(together(b, t, 20, () => { if (b.mood === 'ball') { expect(Math.abs(Math.abs(t.x - b.x) - reach)).toBeLessThanOrEqual(reach * 0.7); return true; } })).toBe(true); expect(b.facing).toBe(t.x > b.x ? 1 : -1); let high = 0; together(b, t, 3, () => { high = Math.max(high, 1000 - t.y); }); expect(high).toBeGreaterThan(12);
  });
  it('leaves it on the floor when it climbs, and never takes it up a wall', () => { for (const seed of [1, 2, 3]) { const b = otter(seed), t = ball(); let up = 0, far = 0; together(b, t, 3600, () => { if (b.side !== 'floor') { up++; expect(t.y).toBeGreaterThan(700); far = Math.max(far, 1000 - b.y); } }, { activity: 'playful' }); expect(up).toBeGreaterThan(100); expect(far).toBeGreaterThan(200); } });
  it('is apart from the otter most of the time, but is played with now and then', () => { let near = 0, all = 0, played = 0; for (const seed of [1, 2, 3, 4]) { const b = otter(seed), t = ball(); let was = ''; together(b, t, 3600, () => { all++; if (b.side === 'floor' && Math.abs(t.x - b.x) < reach * 1.5) near++; if (b.mood === 'ball' && was !== 'ball') played++; was = b.mood; }); } expect(near / all).toBeLessThan(0.5); expect(played / 4).toBeGreaterThan(1); });
  it('is chased when a kick goes too far', () => { let chased = 0; for (let seed = 1; seed < 20; seed++) { const b = otter(seed), t = ball(1000); b.perform('ball', { ...area, ball: { x: 1000, reach } }); let played = false; together(b, t, 14, () => { if (b.mood === 'ball') played = true; else if (played && (b.mood === 'run' || b.mood === 'walk') && Math.abs(t.x - b.x) > reach * 1.6) { chased++; return true; } }); } expect(chased).toBeGreaterThan(5); });
  it('walking past does not move it, running into it does', () => { const t = ball(1000); t.step(0.3, room, { bump: null }); expect(t.x).toBe(1000); roll(t, 0.1, { bump: { x: 960, speed: 190 } }); expect(t.vx).toBeGreaterThan(190); });
  it('a click on it brings the otter over to listen, also from the top', () => { const at = { ...area, ball: { x: 400, reach } }; const b = otter(2), t = ball(400); b.x = 1500; b.come(at); together(b, t, 12, () => {}, { voice: 'listening' }); expect(Math.abs(b.x - 400)).toBeLessThan(reach * 1.5); expect([b.mood, b.facing]).toEqual(['listen', -1]); const c = otter(4); c.side = 'top'; c.y = 120; c.come(at); together(c, t, 14, () => {}, { voice: 'listening' }); expect([c.side, c.mood]).toEqual(['floor', 'listen']); expect(Math.abs(c.x - 400)).toBeLessThan(reach * 1.5); });
  it('gets down from the window to play', () => { const b = otter(2), t = ball(900), l = { left: 500, right: 1300, y: 600 }; for (let i = 0; i < 60_000 && !(b.y === 600 && b.mood !== 'jump'); i++) b.tick(0.033, { ...area, ledge: l, ball: { x: t.x, reach } }, free); expect(b.y).toBe(600); b.perform('ball', { ...area, ledge: l, ball: { x: t.x, reach } }); let got = false; for (let i = 0; i < 400 && !got; i++) { b.tick(0.033, { ...area, ball: { x: t.x, reach }, ledge: l }, free); got = b.mood === 'ball' && b.y === 1000; } expect(got).toBe(true); });
  it('manages without a ball on this screen', () => { const b = otter(2); b.perform('ball', { ...area, ball: null }); b.come({ ...area, ball: null }); run(b, 30); expect(b.y).toBeLessThanOrEqual(1000); });
});

describe('the vine', () => {
  const swing = (length: number, seconds: number, pumping = true, s = new Swing()) => { let most = 0, turns = 0, was = 0; for (let i = 0; i < seconds * 30; i++) { s.step(1 / 30, length, pumping); most = Math.max(most, Math.abs(s.angle)); if (was < 0 && s.angle >= 0) turns++; if (s.angle) was = s.angle; } return { most, turns, s }; };
  it('swings up to a comfortable height, keeps going, and then rests', () => { const a = swing(ROPE * 2 + SIZE, 12); expect(a.most).toBeGreaterThan(0.25); expect(a.most).toBeLessThan(0.42); swing(ROPE * 2 + SIZE, 8, false, a.s); expect(a.s.still).toBe(true); });
  it('is slower on a longer vine, as in life', () => { const l = 200, a = swing(l, 20), period = 20 / a.turns; expect(period).toBeGreaterThan(2 * Math.PI * Math.sqrt(l / GRAVITY) * 0.9); expect(period).toBeLessThan(2 * Math.PI * Math.sqrt(l / GRAVITY) * 1.2); expect(swing(400, 20).turns).toBeLessThan(a.turns); });
});
