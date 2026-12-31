/** Talks as real people have them: first-time users, returning users, typos, odd input, and sentences that must not set off a rule. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Provider } from '../../src/ai/provider.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { english } from '../../src/features/conversation/english.ts';
import { small, spelled } from '../../src/features/conversation/small.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import type { ChatMessage, Settings } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';

let folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], asked: number, basic: boolean, settings: Settings, reminders: ReminderService, notes: NoteService, chat: ConversationService;
const now = new Date(2026, 11, 26, 10).getTime(), ANSWER = 'Nice words here today.';
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-talk-')); db = openDatabase(folder).db; out = []; asked = 0; basic = true; settings = { ...defaultSettings, name: 'Neha' };
  const fake = (id: Provider['id']): Provider => ({ id, local: true, chat: async (_r, on) => { asked++; on(ANSWER); return ANSWER; } });
  const router = new ModelRouter({ settings: () => settings, key: async () => '', builtin: () => fake('builtin'), ollama: () => fake('ollama'), server: () => fake('ollama'), online: () => fake('online'), modelPath: () => ({ path: 'x', basic, label: 'm' }) });
  reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db);
  chat = new ConversationService({ db, reminders, notes, memory: new MemoryService(db), router, settings: () => settings, now: () => now, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: (s) => { settings = { ...settings, ...s }; }, mistake: () => null, rename: () => {}, failed: () => {} } });
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (t: string) => { await chat.handle(t); return out.at(-1)!.text; };
const around = { before: '', name: '', turn: 0, heavy: false, basic: true };

describe('small talk and spelling', () => {
  it.each([['hw r u', 'how are you'], ['what can u do 4 me', 'what can you do for me'], ['remind me 5', 'remind me at 5']])('reads "%s"', (a, b) => expect(spelled(a).toLowerCase()).toBe(b));
  it.each([['....', /still here/], ['stop', /Okay/], ['you are so cute', /sweet|thank you/], ['i need a break', /take one/], ['delete everything', /Settings/], ['can we talk?', /all ears/]])('answers "%s" by itself', (t, a) => expect(small(t, around)?.say).toMatch(a));
  it.each(['The story was boring', 'My boss said good job to me', 'We stopped for tea on the way', 'She is very smart', 'My friend is sorry about it', 'Great, I will do that tomorrow', 'We need a break room at work', 'I like music a lot'])('leaves "%s" to the talk', (t) => expect(small(t, around)).toBeNull());
  it('leaves stories to a strong model, and helps a small one', () => { expect(small('tell me a story', { ...around, basic: false })).toBeNull(); expect(small('tell me a story', around)).not.toBeNull(); });
});

describe('questions about English', () => {
  it.each([['how to pronounce comfortable', /comfortable/], ['is it much or many people', /many emails/], ['explain present perfect tense', /have finished/], ['I have doubt in tenses', /habit/], ['I feel shy to speak in english', /love mistakes/], ['how can I improve my vocabulary', /one word a day/], ["let's do a role play", /scene/], ['how to say it in better way: I want leave tomorrow', /want to take leave/]])('answers "%s"', (t, a) => expect(english(t)?.say).toMatch(a));
  it.each(['I play cricket with my son', 'He has an interview on Monday', 'My weather app is broken', 'I was tense before the call', 'The past year was good'])('leaves "%s" alone', (t) => expect(english(t)).toBeNull());
});

describe('a whole conversation', () => {
  it('learns the name, says it back, and is not fooled by "call me later"', async () => {
    expect(await say('my name is Rahul')).toMatch(/Nice to meet you, Rahul/); expect(await say("what's my name")).toBe('You’re Rahul, of course!'); await say('call me later'); expect(settings.name).toBe('Rahul'); await say('call me when you are ready'); expect(settings.name).toBe('Rahul');
  });
  it('tells another joke, and greets however it is written', async () => { const a = await say('tell me a joke'), b = await say('another one'); expect(asked).toBe(0); expect(b).not.toBe(a); expect(await say('HELLO??')).toMatch(/Neha/); expect(await say('hey quibbit good morning')).toMatch(/Neha/); });
  it('finds a note, and brings back what was removed', async () => {
    await say('note: Project deadline is January 15'); await say('note: wifi code is on the fridge'); expect(await say("what's in my note about the deadline")).toContain('January 15'); expect(await say('find the wifi note')).toContain('fridge'); expect(await say('find my note about cats')).toMatch(/can’t find/);
    await say('remind me at 9 pm to take medicine'); await say('delete the medicine reminder'); await say('yes delete it'); expect(reminders.list()).toHaveLength(0); await say('bring it back'); expect(reminders.list()).toHaveLength(1);
  });
  it('says so when a day does not exist, and keeps the task', async () => { expect(await say('remind me on 31st february to pay rent')).toMatch(/isn’t in the calendar/); await say('tomorrow at 5 pm'); expect(reminders.list()[0]).toMatchObject({ message: 'Pay rent' }); });
  it('answers a question while it waits for a detail, and does not save the question', async () => { await say('remind me'); expect(await say('what can you do for me?')).toMatch(/speak better English/); expect(reminders.list()).toHaveLength(0); });
  it('writes the real date in the note of a reminder', async () => { await say('remind me at 6 pm to call mom'); expect(notes.notes()[0]!.text).toBe('Reminder for Saturday, December 26 at 6:00 PM'); });
  it('knows what "it" is right after a reminder', async () => { await say('can you like remind me to drink water at four'); expect(reminders.list()[0]!.message).toBe('Drink water'); expect(await say('cancel it')).toMatch(/Shall I remove the reminder “Drink water”/); await say('yes'); expect(reminders.list()).toHaveLength(0); });
  it('repeats the last words, spells, celebrates and comforts', async () => { await say('I like tea'); expect(await say('what did i just say')).toBe('You said: “I like tea”'); expect(await say('how do you spell necessary')).toBe('Necessary: N, E, C, E, S, S, A, R, Y.'); expect(await say('I passed my exam')).toMatch(/Congrat|wonderful/); expect(await say('my dog died')).toMatch(/sorry|hard|not alone/i); expect(await say('good night quibbit')).toMatch(/Good night/); });
  it('says how it goes, never "undefined"', async () => { expect(await say('how am I doing')).not.toMatch(/undefined/); expect(out.at(-1)!.card?.type).toBe('report'); });
  it('keeps the half of the day when only the hour changes', async () => { await say('remind me to call mom at 6 pm'); await say('change my mom reminder to 11'); expect(new Date(reminders.list()[0]!.dueAt).getHours()).toBe(23); await say('change my mom reminder to 11 am'); expect(new Date(reminders.list()[0]!.dueAt).getHours()).toBe(11); await say('remind me tomorrow at 8 am to run'); await say('change the run reminder to 9'); expect(new Date(reminders.list().find((r) => r.message === 'Run')!.dueAt)).toEqual(new Date(2026, 11, 27, 9)); });
  it('asks before it ticks off a thing that is only half done', async () => { await say('add buy fish and chips to my list'); expect(await say('I finished the fish')).toMatch(/Is all of it done/); expect(notes.todos()[0]!.done).toBe(false); await say('Not yet'); expect(notes.todos()[0]!.done).toBe(false); await say('Mark Buy fish and chips as done'); expect(notes.todos()[0]!.done).toBe(true); });
  it('stays kind when a small model would not', async () => { await say('I had a bad day at work'); expect(await say('my manager shouted at me in front of everyone')).toMatch(/Your manager shouted at you in front of everyone\. .*\?/); expect(asked).toBe(0); });
  it.each(['I want to change my job', 'My look has changed since college', 'I told him how old are you is a rude question', 'I have to say no to my boss tomorrow'])('sends "%s" to the model', async (t) => { await say(t); expect(asked + Number(/\?|!/.test(out.at(-1)!.text))).toBeGreaterThan(0); expect(out.at(-1)!.card).toBeNull(); });
});
