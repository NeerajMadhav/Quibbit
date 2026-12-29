/** General questions: what it knows for sure, how a small model is asked, lists, "yes, more", and a quiz that accepts a short answer. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChatRequest, Provider } from '../../src/ai/provider.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { ReplyShaper } from '../../src/ai/shape.ts';
import { solved } from '../../src/features/conversation/fun.ts';
import { known, listSize, wantsMore, worldly } from '../../src/features/conversation/knowledge.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { AnswerCache, steady } from '../../src/ai/cache.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import type { ChatMessage } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';

let aiFirst = false, folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], asked: ChatRequest[], basic: boolean, answer: string, faces: string[], reminders: ReminderService, notes: NoteService, chat: ConversationService;
const now = new Date(2026, 11, 26, 10).getTime();
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-know-')); db = openDatabase(folder).db; out = []; asked = []; faces = []; basic = true; aiFirst = false; answer = 'Nice words here today.';
  const fake = (id: Provider['id']): Provider => ({ id, local: true, chat: async (r, on) => { asked.push(r); on(answer); return answer; } }), settings = { ...defaultSettings, get aiFirst() { return aiFirst; } };
  const router = new ModelRouter({ settings: () => settings, key: async () => '', builtin: () => fake('builtin'), ollama: () => fake('ollama'), server: () => fake('ollama'), online: () => fake('online'), modelPath: () => ({ path: 'x', basic, label: 'm' }) });
  reminders = new ReminderService(db, () => {}, () => now); notes = new NoteService(db);
  chat = new ConversationService({ db, reminders, notes, memory: new MemoryService(db), router, settings: () => settings, now: () => now, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: (m, kind) => faces.push(kind ? `${m}.${kind}` : m), feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: () => {}, mistake: () => null, rename: () => {}, failed: () => {} } });
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (t: string) => { await chat.handle(t); return out.at(-1)!.text; };

describe('kept answers', () => {
  it('answers a general question again without the model, and forgets a wrong one', async () => {
    answer = 'Volcanoes erupt when hot rock and gas push up through the ground.'; const one = await say('why do volcanoes erupt?'); expect(asked).toHaveLength(1); expect(await say('Why do volcanoes erupt')).toBe(one); expect(asked).toHaveLength(1);
    await say('that is wrong'); const n = asked.length; expect(n).toBe(2); await say('why do volcanoes erupt?'); expect(asked).toHaveLength(3); chat.clear(); await say('why do volcanoes erupt?'); expect(asked).toHaveLength(4);
  });
  it('keeps nothing personal or passing', () => { for (const q of ['why is my back hurting?', 'what is the latest phone?', 'how does it work?', 'tell me another fun fact', 'what is the weather in Paris?']) expect(steady(q), q).toBe(false); expect(steady('how do magnets work?')).toBe(true); });
  it('keeps what is used again, and lets the rest go', () => {
    let t = now; const c = new AnswerCache(db, () => t), DAY = 86_400_000; c.put('answer', 'one thing here', 'm', 'local', 'A'); c.put('answer', 'two things here', 'm', 'local', 'B'); c.get('answer', 'two things here', 'm'); t += 20 * DAY; c.tidy(); expect([c.get('answer', 'one thing here'), c.get('answer', 'Two things here?')?.text]).toEqual([null, 'B']); expect(c.get('answer', 'two things here', 'other')).toBeNull();
    t += 8 * DAY; c.tidy(7); expect(c.get('answer', 'two things here')).toBeNull(); for (let i = 0; i < 400; i++) { t++; c.put('answer', `question number ${i}`, 'm', 'local', 'x'); } c.tidy(); expect((db.prepare('SELECT COUNT(*) AS n FROM answers').get() as { n: number }).n).toBe(300); expect(c.get('answer', 'question number 399')).not.toBeNull(); expect(c.get('answer', 'question number 0')).toBeNull();
  });
});

describe('general questions', () => {
  it('answers the real chat that went wrong', async () => {
    const five = await say('can you tell me about the 5 things regarding the prompt engineering'); expect(five.match(/^\d\. /gm)).toHaveLength(5); expect(five).toMatch(/^Here are 5 things about prompt engineering:/);
    expect(await say('what is prompt engineering?')).toMatch(/^Prompt engineering means/); const more = await say('yaa'); expect(more).toMatch(/^More about prompt engineering:\n1\. /); expect(await say('tell me more')).toMatch(/Test it/); expect(await say('yaa')).not.toMatch(/great day/i); expect(asked).toHaveLength(0);
  });
  it.each([['What is an API?', /set of rules/], ['explain machine learning to me in simple words', /examples/], ['tell me about RAG', /retrieval/], ['whats docker', /container/], ['Can you explain what is cloud computing?', /over the internet/], ['why is the sky blue?', /scatters blue/], ['How many continents are there?', /seven/], ['what is the difference between HTML and CSS?', /structure[\s\S]*colours/], ['give me 3 tips on public speaking', /^Here are 3 things/], ['tell me one thing about gravity', /mass/i], ['what is prompt chaining', /smaller steps/]])('knows "%s"', (q, a) => expect(known(q)?.say).toMatch(a));
  it.each(['I love my cloud blanket', 'Python bit my friend', 'remind me to read about docker at 5', 'add git to my list', 'tell me about your day', 'what is my api key', 'what should I do today', 'The database at work is slow', 'I explained machine learning to my boss'])('leaves "%s" alone', (q) => expect(known(q)).toBeNull());
  it('AI on: the model answers, from checked facts. AI off: it is only used when needed', async () => {
    expect(await say('What is an API?')).toMatch(/^An API is/); expect(asked).toHaveLength(0); aiFirst = true; answer = 'An API lets programs talk to each other.'; expect(await say('What is an API?')).toMatch(/^An API lets programs/); expect(asked[0]!.messages[0]!.content).toMatch(/facts are correct[\s\S]*set of rules/); expect(await say('tell me more')).not.toBe(answer);
    const n = asked.length; await say('remind me at 5 pm to call Sam'); await say('what is 12 times 12?'); expect(asked).toHaveLength(n); expect(reminders.list().length).toBeGreaterThan(0); aiFirst = false; await say('how do magnets work?'); expect(asked).toHaveLength(n + 1);
  });
  it('thinks again when the answer was wrong, and uses the checked one when it has it', async () => {
    answer = 'Magnets are made of cheese.'; await say('how do magnets work?'); answer = 'Tiny parts inside line up and pull together.'; expect(await say('that is wrong')).toMatch(/line up/); expect(asked.at(-1)!.messages[0]!.content).toMatch(/earlier answer was wrong: "Magnets are made of cheese/); expect(asked.at(-1)!.messages.at(-1)!.content).toMatch(/magnets/);
    aiFirst = true; answer = 'It is a kind of tea.'; await say('What is an API?'); expect(await say('No, that’s not correct')).toMatch(/^An API is a set of rules/); aiFirst = false; const n = asked.length; await say('tell me a joke'); expect(await say('wrong')).toMatch(/sorry/i); expect(asked).toHaveLength(n);
  });
  it('asks a small model carefully, without its character and the chat before', async () => { answer = 'Tea is a hot drink.'; await say('I had a long day at the office'); asked.length = 0; await say('Who invented the telephone?'); expect(asked[0]!.temperature).toBe(0.1); expect(asked[0]!.messages).toHaveLength(2); expect(asked[0]!.messages[0]!.content).not.toMatch(/otter/); });
  it('keeps every item of a list and its number', async () => { answer = 'Here are 4 fruits:\n1. **Apple**: It is sweet. Many like it.\n2. Mango: is it not lovely?\n3. Banana: soft.\n4. Kiwi: green.\n5. Plum: extra.\nWant more?'; expect(await say('give me 4 examples of fruits')).toBe('Here are 4 fruits:\n1. Apple: It is sweet. Many like it.\n2. Mango: is it not lovely?\n3. Banana: soft.\n4. Kiwi: green.'); });
  it('tells a question about the world from one about the two of you', () => { for (const q of ['who wrote Hamlet?', 'how does a fridge work', 'list 5 animals', 'can you tell me how planes fly?']) expect(worldly(q), q).toBe(true); for (const q of ['how are you?', 'what should I wear today', 'I like tea', 'do you like fish?', 'is it?', 'what is my plan']) expect(worldly(q), q).toBe(false); expect([listSize('5 ways to save money'), listSize('ways to save money'), listSize('in 5 minutes')]).toEqual([5, 0, 0]); });
  it('never asks back when it only answers', () => { const s = new ReplyShaper(3, 'who wrote it', '', { plainly: true }); s.take('Shakespeare wrote it.'); expect(s.take('Do you like him?')).toBeNull(); expect(s.followUp('I like plays a lot', 1)).toBeNull(); });
  it('hears a wish for more, and nothing else', () => { for (const t of ['yes', 'yaa', 'Tell me more', 'go on', 'yes please', 'more please', 'ok tell me more about it']) expect(wantsMore(t), t).toBe(true); for (const t of ['yes add milk to my list', 'no', 'more milk', 'ok bye']) expect(wantsMore(t), t).toBe(false); });
});

describe('the rest still works in between', () => {
  it('handles a reminder, a to-do and a question one after the other', async () => {
    expect(await say('remind me to call mum at 5 pm')).toMatch(/5:00/); expect(await say('what is inflation?')).toMatch(/prices/); await say('add milk to my to-do list'); expect(notes.todos().map((t) => t.text.toLowerCase())).toContain('milk'); expect(reminders.list()).toHaveLength(1);
    expect(await say('what are my reminders?')).toMatch(/mum/i); await say('done with milk'); expect(faces.at(-1)).toBe('celebrate.list'); await say('what is a token'); await say('add eggs to my list'); await say('add tea to my list'); await say('done with eggs'); expect(faces.at(-1)).toBe('celebrate.todo');
  });
});

describe('the quiz', () => {
  const go = { answer: /\bhe goes to work\b/i, right: 'He goes to work by bus.', bad: 'He go to work by bus.' }, about = { answer: /\bwe discussed the plan\b/i, right: 'We discussed the plan.', bad: 'We discussed about the plan.' };
  it.each(["not 'go' it needs to 'goes'", 'goes', 'He goes to work by bus', 'change go to goes', 'it should be goes'])('accepts "%s"', (t) => expect(solved(go, t)).toBe(true));
  it.each(['go', 'he went to work', 'he go to work', 'I do not know', 'bus'])('does not accept "%s"', (t) => expect(solved(go, t)).toBe(false));
  it('accepts taking a word away', () => { expect(solved(about, 'remove about')).toBe(true); expect(solved(about, 'about')).toBe(false); });
});
describe('small things people ask', () => {
  it.each([['what is the capital of Australia', 'The capital of Australia is Canberra.'], ["what's the capital of the uk?", 'The capital of the UK is London.'], ['capital of united states', 'The capital of the United States is Washington, D.C.'], ['what is brazil capital', 'The capital of Brazil is Brasília.'], ['what is the capital of south korea?', 'The capital of South Korea is Seoul.']])('%s', (q, a) => expect(known(q)?.say).toBe(a));
  it('makes room for a doubt', async () => { expect(await say('i have a doubt in python loops')).toMatch(/know about python loops\?/); expect(await say('I have a doubt')).toMatch(/What is it about/); expect(await say('I doubt it will rain')).toMatch(/^Nice words here today\./); });
  it('adds “also …” after something was saved, and leaves it alone otherwise', async () => { await say('remind me to like submit the report by friday 4 pm'); expect(reminders.list()[0]!.message).toMatch(/^submit the report/i); await say('also buy a gift for mom'); expect(notes.todos().map((t) => t.text.toLowerCase())).toEqual(['buy a gift for mom']); await say('what is a leap year?'); expect(out.at(-1)!.text).toMatch(/366/); await say('also the weather is so nice today'); expect(notes.todos()).toHaveLength(1); });
  it('asks a bigger model in its own way, and keeps the whole list', async () => { basic = false; answer = '1. Sleep at the same time.\n2. No screens.\n3. A cool room.\n4. Less coffee.\n5. Read a book.'; expect(await say('give me 5 tips to sleep better')).toBe(answer); expect(asked[0]!.messages[0]!.content).toMatch(/exactly 5 items/); expect(asked[0]!.maxTokens).toBeGreaterThanOrEqual(300); answer = ''; expect((await say('how do magnets work?')).length).toBeGreaterThan(5); });
  it('adapts at once when the model is changed in the middle of a chat', async () => { answer = 'They push and pull each other.'; await say('how do magnets work?'); basic = false; await say('how do volcanoes work?'); basic = true; await say('how do submarines work?'); const [a, b, c] = asked.map((r) => r.messages[0]!.content); expect(a).toBe(c); expect(b).not.toBe(a); expect(asked[1]!.maxTokens).toBeGreaterThan(asked[0]!.maxTokens); });
  it('keeps what it overheard, answers about it, and saves all of a long one', async () => { const long = `The budget is nine thousand dollars. ${'They talked about many other things for a while. '.repeat(900)}The end is near.`; chat.heard(long, 60); expect(out.at(-1)!.text).toMatch(/60 minutes/); expect(await say('what did they say about the budget?')).toContain('nine thousand'); await say('Save it as a note'); const saved = notes.notes(''); expect(saved.length).toBe(3); expect(saved.some((n) => n.text.endsWith('The end is near.'))).toBe(true); await say('undo'); expect(notes.notes('')).toHaveLength(0); chat.clear(); expect(asked).toHaveLength(0); });
  it('never promises to book, order or pay', async () => { for (const t of ['Can you book a table for me tonight?', 'could you please order a pizza', 'can you pay my bill']) expect(await say(t)).toMatch(/can’t do that one/); expect(asked).toHaveLength(0); expect(await say('can you add buy milk to my list')).not.toMatch(/can’t do that/); });
  it('is warm to a friend', async () => { expect(await say('you are my best friend')).toMatch(/mine|friends|happy/); expect(asked).toHaveLength(0); });
});
