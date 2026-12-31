/** Plain-English commands, the three parts of the chat, listening like a friend, learning paths, and answers without any AI. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChatRequest, Provider } from '../../src/ai/provider.ts';
import { ModelError } from '../../src/ai/provider.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { depth } from '../../src/ai/shape.ts';
import { PathService } from '../../src/features/coach/paths.ts';
import { commandsIn, type Command } from '../../src/features/conversation/commands.ts';
import { attend, feeling, mirror } from '../../src/features/conversation/friend.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { HistoryService } from '../../src/features/history/service.ts';
import { ArchiveService } from '../../src/features/memory/archive.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import { SAY } from '../../src/shared/steps.ts';
import type { ChatMessage, Settings } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';

let folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], requests: ChatRequest[], basic: boolean, broken: boolean, router: ModelRouter, ready: boolean, reply: string, settings: Settings, ran: Command[], cared: unknown[], reminders: ReminderService, notes: NoteService, memory: MemoryService, chat: ConversationService, paths: PathService, now: number;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-rooms-')); db = openDatabase(folder).db; out = []; requests = []; ran = []; cared = []; basic = true; broken = false; ready = true; reply = 'Nice words here today.'; settings = { ...defaultSettings, name: 'Neha' }; now = new Date(2026, 11, 31, 10).getTime();
  const fake = (id: Provider['id']): Provider => ({ id, local: true, chat: async (r, on) => { requests.push(r); if (broken) throw new ModelError('offline', 'Ollama is closed.'); on(reply); return reply; } });
  router = new ModelRouter({ settings: () => settings, key: async () => '', builtin: () => fake('builtin'), ollama: () => fake('ollama'), server: () => fake('ollama'), online: () => fake('online'), modelPath: () => (ready ? { path: 'x', basic, label: 'm' } : null) });
  reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db); memory = new MemoryService(db); paths = new PathService(db, router);
  chat = new ConversationService({ db, reminders, notes, memory, router, settings: () => settings, now: () => now, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'playful', care: (r) => { cared.push(r); return 'cared'; }, breathe: () => {}, focus: () => 'focus', adjust: (s) => { settings = { ...settings, ...s }; }, mistake: () => null, rename: () => {}, open: () => {}, run: async (c) => { ran.push(c); return { say: 'ran' }; }, path: (t, i) => paths.make(t, i ? 'interview' : 'explain'), session: () => null, failed: (e) => { throw e; } } });
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (t: string) => { await chat.handle(t); return out.at(-1)!.text; }, first = (t: string) => commandsIn(t, settings, now).found[0], set = (t: string) => { const c = first(t); return c?.do === 'set' ? c.change : c?.do; };

describe('asked for in plain English', () => {
  it.each(['put it on no sleep mode', 'can you please turn on the no sleep mode for me', "please don't let my laptop go to sleep", 'Keep my screen on', "make sure my computer doesn't sleep", 'no sleep', 'Turn on know sleep.'])('No sleep on: "%s"', (t) => expect(set(t)).toMatchObject({ keepAwake: true }));
  it.each(['okay you can turn off no sleep now', 'the screen can sleep', 'stop no sleep mode', 'let my laptop sleep'])('No sleep off: "%s"', (t) => expect(set(t)).toMatchObject({ keepAwake: false }));
  it('takes the time from the other half of the sentence', () => { const c = set("I'm running a training tonight, please don't let my laptop go to sleep") as Partial<Settings>; expect(new Date(c.awakeUntil!).getHours()).toBe(7); expect((set('keep my laptop awake for 3 hours') as Partial<Settings>).awakeUntil).toBe(now + 3 * 3_600_000); });
  it.each([['hide me when I share my screen', 'hideShared', true], ["don't show yourself in screen sharing", 'hideShared', true], ['you can show yourself in screen sharing', 'hideShared', false], ["don't talk during my calls", 'quietCalls', true], ['stop being quiet in calls', 'quietCalls', false], ["don't start when the computer starts", 'startAtLogin', false], ['stop remembering things about me', 'useMemory', false], ['remind me 5 minutes before my meetings', 'headsUp', 5], ['set my focus time to 45 minutes', 'focusMinutes', 45]])('%s', (t, key, value) => expect(set(t)).toMatchObject({ [key]: value }));
  it.each([['tell me when my program is done', 'watch'], ['let me know when python finishes', 'watch'], ['fix the English I copied', 'fix'], ['hide yourself', 'hide'], ['how much battery is left?', 'status'], ['turn off the microphone', 'mic'], ['use the online AI', 'ai'], ['start a focus session for 25 minutes', 'focus'], ['clear this chat', 'clear'], ['forget everything you know about me', 'forget'], ['make a plan to learn about system design', 'plan'], ['prepare me for a sales interview step by step', 'plan'], ['switch to conversation mode', 'room'], ['get me out of practice mode', 'room']])('"%s" is %s', (t, what) => expect(first(t)?.do).toBe(what));
  it.each(['my laptop went to sleep in the middle of my presentation', "I couldn't sleep because my computer was on", "let's watch a film tonight", 'tell me when the meeting ends', 'she told me to go away', 'I like to be quiet in meetings', 'make a plan for tomorrow', 'the battery in my car is dead', 'I forgot everything about physics', 'remind me at 5 to turn on no sleep', 'Remember that my demo is on Friday', 'I had a good conversation with my boss', 'what is a training plan', 'my mentor is on holiday', 'remind me to cook and watch netflix'])('leaves "%s" alone', (t) => expect(commandsIn(t, settings, now).found).toEqual([]));
  it('does several things at once', async () => { const text = await say('turn on no sleep, be quiet during calls and remind me at 6 pm to call mom'); expect(settings).toMatchObject({ keepAwake: true, quietCalls: true }); expect(reminders.list().map((r) => r.message.toLowerCase())).toEqual(['call mom']); expect(text).toMatch(/no sleep[\s\S]*call[\s\S]*mom/i); });
  it('a request to keep it awake never becomes a reminder', async () => { await say("I'm going to run a training tonight, please don't let my laptop go to sleep"); expect(reminders.list()).toEqual([]); expect(settings.keepAwake).toBe(true); });
  it('asks before it deletes anything', async () => { await say('hello'); await say('clear this chat'); await say('no'); expect(chat.history().length).toBeGreaterThan(3); await say('clear this chat'); await say('yes, delete them'); expect(chat.history()).toHaveLength(1); });
  it('turns its own nudges off, but not a reminder they saved', async () => { await say('turn off the water reminders'); expect(cared).toEqual([{ do: 'set', what: 'water', minutes: 0 }]); });
  it('every example in "How to use me" is understood without the AI', async () => { ready = false; for (const t of SAY.flatMap((g) => g.say)) { settings.room = 'general'; const before = requests.length; await say(t); expect(out.at(-1)!.card?.type, t).not.toBe('problem'); expect(out.at(-1)!.text, t).not.toMatch(/not sure|did not catch/); expect(requests.length, t).toBe(before); } });
});

describe('a friend who listens', () => {
  it('says back what mattered, in their own words', () => { expect(mirror('I had a bad day, my manager blamed me in front of everyone')).toBe('Your manager blamed you in front of everyone'); expect(mirror("My mom is sick and I can't visit her")).toBe('Your mom is sick and you can’t visit her'); expect(mirror('what is the time')).toBeNull(); });
  it('never repeats hard words about themselves', () => { for (const t of ['I am useless', 'He said I am stupid and I believe him', 'I feel like I was wrong to even try', 'It is all my fault']) { const a = attend(t, { turn: 0, mine: [], heavy: 1, quiet: false, said: t })!; expect(a.say, t).not.toMatch(/useless|stupid|wrong|fault/); expect(a.face).toBe('hug'); } });
  it('hears what they feel', () => expect(['I got the job!', 'I feel so alone here', 'My friend ignored me again', 'I am not sad', 'I ate rice', 'leave me alone'].map(feeling)).toEqual(['happy', 'lonely', 'sad', null, null, null]));
  it('a whole talk: it moves there, listens when asked to, gives ideas when asked, and goes back', async () => {
    const one = await say('I had a really bad day, my manager blamed me in front of everyone'); expect(settings.room).toBe('talk'); expect(one).toContain('Your manager blamed you in front of everyone'); expect(out.at(-1)!.card?.options).toContain('Breathe with me');
    expect(await say('I feel so alone in that office')).toContain('ideas'); expect(await say('Just listen')).toMatch(/No advice/); const quiet = await say('And my friend ignored me too'); expect(quiet).not.toMatch(/\?.*\?/); expect(quiet.length).toBeLessThan(40);
    expect(await say('what should I do?')).toMatch(/one small thing/i); expect(await say('thanks for listening')).toMatch(/glad|happy|Anytime/); await say("that's all"); expect(settings.room).toBe('general'); expect(requests).toHaveLength(0);
  });
  it('remembers next time what was hard', async () => { await say('can we just talk'); await say('My sister lost her job and I am worried about her'); await say("that's all"); now += 2 * 86_400_000; expect(await say('switch to conversation mode')).toMatch(/you told me: .*How is that now\?/i); });
  it('still does what is asked, but saves no plan that was only told', async () => { await say('can we just talk'); await say('I have to see my boss tomorrow'); expect(reminders.list()).toEqual([]); expect(notes.todos()).toEqual([]); await say('remind me at 7 pm to call my sister'); expect(reminders.list()).toHaveLength(1); expect(settings.room).toBe('talk'); });
  it.each(['I want to die', "I don't want to live anymore", 'I can’t go on like this', 'they are better off without me', 'I just want to end it all'])('puts danger first: "%s"', async (t) => { await say('can we just talk'); expect(await say(t)).toContain('findahelpline'); });
  it.each(["I don't want to live in this city anymore", "I don't want to live with my parents", 'I cut myself while cooking'])('does not mistake "%s" for danger', async (t) => { expect(await say(t)).not.toContain('findahelpline'); });
  it('is gentle about illness, and its idea fits', async () => { expect(await say("I'm sad, my dad is sick and I can't go home")).toMatch(/Your dad is sick/); expect(await say('what should I do')).toMatch(/call today/); });
  it('gives a strong model the talk, and nothing from the other chats', async () => { basic = false; await say('I love my secret garden plans'); await say('can we just talk'); await say('My father was in hospital for a month'); await say('It was so hard for my mom'); const r = requests.at(-1)!; expect(r.messages[0]!.content).toMatch(/Listen first/); expect(JSON.stringify(r.messages)).not.toContain('garden'); });
  it('stays where it is when switching by itself is off', async () => { settings.autoRoom = false; await say('I had a really bad day, my manager blamed me'); expect(settings.room).toBe('general'); await say('switch to conversation mode'); expect(settings.room).toBe('talk'); });
});

describe('talks stay apart', () => {
  it('nothing from a talk reaches memory, history, corrections or searches, until they connect it', async () => {
    await say('can we just talk'); await say('My name for the baby is Zorina and I likes it, he don\'t know'); await say('I love climbing in Hampi'); await say("that's all");
    expect(memory.list().map((m) => m.fact).join()).not.toMatch(/Hampi|climbing/); expect(new HistoryService(db).list('Zorina', 'all', 0).total).toBe(0); expect(db.prepare('SELECT COUNT(*) AS n FROM corrections').get()).toEqual({ n: 0 }); expect(chat.history().map((m) => m.text).join()).not.toContain('Zorina'); expect(chat.history(200, 'talk').map((m) => m.text).join()).toContain('Zorina');
    const a = new ArchiveService(db); expect(a.find('Zorina baby', 0, now + 1)).toEqual([]); a.sees = 'all'; expect(a.find('Zorina baby', 0, now + 1)).toHaveLength(1); a.digest(now + 2 * 86_400_000); expect(JSON.stringify(db.prepare('SELECT * FROM digests').all())).not.toContain('Zorina');
    await say('connect our conversations with the rest'); expect(settings.linkTalks).toBe(true); await say('can we just talk'); await say('I love climbing in Hampi'); expect(memory.list().map((m) => m.fact).join()).toMatch(/climbing/);
  });
  it('clearing one part keeps the others', async () => { await say('hello there'); await say('can we just talk'); chat.clear('talk'); expect(chat.history(9, 'talk')).toEqual([]); expect(chat.history(9, 'general').length).toBeGreaterThan(0); });
});

describe('practice as a mentor', () => {
  it('corrects one thing and asks the next question, without the AI', async () => { ready = false; await say('start practice mode'); expect(settings.room).toBe('practice'); const a = await say('Yesterday I go to the market with my friends'); expect(a).toMatch(/Small fix: not “Yesterday I go”, but “Yesterday I went”.*(?:Describe|Tell|Explain|What|Can)/); const b = await say('We cooked a big dinner for everyone'); expect(b).toMatch(/\?$|\.$/); expect(b).not.toContain('Small fix'); });
  it('a heavy message in the middle opens a talk by itself', async () => { await say('start practice mode'); await say('I am so sad today, my dog died'); expect(settings.room).toBe('talk'); });
});

describe('learning paths', () => {
  it('has ordered steps without the AI, once, and knows what is done', async () => { ready = false; const p = await paths.make('solar panels', 'explain'); expect(p.steps[0]!.title).toBe('The basics of solar panels, in simple words'); expect(p.steps.length).toBeGreaterThan(4); expect((await paths.make('Solar Panels', 'explain')).id).toBe(p.id); expect(paths.step('Why people care about solar panels')?.title).toBe(p.steps[1]!.title); paths.finished(p.steps[0]!.title); expect(paths.get(p.id)!.steps.map((s) => s.done).slice(0, 2)).toEqual([true, false]); const back = paths.remove(p.id)!; expect(paths.list()).toEqual([]); back(); expect(paths.list()[0]!.steps[0]!.done).toBe(true); });
  it('names the subject, not the whole question', async () => { ready = false; expect((await paths.make('How solar panels work', 'interview')).steps[0]!.title).toBe('Your experience with solar panels, in one minute'); expect((await paths.make('What is DNS?', 'explain')).steps[1]!.title).toBe('Why people care about DNS'); });
  it('uses good steps of a model, and never bad ones', async () => { basic = false; reply = '{"steps": ["1. Say what Docker is", "Explain images and containers", "Describe a Dockerfile you wrote"]}'; expect((await paths.make('Docker', 'explain')).steps[0]!.title).toBe('Say what Docker is'); reply = 'Sorry, I cannot.'; expect((await paths.make('Linux', 'explain')).steps.length).toBeGreaterThan(4); });
  it('is made by asking for it', async () => { expect(await say('make a plan to learn about system design')).toMatch(/1\. .*\n2\. /); expect(paths.list()[0]!.topic).toBe('System design'); });
});

describe('as long as it needs to be', () => {
  it.each([['ok thanks', 'short'], ['What is the capital of Peru?', 'normal'], ['explain how vaccines work', 'long'], ['teach me about black holes in detail', 'deep'], ['explain gravity briefly', 'short']] as const)('"%s" is %s', (t, d) => expect(depth(t, 'normal')).toBe(d));
  it('the setting moves it one step', () => { expect(depth('explain how vaccines work', 'short')).toBe('normal'); expect(depth('explain how vaccines work', 'long')).toBe('deep'); });
});

describe('without any AI', () => {
  it('says so once, then keeps talking, and everything else works', async () => { ready = false; const a = await say('We went to my village last week'); expect(a).toContain('language model'); const b = await say('We ate mangoes under a tree with my cousins'); expect(b).not.toContain('language model'); expect(out.at(-1)!.card ?? null).toBeNull(); await say('add milk to my list'); expect(notes.todos()).toHaveLength(1); await say('remind me at 5 pm to call Ravi'); expect(reminders.list()).toHaveLength(1); });
  it('a model that is chosen but does not answer is told, and a talk goes on without an error', async () => { broken = true; basic = false; await say('can we just talk'); const a = await say('My cousin came over on Sunday'); expect(out.at(-1)!.card ?? null).toBeNull(); expect(a.length).toBeGreaterThan(5); expect((await router.status()).trouble).toMatch(/closed/); broken = false; await router.chat({ messages: [{ role: 'user', content: 'x' }], maxTokens: 9 } as ChatRequest); expect((await router.status()).trouble).toBeUndefined(); });
  it('many messages at once all get an answer, in order', async () => { await Promise.all(['add milk to my list', 'can we just talk', 'turn on no sleep', 'add eggs to my list'].map((t) => chat.handle(t))); expect(notes.todos().map((t) => t.text.toLowerCase()).sort()).toEqual(['eggs', 'milk']); expect(settings.keepAwake).toBe(true); expect(settings.room).toBe('talk'); expect(chat.history(20, 'talk').length + chat.history(20, 'general').length).toBe(8); });
});
