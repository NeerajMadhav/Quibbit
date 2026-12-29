/** Someone types in another app: it is noticed without any key, and the otter and its ball make room by themselves. */
import { describe, expect, it } from 'vitest';
import { Ball } from '../../src/features/pet/ball.ts';
import { Behaviour, type Area, type Situation } from '../../src/features/pet/behaviour.ts';
import { beside, edgesOf, offFront, workBox, type Pane } from '../../src/features/pet/edges.ts';
import { Hands } from '../../src/features/pet/typing.ts';

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const area: Area = { left: 60, right: 1860, floor: 1000, top: 120, half: 60 }, free: Situation = { held: null, alert: false, voice: 'off', busy: false, quiet: false, still: false, away: false, night: false, focused: false, battery: false, pointer: null, activity: 'playful', roam: 'all' };
const run = (b: Behaviour, seconds: number, now: Situation, each?: () => void) => { for (let i = 0; i < seconds * 10; i++) { b.tick(0.1, area, now); each?.(); } };

describe('noticing', () => {
  const feed = (h: Hands, from: number, ms: number, idle: (t: number) => number, x: (t: number) => number = () => 500) => { let on = false; for (let t = from; t < from + ms; t += 350) on = h.feel(t, { x: x(t), y: 500 }, idle(t)); return on; };
  it('knows typing from moving the mouse, one click, and doing nothing', () => {
    expect(feed(new Hands(), 100_000, 6000, () => 0)).toBe(true); expect(feed(new Hands(), 100_000, 20_000, () => 0, (t) => t / 10)).toBe(false); expect(feed(new Hands(), 100_000, 20_000, () => 5)).toBe(false);
    expect(feed(new Hands(), 100_000, 9000, (t) => (t > 104_000 && t < 105_000 ? 0 : 3))).toBe(false);
  });
  it('waits through a pause to think, ends after a real break, and at once when it is called', () => { const h = new Hands(); feed(h, 100_000, 6000, () => 0); expect(feed(h, 106_000, 30_000, () => 9)).toBe(true); expect(feed(h, 136_000, 15_000, () => 9)).toBe(false); feed(h, 160_000, 6000, () => 0); h.forget(); expect(feed(h, 166_000, 700, () => 9)).toBe(false); });
});

const mid = { left: 560, right: 1360, top: 200, bottom: 1000 }, typing = (box = mid, placed = false): Situation => ({ ...free, typing: { box, placed } });
describe('making room', () => {
  it('goes just beside the work, not to the corner, in one calm walk, and stays', () => {
    for (const seed of [3, 7, 11]) {
      const b = new Behaviour(seeded(seed)); b.x = 900; b.y = 1000; run(b, 2, typing()); expect(b.x).toBe(900); let turns = 0, was = b.x, way = 0;
      run(b, 60, typing(), () => { const d = Math.sign(b.x - was); expect(Math.abs(b.x - was)).toBeLessThan(20); expect(['run', 'jump', 'dance', 'climb', 'play']).not.toContain(b.mood); if (d && d !== way) { turns++; way = d; } was = b.x; });
      expect(turns).toBe(1); expect(Math.abs(b.x - (560 - 60 - 14))).toBeLessThan(5); const at = b.x; run(b, 120, typing()); expect(b.x).toBe(at);
    }
  });
  it('does not run after every change of the work place', () => { const b = new Behaviour(seeded(5)); b.x = 900; b.y = 1000; run(b, 30, typing()); const at = b.x, onIt = { ...mid, left: 200 }; run(b, 8, typing(onIt)); expect(b.x).toBe(at); run(b, 60, typing(onIt)); expect(beside(b.x, 1000, 120, onIt, 60, 1860)).toBeNull(); });
  it('leaves it alone when it is not in the way, or when you put it there', () => { const b = new Behaviour(seeded(5)); b.x = 200; b.y = 1000; run(b, 60, typing()); expect(b.x).toBe(200); const p = new Behaviour(seeded(2)); p.x = 900; p.y = 1000; run(p, 60, typing(mid, true)); expect(p.x).toBe(900); });
  it('rolls the ball slowly to its place', () => { const b = new Ball(seeded(3)); b.x = 900; b.y = 1000; b.roll(150, 260); let most = 0; for (let i = 0; i < 900; i++) { b.step(0.016, { left: 0, right: 1920, floor: 1000, top: 0 }); most = Math.max(most, Math.abs(b.vx)); } expect(Math.abs(b.x - 150)).toBeLessThan(12); expect(most).toBeLessThanOrEqual(260); expect(b.moving).toBe(false); });
});

