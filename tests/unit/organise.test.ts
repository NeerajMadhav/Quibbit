/** Plans, lists and reminders said the way people really talk: half sentences, fillers, a change of mind, some by voice and some typed. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { falseClaim, ReplyShaper } from '../../src/ai/shape.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { itemsIn } from '../../src/features/conversation/todos.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import { things } from '../../src/shared/looks.ts';
import { tuneOf, tunes } from '../../src/shared/sounds.ts';
import type { ChatMessage } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';
import { FRAME_H, FRAME_W } from '../../src/shared/body.ts';
import { coloursOf, drawEffect } from '../../src/renderer/shared/effects.ts';
import { moods } from '../../src/renderer/shared/otter.ts';

let folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], signs: string[], renamed: string[], reminders: ReminderService, notes: NoteService, chat: ConversationService;
/** A Monday, seven past ten in the morning. */
const now = new Date(2026, 11, 28, 10, 7).getTime();
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-organise-')); db = openDatabase(folder).db; out = []; signs = []; renamed = [];
  const fake = (id: 'builtin' | 'ollama' | 'online') => ({ id, local: true, chat: async (_r: unknown, on: (t: string) => void) => { on('Nice words here today.'); return 'Nice words here today.'; } });
  const router = new ModelRouter({ settings: () => defaultSettings, key: async () => '', builtin: () => fake('builtin'), ollama: () => fake('ollama'), server: () => fake('ollama'), online: () => fake('online'), modelPath: () => ({ path: 'x', basic: true, label: 'm' }) });
  reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db);
  chat = new ConversationService({ db, reminders, notes, memory: new MemoryService(db), router, /* Without the automatic heads-up, so the nudge that is asked for is checked too. */ settings: () => ({ ...defaultSettings, headsUp: 0 }), now: () => now, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: () => {}, mistake: () => null, rename: (n) => renamed.push(n), effect: (n) => signs.push(n), failed: () => {} } });
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (...all: string[]) => { for (const t of all) await chat.handle(t); return out.at(-1)!.text; };
const set = () => reminders.list().map((r) => `${new Date(r.dueAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} ${r.message}${r.repeat === 'none' ? '' : ` (${r.repeat})`}`);
const list = () => notes.todos().filter((t) => !t.done).map((t) => t.text);

