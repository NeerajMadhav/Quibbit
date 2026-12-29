/** The six looks: that every thing is drawn, fits and can be chosen by itself, when each season comes, and how it plays with its toys. */
import { describe, expect, it } from 'vitest';
import { trick } from '../../src/features/conversation/fun.ts';
import { wish } from '../../src/features/conversation/wishes.ts';
import { Behaviour, type Situation } from '../../src/features/pet/behaviour.ts';
import { FRAME_H, FRAME_W } from '../../src/shared/body.ts';
import { cut } from '../../src/renderer/shared/grid.ts';
import { aside, besides, drawOtter as whole, moods, PLAY, SIZE, SNOW, withAir, type Frame } from '../../src/renderer/shared/otter.ts';
import { drawn } from '../../src/renderer/shared/things.ts';
import { calls, defaultSettings, settingsSchema } from '../../src/shared/contract.ts';
import { BARE, calmly, chosen, lookIds, lookNow, named, startSet, things, thingsOf, toggle, wearing, without, type Kind } from '../../src/shared/looks.ts';
import type { Settings } from '../../src/shared/types.ts';
const drawOtter = (...a: Parameters<typeof whole>) => cut(whole(...a));

const at = (month: number, zone: string, day = 15) => lookNow('season', new Date(2026, month - 1, day), zone), frame = (time: number, wear: string[] = [], thing: string | null = null): Frame => ({ time, blink: false, mouth: 0.5, wear, thing });
const of = (kind: Kind) => things.filter((t) => t.kind === kind).map((t) => t.id), differs = (a: Uint8Array, b: Uint8Array) => a.reduce((n, v, i) => n + (v === b[i] ? 0 : 1), 0), count = (px: Uint8Array, c: number) => px.filter((v) => v === c).length;
const area = { left: 60, right: 1800, floor: 1000, top: 120 }, free: Situation = { held: null, alert: false, voice: 'off', busy: false, quiet: false, still: false, away: false, night: false, focused: false, battery: false, pointer: null, activity: 'normal', roam: 'all' };
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, dressed = (look: Settings['look'], own: Settings['things'] = {}): Settings => ({ ...defaultSettings, look, things: own });

describe('the list of things', () => {
  it('has six looks with 8 to 12 things for each place, all with their own name', () => { expect(lookIds).toHaveLength(6); for (const l of lookIds) for (const k of ['hat', 'neck', 'face', 'air', 'toy'] as const) { const n = thingsOf(l).filter((t) => t.kind === k).length; expect(n, `${l} ${k}`).toBeGreaterThanOrEqual(8); expect(n, `${l} ${k}`).toBeLessThanOrEqual(12); } expect(new Set(things.map((t) => t.id)).size).toBe(things.length); expect(new Set(things.map((t) => t.name)).size).toBe(things.length); });
  it('has a drawing for every name and a name for every drawing', () => { for (const k of ['hat', 'neck', 'face', 'air', 'toy'] as const) expect([...drawn[k]].sort(), k).toEqual(of(k).sort()); });
  it('looks normal until someone chooses, and every look starts dressed with all its toys', () => { expect(defaultSettings.look).toBe('normal'); expect(wearing(defaultSettings)).toEqual([]); for (const l of lookIds) { const s = startSet(l); expect(s.map((id) => things.find((t) => t.id === id)!.kind)).toEqual(['hat', 'neck', 'air', ...Array<string>(8).fill('toy')]); } });
  it('turns one thing on or off, and never wears two hats', () => {
    const a = toggle(startSet('winter'), 'winter.bobble'); expect(a).toContain('winter.bobble'); expect(a).not.toContain('winter.beanie'); expect(toggle(a, 'winter.bobble')).not.toContain('winter.bobble'); expect(toggle(a, 'winter.sledge')).toHaveLength(a.length - 1);
    expect(chosen({ things: { winter: ['winter.beanie', 'winter.bobble', 'summer.straw', 'winter.pine'] } }, 'winter')).toEqual(['winter.beanie', 'winter.pine']); expect(chosen({ things: { winter: [] } }, 'winter')).toEqual([]); expect(calmly(startSet('winter')).some((id) => id === 'winter.snow')).toBe(false);
  });
  it('can wear nothing in each place, and without a scarf its own one is off too', () => { const s = startSet('winter'); expect(without(s, 'hat')).toEqual(s.slice(1)); expect(without(s, 'toy')).toHaveLength(3); const bare = wearing({ look: 'winter', things: { winter: [] } }); expect(bare).toEqual([BARE]); expect(calmly(bare)).toEqual([BARE]); expect(wearing({ look: 'winter', things: {} })).not.toContain(BARE); for (const m of ['idle', 'walk'] as const) { const own = drawOtter(m, frame(0.4)), off = drawOtter(m, frame(0.4, bare)); expect(count(own, 10)).toBeGreaterThan(8); expect(count(off, 10), m).toBeLessThan(count(own, 10) / 4); } });
  it('accepts only known things from a window or an old file', () => { const ok = (s: unknown) => calls['settings.update'].safeParse(s).success; expect(ok({ look: 'rainy', things: { rainy: ['rainy.duck'] } })).toBe(true); for (const bad of [{ look: 'snowstorm' }, { things: { rainy: ['rainy.rocket'] } }, { things: { moon: [] } }, { things: { rainy: Array(26).fill('rainy.duck') } }]) expect(ok(bad), JSON.stringify(bad)).toBe(false); expect(calls['pet.show'].safeParse({ thing: '../x' }).success).toBe(false); expect(settingsSchema.safeParse(defaultSettings).success).toBe(true); });
});

