/** Whole small conversations, as people really type them: misspelled, in half sentences, pointing at what was said before. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ModelRouter } from '../../src/ai/router.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { InsightService } from '../../src/features/insight/service.ts';
import { HistoryService } from '../../src/features/history/service.ts';
import { DiaryService } from '../../src/features/pet/diary.ts';
import { levelNow } from '../../src/features/pet/levels.ts';
import { TopicService } from '../../src/features/coach/topics.ts';
import { lively, one } from '../../src/shared/words.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import type { ChatMessage, Settings } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';

let folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], reminders: ReminderService, notes: NoteService, chat: ConversationService, changed: Partial<Settings>, opened: string[], topics: string[], asked: number;
/** A Monday, seven past ten in the morning. */
const now = new Date(2026, 11, 28, 10, 7).getTime();
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-every-')); db = openDatabase(folder).db; out = []; changed = {}; opened = []; topics = []; asked = 0;
  const fake = () => ({ id: 'builtin' as const, local: true, chat: async (_r: unknown, on: (t: string) => void) => { asked++; on('Nice words here today.'); return 'Nice words here today.'; } });
  const router = new ModelRouter({ settings: () => defaultSettings, key: async () => '', builtin: fake, ollama: fake, online: fake, modelPath: () => ({ path: 'x', basic: true, label: 'm' }) } as never);
  reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db);
  chat = new ConversationService({ db, reminders, notes, memory: new MemoryService(db), router, settings: () => defaultSettings, now: () => now, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: (c) => { changed = { ...changed, ...c }; }, mistake: () => null, rename: () => {}, open: (p) => opened.push(p), topic: (t) => topics.push(t), diary: () => 'I slept.' } });
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (...all: string[]) => { for (const t of all) await chat.handle(t); return out.at(-1)!.text; };
const set = () => reminders.list().map((r) => `${new Date(r.dueAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} ${r.message}`);
const list = () => notes.todos().filter((t) => !t.done).map((t) => t.text);