describe('plans become reminders', () => {
  it.each([
    ['I have a meeting at 2 o’clock, update and set me a reminder', 'Mon 2:00 PM Meeting'], ['i have a meeting tomorrow at 3pm with ravi', 'Tue 3:00 PM Meeting with ravi'], ['got a dentist appointment friday 10am', 'Fri 10:00 AM Dentist appointment'],
    ['um so like I have a uh team call at four thirty today', 'Mon 4:30 PM Team call'], ['anyway um i have like a meeting at 2 tomorrow with the design team, can you save it', 'Tue 2:00 PM Meeting with the design team'], ['meeting w/ client 4pm', 'Mon 4:00 PM Meeting with client'],
    ['dont forget I have yoga class every tuesday at 7pm', 'Tue 7:00 PM Yoga class (weekly)'], ['we’re having dinner with the smiths on saturday at 7', 'Sat 7:00 PM Dinner with the smiths'], ['my train leaves at 6:15 am tomorrow', 'Tue 6:15 AM Train'], ['I need to call the bank at 4', 'Mon 4:00 PM Call the bank'], ['the report is due friday 5pm', 'Fri 5:00 PM Report'], ['block 3 to 4 pm for deep work', 'Mon 3:00 PM Deep work'],
    ['um can you uh remind me to you know call my mom at like 6 pm', 'Mon 6:00 PM Call my mom'], ['hey so basically I was wondering if you could maybe set a reminder for tomorrow morning to uh take my medicine', 'Tue 9:00 AM Take my medicine'], ['remind 5pm gym', 'Mon 5:00 PM Gym'], ['in 20 mins tell me to check the oven', 'Mon 10:27 AM Check the oven'],
  ])('%s', async (said, saved) => { expect(await say(said)).toMatch(/^(?:Saved|Done)! /); expect(set()).toEqual([saved]); expect(notes.notes()).toHaveLength(1); });
  it.each(['he has a meeting at 2', 'I had a meeting at 9', 'I usually have lunch at 1', 'I go to the gym at 6 every day', 'I got a call from my sister', 'We have a big house with 3 rooms', 'I have two meetings every day and I hate it', 'the class was at 5', 'I have been working here for 5 years', 'do you have a meeting today?', 'add some salt to the soup, that’s how I cook'])('leaves talk alone: %s', async (t) => { await say(t); expect(set()).toEqual([]); expect(list()).toEqual([]); });
  it('asks only for the time that is missing', async () => { expect(await say('I have a meeting tomorrow')).toMatch(/What time tomorrow/); await say('at 5 pm'); expect(set()).toEqual(['Tue 5:00 PM Meeting']); });
  it('follows a change of mind, and takes the nudge and the note along', async () => {
    await say('I have a meeting at 2', 'yes', 'actually make it 3'); expect(set()).toEqual(['Mon 2:50 PM Meeting (in 10 minutes)', 'Mon 3:00 PM Meeting']); expect(notes.notes().find((n) => n.title === 'Meeting')!.text).toMatch(/3:00 PM/);
    await say('my boss moved it to 4:30'); expect(set().at(-1)).toBe('Mon 4:30 PM Meeting'); await say('same time tomorrow too'); expect(set().at(-1)).toBe('Tue 4:30 PM Meeting');
  });
  it('moves and cancels by name', async () => { await say('meeting with hr at 4:30', 'the hr meeting got moved to 5'); expect(set()).toEqual(['Mon 5:00 PM Meeting with hr']); await say('my hr meeting is cancelled', 'yes'); expect(set()).toEqual([]); expect(notes.notes()[0]!.text).toMatch(/^Cancelled reminder/); await say('undo'); expect(set()).toEqual(['Mon 5:00 PM Meeting with hr']); });
  it('puts two halves of a sentence together', async () => { expect(await say('Can you help me set the reminder for two o’clock tomorrow?')).toMatch(/What is it about/); await say('meeting with a teammate regarding the project.'); expect(set()).toEqual(['Tue 2:00 PM Meeting with a teammate regarding the project']); expect(notes.notes().map((n) => n.title)).toEqual(['Meeting with a teammate regarding the project']); });
  it('answers when something is, and ticks what was done in its own words', async () => { await say('flight is on friday at 7 am', 'the flight got moved to 9'); expect(set()).toEqual(['Fri 9:00 AM Flight']); expect(await say('what time is my flight')).toMatch(/9:00 AM: flight/); await say('add book the hotel to my list', 'i booked the hotel'); expect(list()).toEqual([]); });
  it('keeps one of something said twice', async () => { await say('I have a meeting at 2'); expect(await say('I have a meeting at 2pm')).toMatch(/already have that one/); expect(set()).toHaveLength(1); });
  it('is kind when they are nervous, and still saves it', async () => { expect(await say('I have a job interview tomorrow at 10 am and I’m so nervous')).toMatch(/normal to feel nervous/); expect(set()).toEqual(['Tue 10:00 AM Job interview']); });
  it('does not take “later” for a new name', async () => { await say('I will call you later'); expect(renamed).toEqual([]); });
});

