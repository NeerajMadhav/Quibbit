/** Patterns come from what someone really does, are used to help, and are never guessed from too little. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { patternRequest } from '../../src/features/insight/service.ts';
import { HabitService } from '../../src/features/memory/habits.ts';
import { parseRequest } from '../../src/features/reminders/parse.ts';
import { openDatabase, type Db } from '../../src/storage/database.ts';

/** A Tuesday evening. */
const now = new Date(2026, 11, 29, 20).getTime(), at = (back: number, h: number, m = 0) => new Date(2026, 11, 29 - back, h, m).getTime(); let folder = '', db: Db, h: HabitService;
const set = (message: string, dueAt: number, state = 'done', repeat = 'none') => db.prepare("INSERT INTO reminders (message, due_at, time_zone, repeat, state, set_at) VALUES (?,?,'UTC',?,?,?)").run(message, dueAt, repeat, state, dueAt - 3_600_000);
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'quibbit-pattern-')); db = openDatabase(folder).db; h = new HabitService(db); }); afterEach(() => { db.close(); rmSync(folder, { recursive: true, force: true }); });

describe('patterns', () => {
  it('sees a reminder set by hand every day, and its words really make it repeat', () => { for (const d of [0, 1, 2, 3]) set(d % 2 ? 'Take my medicine' : 'take medicine', at(d, 9, d * 5)); const [a] = h.again(now); expect(a!.say).toMatch(/^remind me to take (?:my )?medicine every day at 9:\d\d AM$/); expect(parseRequest(a!.say, now)).toMatchObject({ kind: 'reminder', repeat: 'daily' }); expect(h.list(now)[0]!.text).toMatch(/You set “take (?:my )?medicine” 4 times/); });
  it('knows workdays and one day of the week', () => { for (const d of [0, 1, 4, 5, 6]) set('Team call', at(d, 10)); for (const d of [2, 9, 16]) set('Call mom', at(d, 18, 30)); const say = h.again(now).map((x) => x.say); expect(say).toContain('remind me to team call every weekday at 10:00 AM'); expect(say).toContain('remind me to call mom every Sunday at 6:30 PM'); expect(parseRequest('remind me to call mom every Sunday at 6:30 PM', now)).toMatchObject({ repeat: 'weekly' }); });
  it('claims nothing from too little, from different times, from long ago or from cancelled ones', () => { set('Gym', at(0, 9)); set('Gym', at(1, 9)); [8, 12, 16, 20].forEach((x, i) => set('Tea', at(i, x))); for (const d of [30, 31, 32, 33]) set('Old', at(d, 9)); for (const d of [0, 1, 2]) set('No', at(d, 9), 'cancelled'); for (let i = 0; i < 5; i++) set('Once', at(1, 9, i)); expect(h.again(now)).toEqual([]); });
  it('is quiet when it repeats already, or when one is still coming', () => { for (const d of [0, 1, 2, 3]) { set('Medicine', at(d, 9)); set('Stretch', at(d, 11)); } set('medicine', at(-1, 9), 'scheduled', 'daily'); set('Stretch', at(-1, 11), 'scheduled'); expect(h.again(now)).toEqual([]); });
  it('can be forgotten', () => { for (const d of [0, 1, 2]) set('Medicine', at(d, 9)); h.forget(h.again(now)[0]!.key, now); expect(h.again(now)).toEqual([]); });
  it('offers a routine at its usual time, once a day', () => { const did = (t: number) => db.prepare("INSERT INTO activity (at, kind, ref, title, detail) VALUES (?, 'focus', NULL, 'Focus session', '')").run(t); for (const d of [1, 2, 3, 4]) did(at(d, 10, 15)); expect(h.routine(at(0, 10))!.say).toBe('focus'); expect(h.routine(at(0, 15))).toBeNull(); did(at(0, 9)); expect(h.routine(at(0, 10))).toBeNull(); });
  it.each(['what patterns do you see?', 'Do you see any patterns?', 'what are my habits', 'what do I usually do', 'have you noticed any patterns in my days', 'show me my habits', 'what have you noticed about me?', 'my routine'])('hears "%s"', (t) => expect(patternRequest(t)).toBe(true));
  it.each(['what is a design pattern', 'explain regex patterns', 'habits of successful people', 'I want to build better habits', 'what do I usually do wrong in interviews'])('leaves "%s" alone', (t) => expect(patternRequest(t)).toBe(false));
});
