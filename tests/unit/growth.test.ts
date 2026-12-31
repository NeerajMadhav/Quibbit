/** Learning, recall, shortening, reports, focus, guided talks, many messages at once and the four sides of the screen. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, type Db } from '../../src/storage/database.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { memoryRequest, MemoryService } from '../../src/features/memory/service.ts';
import { ArchiveService, recallRequest } from '../../src/features/memory/archive.ts';
import { keySentences, stem, topicsOf } from '../../src/features/memory/digest.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { clarify } from '../../src/features/conversation/clarify.ts';
import { wish } from '../../src/features/conversation/wishes.ts';
import { pieces } from '../../src/features/conversation/long.ts';
import { wantsFlow } from '../../src/features/growth/flows.ts';
import { ReviewService } from '../../src/features/growth/review.ts';
import { FocusService, focusRequest } from '../../src/features/focus/service.ts';
import { reportRequest, ReportService } from '../../src/features/report/service.ts';
import { HistoryService } from '../../src/features/history/service.ts';
import { CareService } from '../../src/features/care/service.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { ModelError, type ChatRequest, type Provider } from '../../src/ai/provider.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import { Behaviour, type Situation } from '../../src/features/pet/behaviour.ts';
import type { ChatMessage, Settings } from '../../src/shared/types.ts';

const DAY = 86_400_000; let folder: string, db: Db, settings: Settings, messages: ChatMessage[], requests: ChatRequest[], now: number, idles: number, hold: (() => void)[] | null, basic: boolean;
const build = () => {
  const fake = (id: Provider['id']): Provider => ({ id, local: id !== 'online', chat: async (r, on) => { requests.push(r); if (hold) await new Promise<void>((go, no) => { hold!.push(go); r.signal?.addEventListener('abort', () => no(new ModelError('cancelled', ''))); }); const a = `Answer to: ${r.messages.at(-1)!.content.slice(0, 40)}.`; on(a); return a; } });
  const router = new ModelRouter({ settings: () => settings, key: async () => 'k', builtin: () => fake('builtin'), ollama: () => fake('ollama'), server: () => fake('ollama'), online: () => fake('online'), modelPath: () => ({ path: 'x', basic, label: 'm' }) }), notes = new NoteService(db), memory = new MemoryService(db), reminders = new ReminderService(db, () => {}, () => now);
  const chat = new ConversationService({ db, reminders, notes, memory, router, settings: () => settings, now: () => now, out: { message: (m) => messages.push(m), partial: () => {}, idle: () => { idles++; }, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'happy', care: () => 'care', breathe: () => {}, focus: (r) => `focus:${JSON.stringify(r)}`, adjust: (c) => { settings = { ...settings, ...c }; }, mistake: () => null, rename: () => {} } });
  return { chat, notes, memory, reminders };
};
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'quibbit-growth-')); db = openDatabase(folder).db; settings = { ...defaultSettings }; messages = []; requests = []; hold = null; idles = 0; basic = false; now = new Date(2026, 11, 26, 14).getTime(); });
afterEach(() => { vi.useRealTimers(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const last = () => messages.at(-1)!, put = (role: string, text: string, at: number) => db.prepare('INSERT INTO messages (role, text, at) VALUES (?,?,?)').run(role, text, at);

describe('learning', () => {
  const facts = (t: string) => { new MemoryService(db).learn(t); return new MemoryService(db).list().map((m) => m.fact); };
  it.each([['I love spicy noodles and I eat them often', 'They like spicy noodles'], ["I don't like early meetings", "They don't like early meetings"], ['My favourite colour is dark green.', 'Their favourite colour is dark green'], ["I'm learning Spanish now", 'They are learning Spanish now'], ["I'm learning to drive", 'They are learning to drive'], ['I usually wake up at 6:30', 'They usually wake up at 6:30'], ['I have a dog named Bruno', 'They have a dog named Bruno'], ['I work at Acme Labs', 'They work at Acme Labs'], ['I live in Pune with my family', 'They live in Pune']])('learns from “%s”', (say, fact) => expect(facts(say)).toContain(fact));
  it.each(['I like it', 'I love you', 'I like that idea', 'I hate myself', 'I would like to go home', 'I like when you dance', 'I have a password for the bank', 'my best friend is moving to Delhi'])('does not learn from “%s”', (say) => expect(facts(say)).toEqual([]));
  it('changes its mind with the person, and never keeps two jobs or homes', () => { expect(facts('I like coffee')).toEqual(['They like coffee']); expect(facts("I don't like coffee")).toEqual(["They don't like coffee"]); facts('I live in Pune'); expect(facts('I live in Mumbai').filter((f) => /live in/.test(f))).toEqual(['They live in Mumbai']); });
  it('sees an interest after three different days, not after three messages', () => { const m = new MemoryService(db); for (let i = 0; i < 5; i++) m.notice('The robotics club was busy', now); expect(m.list()).toEqual([]); m.notice('More robotics today', now + DAY); expect(m.notice('Robotics again', now + 2 * DAY)).toEqual(['robotic']); expect(m.list()[0]!.fact).toContain('robotic'); });
  it('remembers, tells and forgets when asked, but never secrets', async () => {
    const { chat, memory } = build(); await chat.handle('Remember that my demo is on Friday'); expect(last().text).toContain('your demo is on Friday'); await chat.handle('What do you know about me?'); expect(last().text).toContain('demo'); await chat.handle('forget about my demo'); expect(memory.list()).toEqual([]);
    await chat.handle('remember that my password is hunter22'); expect(last().text).toContain('password manager'); expect(memory.list()).toEqual([]);
  });
  it.each(['remember to call mum at five', 'do you remember when it rained', 'forget it', 'I forgot my keys'])('is not a memory request: %s', (t) => expect(memoryRequest(t)).toBeNull());
  it('picks the facts that fit the message', () => { const m = new MemoryService(db); m.learn('I like spicy noodles'); for (let i = 0; i < 12; i++) m.remember(`my box number ${i} is blue`); expect(m.relevant('shall we cook noodles', 3)[0]).toBe('They like spicy noodles'); });
  it('learns nothing when memory is off', async () => { settings.useMemory = false; const { chat, memory } = build(); await chat.handle('I like spicy noodles'); expect(memory.list()).toEqual([]); });
});

describe('past conversations', () => {
  it.each([['What did we talk about yesterday?', 'yesterday', ''], ['what did I say about the budget last week', 'last week', 'budget'], ['Do you remember my interview?', '', 'interview'], ['when did I mention the garden', '', 'garden'], ['what were we talking about 3 days ago', '3 days ago', '']])('understands “%s”', (t, when, topic) => expect(recallRequest(t, now)).toMatchObject({ when, topic }));
  it.each(['remember to buy milk', 'what did you eat', 'what do we need for the party', 'do you remember me?', 'can you remember to call Ravi'])('leaves alone: “%s”', (t) => expect(recallRequest(t, now)).toBeNull());
  it('answers with what was really said, and says so when it has nothing', async () => {
    const { chat } = build(); put('user', 'The budget meeting was hard because finance wants to cut our travel money.', now - DAY); put('assistant', 'That sounds tough.', now - DAY + 1); await chat.handle('What did we talk about yesterday?'); expect(last().text).toContain('budget'); expect(last().text).toContain('finance wants to cut'); await chat.handle('What did I say about the budget?'); expect(last().text).toMatch(/^Yes! Yesterday you said/); await chat.handle('What did I say about dinosaurs?'); expect(last().text).toContain('can’t find'); expect(requests).toHaveLength(0);
  });
  it('never quotes a very dark moment back', () => { const a = new ArchiveService(db); put('user', 'I want to die because work is too much for me', now - DAY); a.digest(now); expect(JSON.stringify(a.digests(0, now))).not.toContain('die'); expect(a.find('work', 0, now)).toEqual([]); });
  it('shortens old chats and still knows them, then joins days into weeks', () => {
    const a = new ArchiveService(db); for (let d = 100; d > 0; d--) for (let i = 0; i < 30; i++) put(i % 2 ? 'assistant' : 'user', i % 2 ? 'I see, tell me more.' : `On day ${d} the garden project needed new tomato plants and careful watering number ${i}.`, now - d * DAY + i * 1000);
    const before = a.info(); expect(a.shorten(now - 7 * DAY, now)).toBeGreaterThan(2500); const after = a.info(); expect(after.messages).toBeLessThan(260); expect(after.bytes).toBeLessThan(before.bytes); expect(after.digests).toBeLessThan(80);
    expect(a.find('tomato plants', 0, now - 90 * DAY)[0]!.text).toContain('tomato'); expect(a.answer({ topic: 'garden', from: 0, until: now - 30 * DAY, when: '' }, now)).toContain('garden'); expect(a.shorten(now - 7 * DAY, now)).toBe(0);
  });
  it('shortens by itself only when the setting says so', () => {
    const a = new ArchiveService(db); for (let d = 40; d > 0; d--) put('user', 'We planned the garden project together today.', now - d * DAY); expect(a.tidy({ compact: 'off', storageLimit: 50 }, now)).toBe(0); expect(a.tidy({ compact: 'big', storageLimit: 100 }, now)).toBe(0); expect(a.tidy({ compact: 'month', storageLimit: 100 }, now)).toBeGreaterThan(5); expect(a.info().messages).toBeGreaterThan(20); expect(a.tidy({ compact: 'week', storageLimit: 100 }, now)).toBeGreaterThan(15);
  });
  it('gives the model an earlier remark that fits, and keeps it from online models unless allowed', async () => {
    put('user', 'My presentation about solar panels went badly because the projector broke.', now - 5 * DAY); const { chat } = build(); await chat.handle('Tomorrow I have another presentation about solar energy panels'); expect(requests[0]!.messages[0]!.content).toContain('projector broke');
    Object.assign(settings, { mode: 'online', onlineConsent: true, onlineModel: 'm', shareMemoryOnline: false }); await chat.handle('The presentation about solar panels is ready now'); expect(requests.at(-1)!.messages[0]!.content).not.toContain('projector');
  });
  it('clearing the chat clears its records too', () => { const { chat } = build(), a = new ArchiveService(db); put('user', 'The garden project needs tomato plants.', now - DAY); a.digest(now); chat.clear(); expect(a.info()).toMatchObject({ messages: 0, digests: 0 }); });
  it('stays quick with a very large history', () => { const a = new ArchiveService(db), add = db.prepare('INSERT INTO messages (role, text, at) VALUES (?,?,?)'); db.exec('BEGIN'); for (let i = 0; i < 40_000; i++) add.run(i % 2 ? 'assistant' : 'user', `Message ${i} about the garden project, tomato plants and the budget for this week.`, now - 200 * DAY + i * 400_000); db.exec('COMMIT'); const t = performance.now(); expect(a.find('tomato budget', 0, now)).toHaveLength(2); expect(performance.now() - t).toBeLessThan(400); });
  it('finds topics and sentences, and never invents one', () => { const said = ['I finished the garden plan. It took all day.', 'The garden needs water.']; expect(topicsOf(said)[0]).toBe('garden'); for (const s of keySentences(said, 3)) expect(said.join(' ')).toContain(s); expect([stem('meetings'), stem('studies'), stem('boxes'), stem('stress'), stem('notes')]).toEqual(['meeting', 'study', 'box', 'stress', 'note']); });
});

describe('reports', () => {
  it.each([['give me my weekly report', 'week'], ['How was my month?', 'month'], ['show me a monthly summary please', 'month'], ['what did I do today', 'day'], ['how did my week go', 'week']])('%s', (t, p) => expect(reportRequest(t)).toBe(p));
  it.each(['remind me to write the weekly report', 'I need to finish my monthly report', 'my manager wants a weekly report', 'how is the weather this week'])('is not about the person’s own report: %s', (t) => expect(reportRequest(t)).toBeNull());
  it('counts what really happened and compares it with the week before', async () => {
    const { chat } = build(), h = new HistoryService(db), add = db.prepare("INSERT INTO checkins (at, mood, good, next) VALUES (?,?,?,'')"); h.add('focus', 'Focus session', '50 minutes: essay', now - DAY); h.add('focus', 'Focus session', '25 minutes', now - 8 * DAY); for (let i = 0; i < 7; i++) h.add('care', 'Drank water', '', now - i * DAY); add.run(now - DAY, 4, 'Good lunch'); put('user', 'The garden project is growing nicely this month.', now - DAY);
    const r = new ReportService(db).build('week', now); expect(r.facts.find((f) => f.label === 'Focus time')).toEqual({ label: 'Focus time', text: '50 minutes', was: 'up' }); expect(r.facts.find((f) => f.label === 'Water')!.text).toBe('1.0 glasses a day'); expect(r.say).toContain('good on average'); expect(r.good).toEqual(['Good lunch']); expect(new ReportService(db).text(r, 'Quibbit')).toContain('Focus time: 50 minutes');
    await chat.handle('give me my weekly report'); expect(last().card).toEqual({ type: 'report', title: 'week' }); expect(last().text).toContain('50 minutes');
  });
  it('is honest when there is nothing', () => expect(new ReportService(db).build('month', now).say).toContain('blank page'));
});

describe('clear requests and questions', () => {
  it.each(['remind me', 'set a reminder', 'add something to my list', 'take a note', 'help me', 'I have a problem', "I can't decide", 'Can you help me with my presentation?'])('asks about: %s', (t) => expect(clarify(t, true)).not.toBeNull());
  it.each(['remind me at five to call mum', 'add milk to my list', 'I took a note yesterday', 'help me practise for my interview', 'You helped me a lot', 'this problem is solved'])('does not ask about: %s', (t) => expect(clarify(t, true)).toBeNull());
  it('joins the answer with the unfinished request', async () => { const { chat, reminders, notes } = build(); await chat.handle('remind me'); expect(last().text).toContain('about, and when'); await chat.handle('Call mum at five'); expect(reminders.list()[0]).toMatchObject({ message: 'Call mum' }); await chat.handle('no'); await chat.handle('add something to my list'); await chat.handle('Fresh bread'); expect(notes.todos().map((t) => t.text)).toEqual(['Fresh bread']); await chat.handle('take a note'); await chat.handle('never mind'); expect(notes.notes().map((n) => n.title)).toEqual(['Call mum']); reminders.stop(); });
  it.each([['speak slower', { speed: 0.9 }], ['Can you reply in text only?', { speakReplies: false }], ['answer me in voice', { speakReplies: true, quiet: false }], ['keep it short', { replyLength: 'short' }], ['stay at the bottom', { roam: 'floor' }], ['use all four sides', { roam: 'all' }], ['Don’t let my computer sleep', { keepAwake: true }], ['keep the screen awake while my training runs', { keepAwake: true }], ['stop my laptop from going to sleep tonight', { keepAwake: true }], ['No sleep mode', { keepAwake: true }], ['the screen can sleep', { keepAwake: false }], ['turn off no sleep', { keepAwake: false }]])('changes itself: %s', (t, change) => expect(wish(t, defaultSettings)?.change).toMatchObject(change));
  it.each(['my boss told me to speak louder in the meeting', 'I want longer holidays', 'don’t talk to strangers', 'the answer was short', 'I got no sleep last night', 'I can’t sleep', 'my computer went to sleep', 'you can sleep now'])('changes nothing: %s', (t) => expect(wish(t, defaultSettings)).toBeNull());
});

describe('many and big requests', () => {
  it('shows every message at once and answers all of them in order', async () => {
    const { chat } = build(); hold = []; const texts = ['Tell me about whales', 'And about dolphins too', 'Then something about seals'], work = texts.map((t) => chat.handle(t)); await vi.waitFor(() => expect(hold).toHaveLength(1)); expect(messages.map((m) => m.text)).toEqual(texts);
    for (let i = 0; i < 3; i++) { await vi.waitFor(() => expect(hold!.length).toBe(i + 1)); hold[i]!(); } await Promise.all(work); expect(requests.map((r) => r.messages.at(-1)!.content)).toEqual(texts); expect(messages.slice(3).map((m) => m.role)).toEqual(['assistant', 'assistant', 'assistant']); expect(requests[0]!.messages.some((m) => /dolphins/.test(m.content))).toBe(false); expect(idles).toBe(1);
  });
  it('stops everything when told to, and answers a person in danger first', async () => { const { chat } = build(); hold = []; const a = chat.handle('Tell me about whales'), b = chat.handle('And dolphins'); await vi.waitFor(() => expect(hold).toHaveLength(1)); await chat.handle('I want to kill myself'); expect(last().text).toContain('findahelpline'); await Promise.all([a, b]); expect(requests).toHaveLength(1); });
  it('refuses more than it can hold instead of losing them silently', async () => { const { chat } = build(); hold = []; const all = [chat.handle('Tell me about whales')]; await vi.waitFor(() => expect(hold).toHaveLength(1)); for (let i = 0; i < 25; i++) all.push(chat.handle(`More about topic ${i}`)); expect(messages.at(-1)!.text).toContain('a lot at once'); chat.stop(); await Promise.all(all); });
  it('takes back the last thing when told to', async () => { const { chat, notes } = build(); await chat.handle('add milk to my list'); await chat.handle('undo that'); expect(notes.todos()).toEqual([]); expect(last().text).toContain('removed'); await chat.handle('undo'); expect(last().text).toContain('nothing to undo'); });
  it('does twenty things from one message', async () => { const { chat, notes } = build(); const items = Array.from({ length: 20 }, (_, i) => `fruit${String.fromCharCode(97 + i)}`); await chat.handle(`add ${items.slice(0, -1).join(', ')} and ${items.at(-1)} to my list`); expect(notes.todos()).toHaveLength(20); expect(last().text).toContain('All 20 done'); });
  const long = `${'The project started in March and the team wanted to build a small solar oven for the village school. '.repeat(3)}${'We tested many shapes and the round one was the best because it lost less heat in the wind. '.repeat(8)}The main result is that lunch now costs half as much. I must remind the school about the cleaning.`;
  it('reads a long text, offers to save it, and sets nothing by accident', async () => { basic = true; const { chat, notes, reminders } = build(); await chat.handle(long); expect(last().text).toContain('main points'); expect(reminders.list()).toEqual([]); expect(requests).toHaveLength(0); await chat.handle('Save it as a note'); expect(notes.notes()[0]!.text).toBe(long); });
  it('lets a better model read it piece by piece', async () => { const { chat } = build(); await chat.handle(long.repeat(4)); expect(requests.length).toBeGreaterThan(1); expect(requests.length).toBeLessThanOrEqual(4); expect(last().text).toContain('Answer to'); });
  it('cuts long texts without losing or repeating words', () => { const t = long.repeat(5), p = pieces(t); expect(p.join(' ').replace(/\s+/g, ' ')).toBe(t.trim().replace(/\s+/g, ' ')); });
});

describe('growing', () => {
  it('looks back on the day, keeps it, and puts tomorrow on the list', async () => { const { chat, notes } = build(); await chat.handle("Let's look back on my day"); expect(last().card?.options).toContain('Good'); await chat.handle('Good'); await chat.handle('Lunch with Sam, and the sun was out'); await chat.handle('finish the slides'); expect(db.prepare('SELECT mood, good, next FROM checkins').get()).toEqual({ mood: 4, good: 'Lunch with Sam, and the sun was out', next: 'finish the slides' }); expect(notes.todos()[0]!.text).toBe('Finish the slides'); expect(requests).toHaveLength(0); });
  it('turns a wish into a first step with a time', async () => { const { chat, reminders } = build(); await chat.handle('help me plan my presentation'); expect(last().text).toContain('your presentation'); await chat.handle('I will write three headings'); await chat.handle('Tomorrow at 9 am'); expect(reminders.list()[0]).toMatchObject({ message: 'Write three headings' }); expect(new Date(reminders.list()[0]!.dueAt)).toEqual(new Date(2026, 11, 27, 9)); reminders.stop(); });
  it('can be left at any time', async () => { const { chat } = build(); await chat.handle('start a check-in'); await chat.handle('never mind'); expect(last().text).toContain('another time'); expect(db.prepare('SELECT COUNT(*) AS n FROM checkins').get()).toEqual({ n: 0 }); });
  it.each(['what is a gratitude journal exactly', 'the plan is good', 'I planned my day already', 'Good things take time'])('does not start by accident: %s', (t) => expect(wantsFlow(t)).toBeNull());
  it('brings words back after growing gaps, and tomorrow when forgotten', () => { const r = new ReviewService(db); r.add('word:very tired', 'exhausted', now); expect(r.due(now)).toBeNull(); const d = r.due(now + DAY)!; r.grade(d.id, true, now + DAY); expect(r.due(now + 3 * DAY)).toBeNull(); expect(r.due(now + 4 * DAY)).not.toBeNull(); r.grade(d.id, false, now + 4 * DAY); expect(r.due(now + 5 * DAY)).not.toBeNull(); });
  it('quizzes a mistake the person made earlier', async () => { const { chat } = build(); await chat.handle('Yesterday I go to the park.'); now += DAY + 1000; await chat.handle('quiz me'); expect(last().text).toContain('Earlier you said'); await chat.handle('Yesterday I went to the park'); expect(last().text).toContain('that’s right'); });
});

describe('not disturbing', () => {
  it.each([['focus for 45 minutes on my essay', { do: 'focus', minutes: 45, on: 'my essay' }], ["Let's focus", { do: 'focus', minutes: 25, on: '' }], ['start a pomodoro', { do: 'focus', minutes: 25, on: '' }], ["don't disturb me for two hours", { do: 'hush', minutes: 120 }], ["I'm in a meeting", { do: 'hush', minutes: 60 }], ['you can talk now', { do: 'end' }], ['how much time is left?', { do: 'left' }]])('%s', (t, r) => expect(focusRequest(t)).toEqual(r));
  it.each(['I find it hard to focus at work', 'what is a pomodoro', 'remind me I am in a meeting at 5', 'I was in a meeting yesterday', 'my focus is on sales this year', 'I need to focus more at work'])('starts nothing: %s', (t) => expect(focusRequest(t)).toBeNull());
  it('ends on time, also after the laptop slept', () => { vi.useFakeTimers(); const over = vi.fn(), f = new FocusService(over); f.start('focus', 25); vi.advanceTimersByTime(24 * 60_000); expect(over).not.toHaveBeenCalled(); vi.advanceTimersByTime(60_000); expect(over).toHaveBeenCalledOnce(); expect(f.session).toBeNull(); f.start('hush', 60); f.check(Date.now() + 61 * 60_000); expect(over).toHaveBeenCalledTimes(2); f.start('focus', 5); f.end(); vi.advanceTimersByTime(600_000); expect(over).toHaveBeenCalledTimes(2); });
  it('waits for a pause in typing, but not forever, and notices when it asks too often', () => {
    const c = new CareService(new HistoryService(db)), s = { ...defaultSettings, water: 10, move: 0, eyes: 0 as const, lateNudge: false }; let at = now, asked = 0; const run = (min: number, typing: boolean) => { for (let i = 0; i < min * 2 && !asked; i++) if (c.tick((at += 30_000), 0, s, false, typing).nudge) asked = Math.round((at - now) / 60_000); }; c.tick(at, 0, s); run(60, true); expect(asked).toBeGreaterThanOrEqual(18); expect(asked).toBeLessThanOrEqual(22);
  });
});

describe('four sides', () => {
  const area = { left: 60, right: 1800, floor: 1000, top: 120 }, free: Situation = { held: null, alert: false, voice: 'off', busy: false, quiet: false, still: false, away: false, night: false, focused: false, battery: false, pointer: null, activity: 'normal', roam: 'all' };
  const seeded = (n: number) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; }, otter = (seed: number) => { const b = new Behaviour(seeded(seed)); b.x = 900; b.y = 1000; return b; };
  const up = (o: Partial<Situation> = {}, want: string[] = ['top']) => { for (let seed = 1; seed < 60; seed++) { const b = otter(seed * 7919 * 104729); b.perform('climb', area); for (let i = 0; i < 9000; i++) { b.tick(0.033, area, { ...free, ...o }); if (want.includes(b.side)) return b; if (i > 200 && b.side === 'floor' && b.y === 1000 && b.mood !== 'run' && b.mood !== 'walk') break; } } throw new Error('never got there'); };
  it('uses every side, stays on the edge, and never leaves the screen', () => { const seen = new Set<string>(); for (const seed of [2, 5, 9]) { const b = otter(seed); for (let i = 0; i < 36_000; i++) { b.tick(0.1, area, { ...free, activity: 'playful' }); seen.add(b.side); if (b.side === 'left') expect(b.x).toBe(60); if (b.side === 'right') expect(b.x).toBe(1800); if (b.side === 'top') expect(b.y).toBe(120); expect(b.x).toBeGreaterThanOrEqual(60); expect(b.x).toBeLessThanOrEqual(1800); expect(b.y).toBeGreaterThanOrEqual(120); expect(b.y).toBeLessThanOrEqual(1000); } } expect([...seen].sort()).toEqual(['floor', 'left', 'right', 'top']); });
  it('never jumps from one place to another', () => { const b = otter(5); let x = b.x, y = b.y; for (let i = 0; i < 60_000; i++) { b.tick(0.033, area, { ...free, activity: 'playful' }); expect(Math.hypot(b.x - x, b.y - y)).toBeLessThan(70); x = b.x; y = b.y; } });
  it('stays on the floor when asked to', () => { for (const seed of [2, 5]) { const b = otter(seed); for (let i = 0; i < 30_000; i++) { b.tick(0.1, area, { ...free, activity: 'playful', roam: 'floor' }); expect(b.side).toBe('floor'); } } });
  it('uses the bottom and both sides, and never the top', () => { const seen = new Set<string>(); for (const seed of [2, 5, 9]) { const b = otter(seed); for (let i = 0; i < 36_000; i++) { b.tick(0.1, area, { ...free, activity: 'playful', roam: 'sides' }); seen.add(b.side); if (i % 6000 === 3000) b.perform('climb', area); } } expect([...seen].sort()).toEqual(['floor', 'left', 'right']); const t = up(); for (let i = 0; i < 300; i++) t.tick(0.033, area, { ...free, roam: 'sides' }); expect(t.side).not.toBe('top'); const h = otter(3); h.y = 130; h.toss(0, 0, area, true, false); expect(h.side).not.toBe('top'); });
  it('answers a tap up there, but comes down for a talk, a reminder, a rest or quiet', () => { const t = up(); t.tap(); for (let i = 0; i < 60; i++) t.tick(0.033, area, { ...free, still: true }); expect(t.side).toBe('top'); for (const o of [{ voice: 'listening' }, { alert: true }, { quiet: true }, { away: true }] as Partial<Situation>[]) { const b = up(); for (let i = 0; i < 4; i++) b.tick(0.033, area, free); const c = up(); void c; for (let i = 0; i < 9000 && b.side !== 'floor'; i++) b.tick(0.033, area, { ...free, ...o }); for (let i = 0; i < 90; i++) b.tick(0.033, area, { ...free, ...o }); expect([b.side, b.y]).toEqual(['floor', 1000]); } });
  it('looks away from the wall it climbs', () => { const b = up({}, ['right', 'left']); const y = b.y, right = b.side === 'right'; b.tick(0.033, area, free); expect(b.y).toBeLessThan(y); expect(b.facing).toBe(right ? -1 : 1); });
  it('can be picked up from the top, and survives a smaller screen', () => { const b = up(); b.tick(0.033, area, { ...free, held: { x: 700, y: 500 } }); expect([b.side, b.mood]).toEqual(['floor', 'drag']); const c = up(); for (let i = 0; i < 3000; i++) c.tick(0.033, { left: 60, right: 700, floor: 600, top: 120 }, free); expect(c.x).toBeLessThanOrEqual(700); expect(c.y).toBeLessThanOrEqual(600); });
});
