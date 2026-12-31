/** What makes it feel like a real animal: it always stands on something, and every toy, success, season and feeling is its own. */
import { describe, expect, it } from 'vitest';
import { Behaviour, type Area, type Situation } from '../../src/features/pet/behaviour.ts';
import { ANTICS, CHEERS, HABITS, manner, MANNERS } from '../../src/renderer/shared/antics.ts';
import { drawOtter, moods } from '../../src/renderer/shared/otter.ts';
import { lookIds, startSet, things } from '../../src/shared/looks.ts';
import { FEELS, MURMURS } from '../../src/shared/sounds.ts';

const area: Area = { left: 60, right: 1800, floor: 1000, top: 120 }, ledge = { left: 500, right: 1300, y: 600 };
const free: Situation = { held: null, alert: false, voice: 'off', busy: false, quiet: false, still: false, away: false, night: false, focused: false, battery: false, pointer: null, activity: 'hyper', roam: 'all' };
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
/** Where its feet are, and whether something is there. */
const stands = (b: Behaviour, a: Area) => b.flying || (b.side === 'floor' ? b.y === a.floor || (!!a.ledge && b.y === a.ledge.y && b.x >= a.ledge.left && b.x <= a.ledge.right) : b.side === 'left' ? b.x === a.left : b.side === 'right' ? b.x === a.right : b.y === a.top);

describe('it never stands on air', () => {
  it.each([null, ...lookIds])('in the look %s, also while its window comes and goes', (look) => {
    for (const seed of [3, 5]) { const b = new Behaviour(seeded(seed)); b.x = 900; b.y = 1000; let on = true, fell = 0; for (let i = 0; i < 36_000; i++) { if (i % 900 === 0) { on = !on; } const a = { ...area, ledge: on ? ledge : null }, up = b.y === ledge.y && b.side === 'floor'; b.tick(0.1, a, { ...free, look, toys: look ? startSet(look).slice(3) : [] }); if (up && !on) fell++; if (!stands(b, a)) throw new Error(`${b.mood} at ${b.x}, ${b.y} on ${b.side}, step ${i}`); } expect(fell).toBeLessThan(400); }
  }, 30_000);
  it('falls when the window under it is covered', () => { const b = new Behaviour(seeded(11)); b.x = 900; b.y = 1000; for (let i = 0; i < 60_000 && !(b.y === 600 && !b.flying); i++) b.tick(0.033, { ...area, ledge }, free); expect(b.y).toBe(600); b.tick(0.033, { ...area, ledge: null }, free); expect(b.flying).toBe(true); for (let i = 0; i < 60; i++) b.tick(0.033, { ...area, ledge: null }, free); expect(b.y).toBe(1000); });
});

describe('its day has a rhythm', () => {
  const calm: Situation = { ...free, activity: 'normal' };
  it('goes back to its book after you talked to it', () => {
    let back = 0, tried = 0; for (let seed = 1; seed <= 40; seed++) { const b = new Behaviour(seeded(seed * 977)); b.x = 900; b.y = 1000; let read = 0; for (let i = 0; i < 40_000 && read < 20; i++) { b.tick(0.1, area, calm); read = b.mood === 'read' ? read + 0.1 : 0; } if (read < 20) continue; tried++;
      for (let i = 0; i < 80; i++) b.tick(0.1, area, { ...calm, still: true }); expect(b.mood).not.toBe('read'); for (let i = 0; i < 120 && b.mood !== 'read'; i++) b.tick(0.1, area, calm); if (b.mood === 'read') back++; }
    expect(tried).toBeGreaterThan(20); expect(back / tried).toBeGreaterThan(0.6);
  });
  it('sleeps most of the night, and wakes up at once when you tap it', () => { let asleep = 0, naps = 0, before = ''; const b = new Behaviour(seeded(5)); b.x = 900; b.y = 1000; const night: Situation = { ...free, activity: 'sleepy', night: true, hour: 2 }; for (let i = 0; i < 4 * 3600; i++) { b.tick(1, area, night); if (b.mood === 'sleep') { asleep++; if (before !== 'sleep') naps++; } before = b.mood; } expect(asleep / (4 * 3600)).toBeGreaterThan(0.5); expect(asleep / naps).toBeGreaterThan(300); for (let i = 0; i < 9000 && b.mood !== 'sleep'; i++) b.tick(1, area, night); expect(b.tap().mood).toBe('yawn'); });
});

describe('everything has its own way', () => {
  const film = (mood: Parameters<typeof drawOtter>[0], thing: string | null, wear: string[] = []) => [0.4, 1.3, 2.2, 3.1, 4.6].map((time) => drawOtter(mood, { time, blink: false, mouth: 0, wear, thing }).join('')).join('|');
  it('moves differently with every toy and every little friend', () => { const toys = things.filter((t) => t.kind === 'toy' && t.id !== 'winter.snowman').map((t) => t.id); expect(Object.keys(ANTICS).sort()).toEqual(toys.sort()); const ways = toys.map((id) => JSON.stringify([2, 2.7, 3.4, 4.1, 5.2, 6.3].map((t) => [ANTICS[id]!.me?.(t), ANTICS[id]!.toy?.(t)]))); expect(new Set(ways).size).toBe(toys.length); });
  it('celebrates each kind of success differently', () => { const all = Object.entries(CHEERS).flatMap(([k, l]) => l.map((_, i) => film('celebrate', `${k}.${i}`))); expect(new Set(all).size).toBe(all.length); expect(film('celebrate', null)).toBe(film('celebrate', 'news.0')); });
  it('has a habit for every season', () => { expect(Object.keys(HABITS).sort()).toEqual([...lookIds].sort()); expect(new Set(lookIds.map((l) => film('season', l))).size).toBe(lookIds.length); });
  it('passes on what it celebrates, and changes back', () => { const b = new Behaviour(seeded(2)); b.x = 900; b.y = 1000; b.react('celebrate', 2, false, 'todo.1'); b.tick(0.1, area, free); expect([b.mood, b.thing]).toEqual(['celebrate', 'todo.1']); for (let i = 0; i < 40; i++) b.tick(0.1, area, { ...free, still: true }); expect(b.mood).not.toBe('celebrate'); });
  it('shows small habits at uneven moments, and rests in between', () => { const busy = Array.from({ length: 6000 }, (_, i) => Object.keys(manner(i / 10)).length > 0), share = busy.filter(Boolean).length / busy.length; expect(share).toBeGreaterThan(0.2); expect(share).toBeLessThan(0.6); expect(new Set(MANNERS.map((m) => JSON.stringify([0.1, 0.4, 0.6, 0.8].map(m)))).size).toBe(MANNERS.length); });
  it('has soft noises for feelings that exist', () => { for (const m of Object.keys(FEELS)) expect(moods).toContain(m); for (const l of Object.values(MURMURS)) for (const [a, b, , long] of l) { expect(Math.max(a, b)).toBeLessThanOrEqual(800); expect(long).toBeLessThan(0.5); } });
});