describe('by season', () => {
  it('changes by itself through the year, on both halves of the world', () => {
    const north = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']; north.forEach((l, i) => { expect(at(i + 1, 'Europe/Berlin')).toBe(l); expect(at(i + 1, 'Australia/Sydney')).toBe(north[(i + 6) % 12]); });
    for (const m of [7, 8, 9]) { expect(at(m, 'Asia/Kolkata')).toBe('rainy'); expect(at(m, 'Asia/Calcutta')).toBe('rainy'); } expect(at(6, 'Asia/Kolkata')).toBe('summer'); expect(at(10, 'Asia/Kolkata')).toBe('autumn');
  });
  it('celebrates at the end of every year', () => { for (const year of [2026, 2031, 2040]) { const on = (m: number, d: number) => lookNow('season', new Date(year, m, d), 'Asia/Kolkata'); expect([on(11, 23), on(11, 24), on(11, 31), on(0, 1), on(0, 2)]).toEqual(['winter', 'festive', 'festive', 'festive', 'winter']); } });
  it('stays with a look that was chosen, whatever the date', () => { expect(lookNow('summer', new Date(2026, 0, 1))).toBe('summer'); expect(lookNow('normal', new Date(2026, 0, 1))).toBeNull(); });
});

describe('the drawings', () => {
  it('shows every hat, scarf and face in every pose where that part is seen', () => {
    // Which poses hide what depends on the pose, not on the thing, so one thing sets the measure for the others of its kind.
    for (const kind of ['hat', 'neck', 'face'] as const) for (const side of ['floor', 'left', 'top'] as const) for (const m of moods) { const bare = drawOtter(m, frame(0.4), side), seen = of(kind).map((id) => differs(drawOtter(m, frame(0.4, [id]), side), bare)); if (kind === 'hat') expect(Math.min(...seen), `${m} ${side}`).toBeGreaterThan(8); if (Math.max(...seen) > 40) expect(Math.min(...seen), `${kind} ${m} ${side}`).toBeGreaterThan(0); }
    // About 13,000 drawings, which takes seconds on a busy computer.
  }, 30_000);
  it('never covers its eyes with a hat', () => { for (const m of moods) if (m !== 'roll' && m !== 'snow') { const eyes = count(drawOtter(m, frame(0.4)), 7); for (const id of of('hat')) expect(count(drawOtter(m, frame(0.4, [id])), 7), `${m} ${id}`).toBeGreaterThanOrEqual(eyes - 6); } });
  it('makes every one of them look different', () => { for (const k of ['hat', 'neck', 'face'] as const) expect(new Set(of(k).map((id) => drawOtter('idle', frame(0.4, [id])).join(''))).size).toBe(of(k).length); const toys = of('toy').filter((id) => id !== 'winter.snowman'); expect(new Set(toys.map((id) => drawOtter('play', frame(2.6, [], id)).join(''))).size).toBe(toys.length); expect(new Set(of('air').map((id) => withAir(drawOtter('idle', frame(3.1)), 'idle', frame(3.1, [id])).join(''))).size).toBe(of('air').length); });
  it('keeps the weather behind the otter, moving, and out of the way of a click', () => { for (const id of of('air')) { const f = frame(3.1, [id]), px = whole('idle', f), all = withAir(px, 'idle', f); expect(px.join()).toBe(whole('idle', frame(3.1)).join()); expect(differs(all, px), id).toBeGreaterThan(3); px.forEach((v, i) => { if (v && all[i] !== v) throw new Error(`${id} covers the otter`); }); const later = frame(3.6, [id]), next = withAir(whole('idle', later), 'idle', later); expect(differs(all, next), id).toBeGreaterThan(3); expect(withAir(px, 'run', f)).toBe(px); } });
  it('brings a toy out, uses it, and puts it away, without a jump', () => {
    for (const id of of('toy').filter((x) => x !== 'winter.snowman')) { const size = (t: number) => drawOtter('play', frame(t, [], id)).filter(Boolean).length; expect(size(2.6), id).toBeGreaterThan(size(0) - 40); expect(differs(drawOtter('play', frame(2.6, [], id)), drawOtter('play', frame(PLAY + 5, [], id))), id).toBeGreaterThan(30); for (let t = 0; t < PLAY; t += 0.05) expect(Math.abs(besides('play', t + 0.05, id) - besides('play', t, id)), id).toBeLessThan(1.5); expect(besides('play', 0, id)).toBe(0); expect(besides('play', PLAY, id)).toBe(0); }
    expect(drawOtter('play', frame(2)).length).toBe(SIZE * SIZE); expect(drawOtter('play', frame(2, [], 'winter.unknown')).length).toBe(SIZE * SIZE);
  });
  it('never cuts off a toy or its tail: the outer edge of the picture stays empty', () => {
    const cutOff = new Set<string>(); for (const id of of('toy')) for (let t = 0; t < PLAY; t += 0.35) { const px = whole(id === 'winter.snowman' ? 'snow' : 'play', frame(t, [], id)); for (let y = 0; y < FRAME_H; y++) if (px[y * FRAME_W] || px[y * FRAME_W + FRAME_W - 1]) cutOff.add(id); if (px.subarray(0, FRAME_W).some(Boolean)) cutOff.add(id); } expect([...cutOff]).toEqual([]);
    // Thousands of drawings, slow on a busy computer.
  }, 30_000);
  it('builds the snowman bit by bit, and leaves nothing behind', () => { const snow = (t: number) => { let n = 0; drawOtter('snow', frame(t)).forEach((v, i) => { if ((v === 6 || v === 14) && i % SIZE > 32) n++; }); return n; }, sizes = [1, 3, 5, 8.4, 11.4].map(snow); expect([...sizes].sort((a, b) => a - b)).toEqual(sizes); expect(sizes.at(-1)).toBeGreaterThan(180); expect(snow(SNOW.end)).toBeLessThan(4); for (let t = 0; t < 23; t += 0.03) expect(Math.abs(aside(t + 0.03) - aside(t))).toBeLessThanOrEqual(1); });
});