describe('lists and reminders by chat', () => {
  it.each<[string[], string[]]>([
    [['addd this into todo bingo milk curd vegiess'], ['Bingo', 'Milk', 'Curd', 'Veggies']], [['add milk into my todo'], ['Milk']], [['add this to my todo list: call mom, pay rent'], ['Call mom', 'Pay rent']], [['put eggs and bread in my shopping list'], ['Eggs', 'Bread']],
    [['i need to call the bank', 'add this to my list'], ['Call the bank']], [['add this to my list'], []], [['i have two reports to write and a few emails to send'], ['Write two reports', 'Send a few emails']], [['add 2 meetings to my todo and call john to the list'], ['2 meetings', 'Call john']], [['add brown bread milk eggs to my list'], ['Brown bread', 'Milk', 'Eggs']],
    [['add milk to my list', 'change milk to curd'], ['Curd']], [['add buy milk to my list', 'update the todo milk to oat milk'], ['Oat milk']], [['add gym to my list', 'mark gym as done'], []], [['i have no idea what to do'], []], [['change my mind to happy'], []],
  ])('%j', async (talk, want) => { await say(...talk); expect(list()).toEqual(want); });
  it('changes a to-do back with one undo', async () => { await say('add milk to my list', 'change milk to curd', 'undo'); expect(list()).toEqual(['Milk']); });
  it('plans a day thing by thing', async () => {
    expect(await say('can you help me plan my day')).toMatch(/plate/); expect(await say('i have tasks to do and few calls to make and need to goout for shopping')).toMatch(/When will you make a few calls\?$/);
    expect(await say('at 4')).toMatch(/go shopping\?$/); await say('no time yet'); expect(list()).toEqual(['Make a few calls', 'Go shopping']); expect(set()).toEqual(['Mon 4:00 PM Make a few calls']);
  });
  it('lets them name another thing first, and stop', async () => { await say('help me plan my day', 'call mom at 5, finish the report and gym', 'gym at 7 pm', 'that’s all'); expect(set()).toEqual(['Mon 5:00 PM Call mom', 'Mon 7:00 PM Gym']); });
  it('answers a question in the middle of a plan', async () => { expect(await say('help me plan my day', 'what can you do?')).toMatch(/speak better English/); expect(list()).toEqual([]); });
  it('knows what "it" is in a reminder', async () => { await say('add gym to my list', 'remind me about it at 6 pm'); expect(set()).toEqual(['Mon 6:00 PM Gym']); });
  it('reads slips of the finger', async () => { await say('set a remainder for tomorow 9am to pay rent'); expect(set()).toEqual(['Tue 9:00 AM Pay rent']); });
  it('never lets the model answer a request it did not understand', async () => { await say('update the whole reminder thingy somehow'); expect(asked).toBe(0); });
});
describe('this conversation', () => {
  it('goes back one answer at a time', async () => { expect(await say('what is a noun', 'i love cricket', 'what did you say for my previous qns')).toMatch(/“i love cricket” And I said: /); expect(await say('before that')).toMatch(/“what is a noun”/); expect(await say('and before that')).toMatch(/as far back/); });
  it('understands the full question without having looked back first', async () => { expect(await say('what is a noun', 'i love cricket', 'what did you say before that')).toMatch(/“what is a noun” And I said: /); });
  it('knows what they said and talked about', async () => { expect(await say('i love cricket', 'what did i ask before')).toBe('You said: “i love cricket”'); expect(await say('it is fun', 'what were we talking about?')).toMatch(/“i love cricket” and then “it is fun”/); });
  it('has nothing to look back on in a new chat', async () => { expect(await say('what did you say before')).toMatch(/just started/); });
});
describe('about itself and the app', () => {
  it.each([['what are your capabilitis', /English/], ['okay so tell me regarding the features that you have', /English/], ['how do you actually work', /voice into text/], ['one of the camp buildings that you have', /English/], ['How reliable are you?', /exact/], ['can you tell me what all you can do', /English/], ['what am i good at', /know you well enough/], ['what did you do today', /slept/]])('%s', async (t, re) => { expect(await say(t)).toMatch(re); expect(asked).toBe(0); });
  it.each([['be hyperactive', { activity: 'hyper', quiet: false }], ['be bigger', { size: 4 }], ['be tiny', { size: 1 }], ['switch to dark mode', { theme: 'dark' }], ['turn off the sounds', { sounds: false }]])('%s', async (t, want) => { await say(t); expect(changed).toEqual(want); });
  it('opens pages and keeps practice topics', async () => { await say('open settings', 'show me my history', 'open my notes page', 'add climate change to my practice topics'); expect(opened).toEqual(['settings', 'history', 'notes']); expect(topics).toEqual(['Climate change']); expect(list()).toEqual([]); });
  it('mentions real things in a greeting', async () => { notes.addTodo('Call mom'); const l = [await say('hi'), await say('hello')]; expect(l.some((x) => /call mom/.test(x))).toBe(true); });
});
describe('data about the day', () => {
  it('draws insights only from real counts', () => {
    const add = db.prepare('INSERT INTO activity (at, kind, title, detail) VALUES (?,?,?,?)'); expect(new InsightService(db).build(30, 8, now).enough).toBe(false);
    for (let i = 0; i < 6; i++) { add.run(now - i * 86_400_000, 'todo', 'Added a to-do', 'x'); add.run(now - i * 86_400_000, 'todo', 'Finished a to-do', 'x'); } const i = new InsightService(db).build(30, 8, now);
    expect(i.enough).toBe(true); expect(i.strengths.map((s) => s.title)).toContain('You finish what you plan'); expect(i.strengths[0]!.detail).toBe('6 of 6 to-dos done.'); expect(i.improve.map((s) => s.title)).toContain('You have not practised speaking yet'); expect(i.tiles[0]).toMatchObject({ text: '6' }); expect(i.daily.at(-1)!.done).toBe(1);
  });
  it('writes the otter’s diary, joins what belongs together, and stays small', () => {
    const d = new DiaryService(db); let at = now; const saw = (m: Parameters<DiaryService['saw']>[0], s: number) => { for (let i = 0; i <= s; i++) { d.saw(m, 'floor', null, at); at += 1000; } };
    saw('walk', 10); saw('idle', 3); saw('walk', 10); saw('sleep', 100); saw('idle', 2); saw('dance', 5); d.save(); saw('dance', 5); const l = d.list(0);
    expect(l.items.map((x) => x.what)).toEqual(['Danced', 'Slept', 'Went for a walk']); expect(l.items[0]!.until - l.items[0]!.at).toBeGreaterThan(9000); expect(l.sums[0]).toMatchObject({ what: 'Slept' }); expect(d.list(0, { from: at + 1 }).total).toBe(0);
    expect(d.download({}, 'csv')).toMatch(/^\uFEFF"Date","Time","How long","What it did","Details"/); expect(d.download({}, 'txt')).toMatch(/Slept \(\d+ (?:min|sec)\)/); d.prune(at + 31 * 86_400_000); expect(d.list(0).total).toBe(0);
  });
  it('keeps a yawn, a few steps to its ball and a look up out of the diary, also when it is saved in between', () => {
    const d = new DiaryService(db); let at = now; const saw = (m: Parameters<DiaryService['saw']>[0], s: number) => { for (let i = 0; i <= s; i++) { d.saw(m, 'floor', null, at); at += 1000; } };
    saw('read', 60); d.save(); saw('curious', 4); saw('read', 60); d.save(); saw('yawn', 3); saw('ball', 3); saw('walk', 4); saw('ball', 3); saw('run', 3); saw('ball', 3); saw('walk', 20); const l = d.list(0);
    expect(l.items.map((x) => x.what)).toEqual(['Went for a walk', 'Kicked its ball', 'Read a book']); expect((l.items[2]!.until - l.items[2]!.at) / 1000).toBeGreaterThan(120);
  });
  it('filters the history between two days', () => { const h = new HistoryService(db); for (let i = 0; i < 5; i++) h.add('note', 'Note', `day ${i}`, now - i * 86_400_000); expect(h.list('', 'all', 0, { from: now - 3 * 86_400_000, until: now - 86_400_000 + 1 }).items.map((x) => x.detail)).toEqual(['day 1', 'day 2', 'day 3']); });
  it('keeps own practice topics and finds fresh ones', async () => {
    const t = new TopicService(db, { places: async () => [{ where: 'local', basic: true, label: '' }], chat: async () => '' }, () => 0.4); t.add('My startup', 'interview'); expect(() => t.add('my startup', 'interview')).toThrow(/already/); const back = t.remove(t.own()[0]!.id)!; expect(t.own()).toEqual([]); back(); expect(t.own()[0]!.topic).toBe('My startup');
    const l = await t.fresh('casual', ['chess'], true); expect(l).toHaveLength(6); expect(l[0]).toMatch(/chess/);
  });
  it('chooses levels by the time of day', () => { const at = (h: number) => new Date(2026, 11, 28, h); expect([levelNow('auto', at(23), false), levelNow('auto', at(10), true), levelNow('auto', at(18), false), levelNow('hyper', at(3), true)]).toEqual(['sleepy', 'calm', 'playful', 'hyper']); });
  it('never says the same small thing twice in a row', () => { lively(Math.random); try { const l = Array.from({ length: 40 }, () => one(['a', 'b', 'c'])); expect(l.some((x, i) => x === l[i + 1])).toBe(false); expect(new Set(l).size).toBe(3); } finally { lively(null); } });
});