describe('windows as a place to climb', () => {
  const screen = { left: 0, right: 1920, top: 0, bottom: 1000 }, A: Pane = { id: '1', left: 0, top: 0, right: 960, bottom: 1000 }, B: Pane = { id: '2', left: 960, top: 0, right: 1920, bottom: 1000 }, C: Pane = { id: '3', left: 300, top: 600, right: 900, bottom: 1000 }, D: Pane = { id: '4', left: 1100, top: 450, right: 1600, bottom: 1000 };
  it('finds the line of a split screen, only over the window you are not working in', () => { const e = edgesOf([A, B], screen, 120); expect(e.walls.map((w) => w.at).sort()).toEqual([1020, 900]); expect(offFront(e, A, 120).walls.map((w) => w.at)).toEqual([1020]); expect(e.ledges).toEqual([]); });
  it('ignores what another window hides', () => { const e = edgesOf([{ id: '9', left: 200, top: 100, right: 1700, bottom: 1000 }, C, D], screen, 120); expect(e.ledges.filter((l) => l.id !== '9')).toEqual([]); expect(e.walls.filter((w) => w.pane !== '9')).toEqual([]); });
  it('works around the window in front, or around the pointer when that fills the screen', () => { expect(workBox(C, screen, { x: 0, y: 0 }, 120)).toMatchObject({ left: 300, right: 900 }); const w = workBox({ ...A, right: 1920 }, screen, { x: 960, y: 500 }, 120); expect(w.right - w.left).toBeLessThan(900); });
  const world = (panes: Pane[]): Area => ({ ...area, ...edgesOf(panes, screen, 120) });
  const live = (b: Behaviour, a: Area, s: number, each: () => void) => { let x = b.x, y = b.y; for (let i = 0; i < s * 20; i++) { b.tick(0.05, a, free); if (Math.abs(b.x - x) > 90 || Math.abs(b.y - y) > 160) throw new Error(`jumped from ${x},${y} to ${b.x},${b.y} as ${b.mood}`); x = b.x; y = b.y; each(); } };
  it('climbs the line when asked, without ever leaping through the air by mistake', () => { let split = 0; for (let seed = 1; seed < 13; seed++) { const b = new Behaviour(seeded(seed * 97)), a = world([A, B]); b.x = 600; b.y = 1000; b.perform('climb', a); let on = false; live(b, a, 40, () => { on ||= b.side !== 'floor' && (b.x === 900 || b.x === 1020); }); split += on ? 1 : 0; } expect(split).toBeGreaterThan(5); });
  it('every trick works from every place, with windows around', () => { for (let seed = 1; seed < 7; seed++) for (const m of ['climb', 'swing', 'slide', 'jump', 'dance'] as const) { const b = new Behaviour(seeded(seed * 131)), a = world([C, D]); b.x = 600; b.y = 1000; for (let k = 0; k < 3; k++) { b.perform(m, a); live(b, a, 9, () => {}); } } });
  it('gets up on windows, crosses between them and comes down again, now and then', () => { const seen = { top: 0, side: 0, floor: 0 }; for (let seed = 1; seed < 5; seed++) { const b = new Behaviour(seeded(seed * 71)), a = world([C, D]); b.x = 1000; b.y = 1000; live(b, a, 1500, () => { if (b.y === 600 || b.y === 450) seen.top++; else if (b.side !== 'floor' && a.walls!.some((w) => w.at === b.x)) seen.side++; else if (b.y === 1000) seen.floor++; }); } expect(seen.top).toBeGreaterThan(0); expect(seen.side).toBeGreaterThan(0); expect(seen.floor).toBeGreaterThan(seen.top); });
  it('falls when the window it is on goes away', () => { const b = new Behaviour(seeded(4)), a = world([C, D]); b.x = 600; b.y = 560; b.tick(0.05, a, free); for (let i = 0; i < 60 && b.y !== 600; i++) b.tick(0.05, a, free); expect(b.y).toBe(600); for (let i = 0; i < 60; i++) b.tick(0.05, area, free); expect(b.y).toBe(1000); });
});