describe('playing', () => {
  const live = (toys: string[]) => { const seen: string[] = []; for (const seed of [3, 7, 11]) { const b = new Behaviour(seeded(seed)); b.x = 900; b.y = 1000; let was = ''; for (let i = 0; i < 40_000; i++) { b.tick(0.1, area, { ...free, toys }); const now = b.mood === 'snow' ? 'winter.snowman' : (b.thing ?? ''); if (b.mood === 'play') expect(b.thing).not.toBeNull(); if (now && now !== was) seen.push(now); was = now; if (now) expect(b.side).toBe('floor'); } } return seen; };
  it('uses only the toys that are on, and all of them in turn', () => { expect(live([])).toEqual([]); const all = startSet('winter').slice(3), seen = live(all); expect(new Set(seen)).toEqual(new Set(all)); expect(seen.length).toBeLessThan(400); expect(new Set(live(['summer.fan']))).toEqual(new Set(['summer.fan'])); expect(new Set(live(['winter.snowman']))).toEqual(new Set(['winter.snowman'])); });
  it('shows the toy it is asked for from start to end, also from a wall, and stops for a tap', () => {
    const b = new Behaviour(seeded(4)); b.x = 60; b.y = 500; b.side = 'left'; b.perform('play', area, 'spring.kite'); let on = 0; for (let i = 0; i < 300; i++) { b.tick(0.1, area, { ...free, still: true }); if (b.mood === 'play') { on += 0.1; expect(b.thing).toBe('spring.kite'); } } expect(on).toBeGreaterThan(PLAY - 0.3); expect(on).toBeLessThan(PLAY + 0.3);
    b.perform('play', area, 'winter.snowman'); for (let i = 0; i < 30; i++) b.tick(0.1, area, free); expect(b.mood).toBe('snow'); b.tap(); b.tick(0.1, area, { ...free, still: true }); expect(b.mood).not.toBe('snow'); expect(b.thing).toBeNull();
  });
});

