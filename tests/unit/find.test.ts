/** Asking for anything that was saved, in everyday and spoken words, across reminders, to-dos, notes, documents, practice and chats. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ModelRouter } from '../../src/ai/router.ts';
import { findRequest, related, tidy, usualTime } from '../../src/features/conversation/find.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import { practiceAsk } from '../../src/features/coach/answers.ts';
import { DocumentService } from '../../src/features/documents/service.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { defaultSettings } from '../../src/shared/contract.ts';
import type { ChatMessage } from '../../src/shared/types.ts';
import { openDatabase } from '../../src/storage/database.ts';

const now = new Date(2026, 11, 28, 10, 7).getTime(), at = (d: number, h: number) => new Date(2026, 11, d, h).getTime(), DAY = 86_400_000;
let folder: string, db: ReturnType<typeof openDatabase>['db'], out: ChatMessage[], notes: NoteService, reminders: ReminderService, chat: ConversationService, memory: MemoryService, practised: string[], prompt: string, answer: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'quibbit-find-')); db = openDatabase(folder).db; out = []; practised = []; prompt = ''; answer = 'A model answer.'; notes = new NoteService(db); reminders = new ReminderService(db, () => {}, () => now); memory = new MemoryService(db);
  const fake = () => ({ id: 'builtin' as const, local: true, chat: async (r: { messages: { content: string }[] }, on: (t: string) => void) => { prompt = r.messages[0]!.content; on(answer); return answer; } });
  chat = new ConversationService({ db, notes, reminders, memory, settings: () => defaultSettings, now: () => now, router: new ModelRouter({ settings: () => defaultSettings, key: async () => '', builtin: fake, ollama: fake, online: fake, modelPath: () => ({ path: 'x', basic: false, label: 'm' }) } as never),
    out: { message: (m: ChatMessage) => out.push(m), partial() {}, idle() {}, changed() {}, speak() {}, practice: (t: string) => practised.push(t), face() {}, perform() {}, open() {}, adjust() {} } } as never);
  reminders.save({ message: 'Office meeting', dueAt: at(28, 14), repeat: 'none' }); reminders.save({ message: 'Dentist', dueAt: at(29, 9), repeat: 'none' });
  notes.saveNote({ title: 'Wifi password', text: 'The office wifi is otter-river-22' }); notes.saveNote({ title: 'Pricing ideas', text: 'Start at 19 a month. The client wants a yearly price.' }); notes.addTodo('Send the invoice'); notes.addTodo('Call the client');
  new DocumentService(db).add('Lease', 'other' as never, 'The landlord must give three months notice. The deposit is 900 euros.');
});
afterEach(() => { reminders.stop(); db.close(); rmSync(folder, { recursive: true, force: true }); });
const say = async (t: string) => { await chat.handle(t); return out.at(-1)!.text; };
const practise = () => { const s = db.prepare('INSERT INTO sessions (id, topic, style, level, brief, started_at) VALUES (?,?,?,?,?,?)'), a = db.prepare('INSERT INTO attempts (session_id, at, seconds, feedback) VALUES (?,?,?,?)'); s.run(1, 'My startup idea', 'casual', 2, '{}', now - 3 * DAY); s.run(2, 'Job interview', 'casual', 2, '{}', now - DAY); for (const [id, back, v] of [[1, 3, 50], [1, 3, 54], [2, 1, 68], [2, 1, 72]] as const) a.run(id, now - back * DAY, 60, JSON.stringify({ scores: { pace: v, fluency: v }, strength: 'You sounded calm.', fixes: [{ title: 'Pause more', detail: '' }] })); };

describe('bringing things up', () => {
  it.each<[string, RegExp]>([
    ['Can you bring me up some reminder regarding the, uh, office meeting at 2 o\'clock?', /2:00 PM: office meeting/], ['bring up the ofice meeting reminder', /2:00 PM: office meeting/], ['show me the reminder about the office meeting', /office meeting/], ['do i have anything at two o\'clock', /office meeting/], ['what is at 2 pm today', /office meeting/],
    ['uh can you like tell me if i have any reminders tomorrow', /Tomorrow at 9:00 AM.*dentist|dentist/i], ['tell me about my dentist appointment', /^Here it is.*dentist/], ['what is my next reminder', /office meeting/], ['what reminders did i miss', /missed nothing/], ['is there a reminder for the office meeting at 5 pm', /Nothing at 5:00 PM about that, but.*2:00 PM/],
    ['do i have any reminders or to-dos or notes', /office meeting.*invoice.*Wifi/], ['bring up my note about the wifi', /otter-river-22/], ['what did i write about wifi', /otter-river-22/], ['what is the wifi password', /otter-river-22/], ['do i have a note about the car', /don’t have a note about car/],
    ['bring up my to do about the invoice', /“Send the invoice” is on your list/], ['did i finish the invoice', /Not yet/], ['do i have to call the client', /on your list/], ['is there anything about the client', /Call the client.*yearly price/], ['bring me the dentist reminder and the invoice task', /dentist.*invoice/],
    ['what does my lease say about the deposit', /900 euros/], ['what documents do you have', /Lease/], ['give me the details of the standup', /don’t have/],
  ])('%s', async (q, want) => { const r = reminders.list().length, t = notes.todos().length, n = notes.notes().length; expect(await say(q)).toMatch(want); expect([reminders.list().length, notes.todos().length, notes.notes().length]).toEqual([r, t, n]); });
  it('says when a to-do is done', async () => { notes.toggleTodo(notes.todos()[0]!.id); expect(await say('did i send the invoice')).toMatch(/^Yes!/); });
  it('offers to set what is not there, and follows up on what it showed', async () => {
    expect(await say('bring up the reminder about the budget review at 4 pm')).toMatch(/don’t have.*Shall I set one for today at 4:00 PM/); expect(reminders.list()).toHaveLength(2); expect(await say('yes')).toMatch(/budget review/); expect(new Date(reminders.list().find((r) => /budget/i.test(r.message))!.dueAt).getHours()).toBe(16);
    await say('bring up the dentist reminder'); await say('move it to 11 am'); expect(new Date(reminders.list().find((r) => r.message === 'Dentist')!.dueAt).getHours()).toBe(11);
  });
  it('knows that a reminder is there already', async () => { expect(await say('remind me about the office meeting')).toMatch(/already have that one/); expect(reminders.list()).toHaveLength(2); });
});

describe('practice', () => {
  it.each<[string, RegExp]>([['how is my practice going', /going up/], ['what did i practice last', /yesterday, about “Job interview”, with 2 answers and 72 of 100/], ['did i practise today?', /Not today.*yesterday/], ['did i practice yesterday', /^Yes/], ['how many times did i practise', /2 sessions with 4 answers/], ['what should i practice next', /Job interview/], ['did i practise my startup idea', /My startup idea/], ['what are my levels', /out of 5/], ['how is my fluency', /Fluency: level/]])('%s', async (q, want) => { practise(); expect(await say(q)).toMatch(want); expect(practised).toEqual([]); });
  it('still starts a practice when asked to', async () => { practise(); for (const q of ['let\'s practise pricing', 'help me practice for an interview', 'I want to practice my startup idea']) await say(q); expect(practised).toHaveLength(3); });
  it('counts without any practice yet', async () => { expect(await say('how is my practice going')).toMatch(/not practised yet/); });
});

describe('leaves everything else alone', () => {
  it.each(['remind me to call mom at 5', 'give me a reminder at 5 to call the bank', 'add milk to my list', 'what is a task', 'how do i write a note to my boss', 'tell me something about space', 'tell me something interesting', 'do you know anything about football', 'what is the weather today', 'what day is it today', 'what should i put in my resume', 'what should i do about the client', 'what is pricing', 'how was your day', 'i have a meeting at 3', 'i wrote a letter today', 'tell me a story', 'show me a dance', 'what do you think about the news', 'who is the president', 'can you help me write an email', 'did i do well', 'what is up tonight', 'read me a story', 'where is Paris', 'open settings', 'take a note: buy tape', 'i need to finish my tasks today', 'when is christmas'])('%s', (q) => { const r = findRequest(q, now); expect(r?.sure ?? false).toBe(false); expect(practiceAsk(tidy(q))).toBeNull(); });
});

describe('learns how you say things, and your times', () => {
  it('learns the first words when you say it again in another way', async () => {
    answer = 'x'; await say('whats cooking at the workplace'); db.prepare("UPDATE messages SET text='Hmm, I don’t know that one well enough to answer.' WHERE id=(SELECT MAX(id) FROM messages)").run();
    expect(await say('do i have any office meeting reminder')).toMatch(/office meeting.*now I know what “whats cooking at the workplace” means/i); expect(await say('Whats cooking at the workplace?')).toMatch(/2:00 PM: office meeting/); await say('forget the phrase whats cooking at the workplace'); expect(chat.growth.phrases()).toEqual([]);
  });
  it('suggests the time you usually pick', async () => {
    const past = db.prepare("INSERT INTO reminders (message, due_at, time_zone, repeat, state) VALUES ('Gym',?,'UTC','none','done')"); past.run(at(20, 19)); expect(usualTime('gym', db)).toBeNull(); past.run(at(22, 19)); expect(usualTime('gym', db)).toEqual({ h: 19, m: 0 });
    expect(await say('remind me to go to the gym tomorrow')).toMatch(/usually pick 7:00 PM/); await say('yes'); expect(reminders.list().find((r) => /gym/i.test(r.message))!.dueAt).toBe(at(29, 19));
  });
  it('gives the model on this computer what belongs to the question', async () => { expect(related('am I ready for the office meeting?', { db, reminders, notes, memory }, now)[0]).toMatch(/Office meeting/); await say('how can I calm down before the office meeting'); expect(prompt).toContain('Office meeting'); });
});
