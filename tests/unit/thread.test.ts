/** Closing the app in the middle of something loses nothing: the conversation goes on where it stopped. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Provider } from '../../src/ai/provider.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { wantsBack } from '../../src/features/conversation/thread.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import { openDatabase, type Db } from '../../src/storage/database.ts';

const HOUR = 3_600_000; let folder = '', db: Db, now = 0, chat: ConversationService, reminders: ReminderService, notes: NoteService, out: { text: string; card: any }[] = [], asked = 0;
const fake = (): Provider => ({ id: 'builtin', local: true, chat: async (_r, on) => { asked++; on('Nice words here today.'); return 'Nice words here today.'; } });
/** The same data, a new app. */
const restart = (later = 0) => {
  now += later; reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db);
  chat = new ConversationService({ db, reminders, notes, memory: new MemoryService(db), settings: () => defaultSettings, now: () => now, router: new ModelRouter({ settings: () => defaultSettings, key: async () => '', builtin: fake, ollama: fake, server: fake, online: fake, modelPath: () => ({ path: 'x', basic: true, label: 'm' }) }), out: { message: (m: any) => { if (m.role === 'assistant') out.push(m); }, partial: () => {}, face: () => {}, speak: () => {}, idle: () => {}, changed: () => {}, practice: () => {}, perform: () => {}, feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: () => {}, mistake: () => null, rename: () => {}, failed: (e: unknown) => { throw e; } } as any });
};
const say = async (t: string) => { now += 5000; out = []; await chat.handle(t); return out.map((m) => m.text).join('\n'); };
beforeEach(() => { db = openDatabase(folder = mkdtempSync(join(tmpdir(), 'quibbit-thread-'))).db; now = new Date(2026, 11, 29, 10, 0).getTime(); asked = 0; restart(); });
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });

describe('goes on where it stopped', () => {
  it.each(['continue', 'go on', 'where were we?', 'where did we leave off', 'Let’s continue where we left off', 'can we pick up where we left off', 'ok continue our last conversation please', 'resume', 'continue from where we stopped', 'carry on with it'])('"%s"', (t) => expect(wantsBack(t)).not.toBeNull());
  it.each(['continue the project report', 'I want to go on a trip', 'where was he', 'go on holiday', 'how do I continue a git rebase', 'resume tips for a developer'])('not "%s"', (t) => expect(wantsBack(t)).toBeNull());
  it('a reminder that still needed its time', async () => { expect(await say('remind me to call the bank')).toMatch(/when|what time/i); restart(HOUR); await say('at 5 pm'); expect(reminders.list().map((r) => [r.message.toLowerCase(), new Date(r.dueAt).getHours()])).toEqual([['call the bank', 17]]); });
  it('a quiz question', async () => { const q = await say('quiz me'); expect(q.length).toBeGreaterThan(10); restart(HOUR); const again = await say('where were we?'); expect(again).toContain('Let’s go on! I asked: '); expect(again).toContain(q.slice(0, 40)); expect(await say('continue')).not.toMatch(/I asked: Let’s go on/); await say('I don’t know'); expect(asked).toBe(0); });
  it('a talk about the day, at the same step', async () => { await say('let’s look back on my day'); const second = await say('Good'); restart(60_000); await say('I finished my report'); expect(out[0]!.text).not.toBe(second); expect(asked).toBe(0); });
  it('more about a topic', async () => { await say('What is an API?'); restart(HOUR); const more = await say('continue'); expect(more).toMatch(/API|program/i); expect(asked).toBe(0); });
  it('a message the app was closed on is answered', async () => { chat.add('user', 'What is the capital of Australia?'); restart(HOUR); expect(await say('continue')).toContain('Canberra'); expect(await say('where were we')).toMatch(/You said: “What is the capital/); });
  it('hours later a new message is something new, and the old question can still come back', async () => { const q = await say('remind me to call the bank'); restart(9 * HOUR); await say('What is an API?'); expect(reminders.list()).toHaveLength(0); restart(); db.exec("DELETE FROM settings WHERE key='thread'"); await say('remind me to call the bank'); restart(9 * HOUR); expect(chat.openThread()).toBe(q); expect(await say('let’s continue')).toContain(q); await say('tomorrow at 9 am'); expect(reminders.list()).toHaveLength(1); expect(chat.openThread()).toBeNull(); restart(); expect(chat.openThread()).toBeNull(); });
  it('the same while the app stays open overnight', async () => { await say('remind me to call the bank'); now += 9 * HOUR; await say('hello'); expect(reminders.list()).toHaveLength(0); });
  it('never deletes something because of a late yes', async () => { notes.addTodo('buy milk'); await say('delete buy milk from my list'); const before = notes.todos().length; restart(HOUR); await say('yes'); expect(notes.todos()).toHaveLength(before); });
  it('clearing the chat clears it too, and damaged data is ignored', async () => { await say('remind me to call the bank'); chat.clear(); restart(); expect(chat.openThread()).toBeNull(); db.exec(`INSERT INTO settings (key, value) VALUES ('thread','{"at":1,"state":')`); restart(); db.exec(`UPDATE settings SET value='{"at":${now},"question":"x","options":[],"open":true,"state":{"pending":"no","game":{"answer":"x"}}}' WHERE key='thread'`); restart(); expect(await say('hello')).not.toBe(''); });
  it('tells its patterns, and one tap makes a repeated reminder come by itself', async () => { for (const d of [0, 1, 2, 3]) db.prepare("INSERT INTO reminders (message, due_at, time_zone, repeat, state, set_at) VALUES ('Take medicine',?,'UTC','none','done',?)").run(new Date(2026, 11, 29 - d, 9).getTime(), 0); expect(await say('what patterns do you see?')).toMatch(/You set “take medicine” 4 times[\s\S]*repeat/); const tap = out[0]!.card.options[0] as string; await say(tap); expect(reminders.list().map((r) => [r.message, r.repeat])).toEqual([['Take medicine', 'daily']]); expect(await say('do you see any patterns')).not.toMatch(/4 times/); expect(asked).toBe(0); });
  it('with nothing before, it simply starts', async () => { expect(await say('where were we?')).toMatch(/start/i); });
});