describe('asking for it', () => {
  it('shows a toy by name, and only when that is the whole request', () => {
    for (const [t, id] of [['show me your kite', 'spring.kite'], ['Can you play with the sledge?', 'winter.sledge'], ['drink some hot chocolate', 'winter.cocoa'], ['blow bubbles', 'spring.bubbles'], ['open the present', 'festive.gift'], ['Quibbit, please show me the penguin', 'winter.penguin']] as const) expect(trick(t, 'Quibbit')?.thing, t).toBe(id);
    for (const t of ['show me how to fly a kite with my son', 'I ate an apple', 'show me my notes', 'have a meeting', 'show me your friend', 'use the present perfect']) expect(trick(t, 'Quibbit')?.thing, t).toBeUndefined(); expect(trick('play with the ball', 'Quibbit')?.mood).toBe('ball'); expect(trick('build a snowman', 'Quibbit')?.mood).toBe('snow');
  });
  it('changes its look and its clothes', () => {
    const change = (t: string, s = defaultSettings) => wish(t, s)?.change; for (const [t, look] of [['wear the summer look', 'summer'], ['change to your autumn outfit', 'autumn'], ['party look', 'festive'], ['dress up for winter', 'winter'], ['Can you wear your rainy clothes?', 'rainy'], ['go back to your normal look', 'normal'], ['dress for the season', 'season']] as const) expect(change(t), t).toEqual({ look });
    expect(change('put on your red bobble hat')).toEqual({ look: 'winter', things: { winter: toggle(startSet('winter'), 'winter.bobble') } }); expect(change('put on your winter hat')).toEqual({ look: 'winter' }); expect(change('take off your hat', dressed('summer'))).toEqual({ things: { summer: startSet('summer').slice(1) } }); expect(change('put on your hat', dressed('summer', { summer: [] }))).toEqual({ things: { summer: ['summer.straw'] } }); expect(change('take off your hat')).toEqual({}); expect(change('wear your sunglasses', dressed('summer'))!.things!.summer).toContain('summer.shades');
    for (const t of ['I need to buy a hat', 'put on some music', 'take off at nine', 'get a good look', 'wear a mask to work tomorrow', 'take the bus', 'put the milk on my list']) expect(wish(t, defaultSettings), t).toBeNull();
  });
  it('is not unsure between two things', () => { expect(named('friend', true)).toBeNull(); expect(named('lamp', true)?.id).toBe('festive.lamp'); expect(named('ab', true)).toBeNull(); });
});
