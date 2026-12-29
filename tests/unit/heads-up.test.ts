/** "Get ready" comes some minutes before a reminder, once, and the reminder itself still comes on time. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/storage/database.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';

const MIN = 60_000, T0 = new Date(2026, 0, 5, 10, 0).getTime();
let folder: string, db: Db, now: number, log: string[], can: boolean, musts: boolean[], minutes: number, r: ReminderService;
const build = () => new ReminderService(db, (due) => log.push(...due.map((d) => `now ${d.message}`)), () => now, { minutes: () => minutes, show: (soon, m, must) => { musts.push(must); if (can) log.push(`in ${m}: ${soon.map((s) => s.message).join(' + ')}`); return can; } });
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'quibbit-ahead-')); db = openDatabase(folder).db; now = T0; log = []; can = true; musts = []; minutes = 10; r = build(); });
afterEach(() => { r.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
/** Looks every 15 seconds, as the real clock does. */
const until = (m: number) => { for (; now <= T0 + m * MIN; now += 15_000) r.check(); };
const add = (message: string, m: number, repeat: 'none' | 'daily' = 'none') => r.save({ message, dueAt: T0 + m * MIN, repeat });

it('tells ten minutes before, and again on time', () => { add('Call mum', 60); until(49); expect(log).toEqual([]); until(61); expect(log).toEqual(['in 10: Call mum', 'now Call mum']); });
it('gives a shorter one when it was set shortly before, and none when it is almost time', () => { add('Stretch', 10); add('Tea', 4); until(11); expect(log).toEqual(['now Tea', 'in 5: Stretch', 'now Stretch']); });
it('follows the setting, also when it is off', () => { minutes = 0; add('A', 40); until(41); minutes = 30; add('B', 100); until(101); expect(log).toEqual(['now A', 'in 30: B', 'now B']); });
it('has none for alarms, timers and nudges, and not a second one beside a nudge', () => { add('Wake up', 60); add('Your time is up', 61); add('Meeting', 90); add('Meeting (in 10 minutes)', 80); until(91); expect(log).toEqual(['now Wake up', 'now Your time is up', 'now Meeting (in 10 minutes)', 'now Meeting']); });
it('comes again for a changed time and for every repeat, but not after ten more minutes', () => {
  const a = add('Gym', 30, 'daily'); until(25); r.save({ id: a.id, message: 'Gym', dueAt: T0 + 60 * MIN, repeat: 'daily' }); until(61); expect(log).toEqual(['in 10: Gym', 'in 10: Gym', 'now Gym']); log = [];
  r.act(a.id, 'snooze'); until(75); expect(log).toEqual(['now Gym']); r.act(r.list().find((x) => x.repeat === 'none')!.id, 'done'); log = []; now = T0 + (24 * 60 + 45) * MIN; until(24 * 60 + 61); expect(log).toEqual(['in 10: Gym', 'now Gym']);
});
it('waits until it can be seen, tells the real minutes, and survives a restart', () => { can = false; add('Demo', 60); until(53); expect(musts.at(0)).toBe(false); expect(musts.at(-1)).toBe(true); expect(log).toEqual([]); can = true; r.stop(); r = build(); r.start(); expect(log).toEqual(['in 7: Demo']); r.start(); expect(log).toHaveLength(1); });
it('puts things at the same time together', () => { add('Pack', 60); add('Leave', 60); until(51); expect(log).toEqual(['in 10: Pack + Leave']); });