describe('one list, from many messages', () => {
  it('collects until they are done, whatever comes in between', async () => {
    await say('I need to create a to-do list', 'finish the report', 'um also call the plumber', 'what’s on my list', 'and like buy milk eggs and bread', 'I have a call with mom at 8 tonight', 'toothbrush'); expect(await say('thats it thanks')).toMatch(/your list is ready/);
    expect(list()).toEqual(['Finish the report', 'Call the plumber', 'Buy milk', 'Buy eggs', 'Buy bread', 'Toothbrush']); expect(set()).toEqual(['Mon 8:00 PM Call with mom']); expect(signs).toContain('ready'); await say('I like the sea'); expect(list()).toHaveLength(6);
  });
  it.each([
    ['my to do list for today: 1. email Sam 2. book tickets 3. gym', ['Email Sam', 'Book tickets', 'Gym']], ['todo:\n- wash car\n- fix bike\n- call dad', ['Wash car', 'Fix bike', 'Call dad']], ['so basically today i need to do laundry, clean the kitchen and uh pay rent', ['Do laundry', 'Clean the kitchen', 'Pay rent']],
    ['put eggs milk bread butter on my shopping list', ['Eggs', 'Milk', 'Bread', 'Butter']], ['add milk no wait add curd to my list', ['Curd']], ['create a shopping list with eggs, milk & bread', ['Eggs', 'Milk', 'Bread']], ['add um tomatoes and uh onions to the list', ['Tomatoes', 'Onions']], ['todo buy stamps', ['Buy stamps']], ['add fish and chips to my list', ['Fish and chips']], ['add talk to Sam and Priya to my list', ['Talk to Sam and Priya']],
  ])('%s', async (said, items) => { await say(said); expect(list()).toEqual(items); });
  it('starts a list from the middle of a talk', async () => { await say('ok and i also need to make a list for that', 'my updates, blockers and uh the new dates', 'also ask about leave', 'thats all'); expect(list()).toEqual(['My updates', 'Blockers', 'New dates', 'Ask about leave']); });
  it('never lets the model promise what only the rules can do', () => { for (const t of ['I’ll make a list for you.', 'Let’s set the reminder for tomorrow at 2:00 PM.', 'I’ll check in with you soon.', 'I’ve updated your list.']) expect(falseClaim(t), t).toBe(true); for (const t of ['I’ll make tea.', 'You can make a list of your ideas.', 'Let’s talk about it.']) expect(falseClaim(t), t).toBe(false); });
  it('closes a quote that was cut in half', () => { const s = new ReplyShaper(3, 'how do I say it', ''); expect(s.take('You can say, "I need more time."')).toBe('You can say, "I need more time."'); expect(s.take('Or try, "Could we move the date.')).toBe('Or try, "Could we move the date."'); });
  it('adds nothing twice', async () => { await say('add milk to my list'); expect(await say('add buy milk to my list')).toMatch(/already on your list/); expect(list()).toHaveLength(1); });
  it('ticks, asks, clears and removes in plain words', async () => { await say('add milk, eggs and gym to my list', 'I bought milk and eggs'); expect(list()).toEqual(['Gym']); expect(signs).toContain('tick'); expect(await say('did I add the gym')).toMatch(/^Yes/); expect(await say('clear the done ones')).toMatch(/Cleared 2/); await say('remove gym', 'yes'); expect(notes.todos()).toEqual([]); });
  it('offers a place for one thing, and takes no for an answer', async () => { expect(await say('I need to buy a gift for my sister')).toMatch(/Shall I put/); await say('no thanks'); expect(list()).toEqual([]); await say('I need to buy a gift for my sister', 'yes'); expect(list()).toEqual(['Buy a gift for my sister']); });
  it('understands “buy” when the microphone writes “by”', async () => { await say('I need to create a to-do list.', 'I’m by milk, eggs and bread.'); expect(list()).toEqual(['Buy milk', 'Buy eggs', 'Buy bread']); });
  it('keeps the last thing of a row apart', () => expect(itemsIn('slides, notes, and like the demo video')).toHaveLength(3));
});

describe('own sounds and effects', () => {
  it('gives every thing and every mood its own, none twice', () => { const need = [...things.map((t) => t.id), 'reminder', 'ring', 'todo', 'tick', 'note', 'undo', 'timer', 'moved', 'gone', 'ready', 'run', 'walk', 'crawl', 'climb', 'jump', 'slide', 'swing', 'roll', 'dance', 'juggle', 'swim', 'sleep', 'eat', 'wave', 'ball', 'snow', 'sing', 'cool', 'read', 'hug']; expect(need.filter((n) => !tuneOf(n)?.notes.length)).toEqual([]); const all = Object.values(tunes); expect(all.filter((t, i) => all.indexOf(t) !== i)).toEqual([]); expect(moods.length).toBeGreaterThan(30); });
  it('plays only notes a small speaker can play', () => { for (const [name, t] of Object.entries(tunes)) for (const n of tuneOf(name)!.notes) expect(n.hz, `${name}: ${t}`).toSatisfy((hz: number) => hz > 80 && hz < 2500); });
  it('draws an effect for each, beside the otter and never on it', () => { const seen = new Set<string>(), half = FRAME_W * 42, body = new Uint8Array(FRAME_W * FRAME_H); body.fill(3, half); for (const t of things) { const px = drawEffect(body, t.id, 0.6), key = px.join(); expect(coloursOf(t.id).length, t.id).toBeGreaterThan(0); expect(px.slice(half)).toEqual(body.slice(half)); expect(px, t.id).not.toEqual(body); seen.add(key); } expect(seen.size).toBeGreaterThan(things.length * 0.9); console.info('different pictures', seen.size, 'of', things.length); });
});
