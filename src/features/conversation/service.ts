/**
 * One conversation turn: understand the request, act on it with rules, or ask the language model.
 * The model can only produce words. Creating or changing anything is always done by the code here.
 */
import { aboutMe } from './self.ts';
import { commandsIn, plainly, type Command } from './commands.ts';
import { attend, feeling, mirror, wantsOut, wantsTalk } from './friend.ts';
import { nextQuestion, remarks } from './mentor.ts';
import { backRequest, lookBack } from './back.ts';
import { find, findRequest, nothing, related, tell, tidy, usualTime } from './find.ts';
import { practiceAnswer, practiceAsk } from '../coach/answers.ts';
import { GrowthService, lessonRequest, plain as phraseKey, type Lesson } from '../growth/bond.ts';
import { dayItems, listsWork } from './day.ts';
import { english } from './english.ts';
import { insightRequest, InsightService, patternRequest } from '../insight/service.ts';
import { HabitService } from '../memory/habits.ts';
import { one } from '../../shared/words.ts';
import { isWrong, small, spelled } from './small.ts';
import { parsed, transaction, type Db, type Row } from '../../storage/database.ts';
import { readable } from '../../shared/errors.ts';
import type { ChatCard, ChatMessage, Correction, Feeling, LearningPath, PetMood, PracticeSession, Reminder, Room, Settings } from '../../shared/types.ts';
import type { ReminderService } from '../reminders/service.ts';
import type { NoteService } from '../notes/service.ts';
import type { MemoryService } from '../memory/service.ts';
import type { ModelRouter } from '../../ai/router.ts';
import { AnswerCache, steady } from '../../ai/cache.ts';
import { ModelError, type ChatTurn } from '../../ai/provider.ts';
import { answerPersona, checked, earlier, facts, friendPersona, mentorPersona, persona, pointPrompt, quoted, rethink, smallFriend, smallPersona } from '../../ai/prompts/index.ts';
import { describeTime, noteText, parseRequest, type ParsedRequest } from '../reminders/parse.ts';
import { checkInput, clean, ReplyGuard, takeover, withoutLinks } from '../../ai/guard.ts';
import { severalRequests } from './split.ts';
import { askedFeeling, empathy, factOf, feelingLine, quick, solved, wantsActions, wantsFact, wantsNear, ACTIONS, trick, type Game } from './fun.ts';
import { findMistakes } from '../coach/rules.ts';
import { repair, SentenceSplitter } from '../../speech/turns.ts';
import { depth, fallback, falseClaim, ReplyShaper } from '../../ai/shape.ts';
import { COMFORT, heavy, joke, kind, wantsCalm, wantsJoke } from '../care/calm.ts';
import { careRequest, type CareRequest } from '../care/service.ts';
import { parseAbout, relevant } from '../memory/about.ts';
import { fact, otherScript } from './facts.ts';
import { clarify } from './clarify.ts';
import { answerList, byWords, listRequest, type Answer } from './lists.ts';
import { changeIn, planIn } from './plans.ts';
import { itemsIn, lines, VERB, listed as thingsSaid, listEnds, mightDo, moreItems, newList, same } from './todos.ts';
import { isLong, mainPoints, pieces, tellPoints } from './long.ts';
import { wish } from './wishes.ts';
import { ArchiveService, named, recallRequest } from '../memory/archive.ts';
import { keySentences } from '../memory/digest.ts';
import { memoryRequest } from '../memory/service.ts';
import { begin, dare, next, wantsDare, wantsFlow, type Flow, type Turn } from '../growth/flows.ts';
import { ReviewService } from '../growth/review.ts';
import { focusRequest, type FocusRequest } from '../focus/service.ts';
import { FRESH, KEPT, loadThread, saveThread, wantsBack, type Thread } from './thread.ts';
import { askHeard, LISTEN, points, summary } from './overheard.ts';
import { doubt, further, known as knownThing, listSize, wantsMore, worldly } from './knowledge.ts';
import { ReportService, reportRequest } from '../report/service.ts';

export interface Output {
  message(m: ChatMessage): void; partial(text: string): void; idle(): void; changed(kind: 'notes' | 'todos' | 'reminders' | 'memory' | 'progress' | 'growth'): void;
  /** Called with each speakable piece; `last` closes the turn. */
  speak(text: string, last: boolean): void; practice(topic: string, interview: boolean): void;
  /** Starts or ends listening along. Returns whether it was on. */
  listen?(on: boolean): boolean;
  /** Asks the otter to do or show something, and how it feels now. */
  /** Called over to the pointer. Returns what it says, because sometimes it would rather not. */ come?(): string; perform(mood: PetMood, thing?: string): void; /** `kind` says what it celebrates, so each success looks different. */ face(mood: PetMood, kind?: string): void; feeling(): Feeling; rename(name: string): void;
  /** Water and break requests. Returns what to say. */
  care(r: CareRequest): string; breathe(minutes: number): void;
  /** Focus sessions and "don't disturb me". Returns what to say. */
  focus(r: FocusRequest): string; adjust(change: Partial<Settings>): void;
  /** One of the user's earlier mistakes, for the quiz. */
  mistake(turn: number): { said: string; better: string } | null;
  /** The own sound and picture of something that happened. See shared/sounds.ts. */
  effect?(name: string): void;
  /** Opens a page of the window. */ open?(page: Page): void;
  /** What the otter itself did today, from its diary. */ diary?(): string;
  /** Keeps a topic for the Practice page. */ topic?(topic: string): void;
  /** Does something with the app or the computer, and returns what to say. Null when it was not meant that way after all. */ run?(c: Command): Promise<{ say: string; options?: string[] } | null>;
  /** Makes a learning path with ordered steps. */ path?(topic: string, interview: boolean): Promise<LearningPath>; /** What is being practised now. */ session?(): PracticeSession | null;
  /** The messages of this part of the chat are gone. */ cleared?(): void;
  /** Something went wrong. For the log only, the person is told in the chat. */
  failed?(error: unknown): void;
}

export type Page = 'chat' | 'notes' | 'practice' | 'progress' | 'history' | 'settings';
const PAGES: Record<Page, string> = { chat: 'chat', notes: 'notes and lists', practice: 'practice', progress: 'progress', history: 'history', settings: 'settings' };
const MOST_WAITING = 20, TIME_UP = 'Your time is up';
/** Words around a time that is an answer: "5 pm would be great, thanks". */
const FILLER = /^(?:it|its|it's|is|about|reminder|remind|me|to|the|a|at|on|for|then|please|thanks|thank|you|fine|good|great|okay|ok|works?|would|will|be|that|that's|time|sharp|think|i|i'd|like|let's|just|set|make|do|better|best|perfect|and|so|hmm|well|actually|sorry|same|day|there|also|maybe|around)$/i;
/** Its own lines for "I did not understand". See ai/shape.ts. */
const UNSURE = /(?:not sure about that one|don’t know that one well enough|don’t want to guess|I did not catch it)/;
const NUDGE = /\(in \d+ minutes\)$/;
const YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|correct|right|please do|that works|perfect|yes please|exactly)\b[\s,.!]*(?:please|tomorrow|thanks|thank you|that's right|do it)?[.!]*$/i, NO = /^(?:no|nope|cancel|never ?mind|forget it|don't|stop)\b/i;
/** "Cancel the call reminder" and "don't disturb me" begin like a no, but they are requests of their own. */
const isNo = (t: string): boolean => NO.test(t) && t.split(/\s+/).length <= 8 && !listRequest(t) && !careRequest(t) && !focusRequest(t);
const CRISIS = /\b(?:kill(?:ing)? myself|suicid\w*|end(?:ing)? my life|want to die|hurt(?:ing)? myself|self[- ]harm|no reason to live|better off (?:dead|without me)|take my (?:own )?life|wish i (?:was|were) (?:dead|never born)|(?:end|ending) it all|tired of (?:living|being alive)|cutting myself|(?:do not|don['’]?t) want to (?:be alive|exist|wake up any ?more|be here any ?more|live(?! (?:in|with|here|there|at|on|near|alone|like|so|under)\b))|(?:can(?:no|['’]?)t) go on (?:living|any ?more|like this))\b/i;
const CARE = "I'm really glad you told me. This sounds very heavy, and you deserve real support from a person right now. If you might be in danger, please call your local emergency number. You can find a free, confidential helpline for your country at findahelpline.com. Is there someone you trust who could be with you now?";
/** In a talk, "what should I do?" asks a friend, not the to-do list. */
const SAVED = /\b(?:remind(?:er)?s?|to-?dos?|(?:my|the) (?:\w+ )?lists?|notes?|today|tomorrow|this week|schedule|calendar|plans?|tasks?)\b/i;
/** In a talk, only clear words like these save something. */
const EXPLICIT = /\b(?:remind(?:er)?|to-?do|(?:my|the|a) (?:\w+ )?list|note (?:down|that)|(?:take|make|add) a note|write (?:it|this|that) down|alarm|timer|cancel|delete|schedule)\b/i;
const PRACTICE = /\b(?:practi[cs]e|prepare(?: me)?|prep|rehearse|mock)\b/i;
const you = (t: string) => t.replace(/\bmy\b/gi, 'your').replace(/\bmyself\b/gi, 'yourself').replace(/\bI'm\b/g, "you're").replace(/\bI\b/g, 'you');
const low = (t: string) => (/^[A-Z][a-z]/.test(t) && !/^(?:I|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

const HELLO = ['How is your day going?', 'What have you been up to?', 'What would you like to talk about?', 'Tell me something good from today!', 'What’s the plan?', 'Anything new since we last talked?', 'What’s on your mind?'];
const START: Record<'morning' | 'day' | 'evening' | 'night', string[]> = { morning: ['Did you sleep well?', 'What would make today a good day?'], day: ['Did you have lunch yet?', 'How is it going so far?'], evening: ['How was your day?', 'What was the best part of today?'], night: ['Still awake? What’s keeping you up?', 'Long day?'] };
/** A greeting from this moment: the hour, what is planned, and what is still open. `about` holds things worth mentioning now. */
const hello = (name: string, now: number, turn: number, about: string[]): string => { const h = new Date(now).getHours(), part = h >= 5 && h < 12 ? 'morning' : h >= 17 && h < 22 ? 'evening' : h >= 12 && h < 17 ? 'day' : 'night', hi = one([part === 'morning' ? 'Good morning' : part === 'evening' ? 'Good evening' : 'Hello', 'Hey', 'Hi', 'Hello hello'], 0); return `${hi}${name ? `, ${name}` : ''}! ${about.length && turn % 2 ? one(about, turn) : one([...HELLO, ...START[part]], turn)}`; };
/** "When will you call the bank?", but "What time for the gym?" */
const whenFor = (t: string): string => (VERB.test(t) || /^(?:go|send|write|call|make|do|finish)\b/i.test(t) ? `When will you ${you(low(t))}?` : `What time for “${you(low(t))}”?`);
type Ask = Extract<ParsedRequest, { kind: 'ask' }>;
/** "I'll call you Mochi", "your name is Mochi". One or two words, so a sentence is never mistaken for a name. */
const RENAME = /\b(?:(?:i(?:'ll| will| want to| am going to|'m going to)|can i|let me) (?:call|name) you|your (?:new )?name is(?: now)?|(?:change|set) your name to) ["“']?([\p{L}][\p{L}\p{M}\p{N}'’-]{1,15}(?: [\p{L}][\p{L}\p{M}'’-]{1,10})?)["”']?(?: (?:from now on|now|okay|ok|please))*[.!?]*$/iu;

interface Done { say: string; short: string; label: string; card: ChatCard; kinds: ('notes' | 'todos' | 'reminders')[]; undo: () => void; nudge?: Ask }

export class ConversationService {
  /** Requests that still need an answer, oldest first. */
  /** Something to remove, waiting for a clear yes. */
  private confirm: Answer | null = null;
  private pending: Ask[] = []; private game: Game | null = null; /** How often it was asked about itself. */ private asks = 0; /** The last joke, story, word or game, for "another one". */ private fun = ''; /** The last thing it was told to remember, for "forget that". */ private learned = ''; private games = 0; private abort: AbortController | null = null; private corrections: Correction[] = []; private comforted = -Infinity; private turns = 0;
  /** A short guided talk in progress, the start of a request that still needs its rest, and a long text just read. */
  /** A reminder that was saved without saying what it is about. */ private nameless = 0; /** A to-do list being made, by voice, by typing or by both. */ private listing: { at: number; count: number } | null = null; private flow: Flow | null = null; private expecting: string | null = null; private long: string | null = null;
  /** How many exchanges back the last "what did you say before" went. */ private back = 0; /** A day being planned: what still needs a time. */ private insights: InsightService; private archive: ArchiveService; private cache: AnswerCache; private reports: ReportService; readonly reviews: ReviewService;
  private d: { db: Db; reminders: ReminderService; notes: NoteService; memory: MemoryService; router: ModelRouter; settings: () => Settings; out: Output; now?: () => number };
  /** Messages sent while an answer is still being written. They are shown at once and answered in order. */
  private waiting: { id: number; text: string; done: () => void }[] = []; private working = false; private current = 0;
  readonly growth: GrowthService;
  constructor(d: ConversationService['d']) { this.growth = new GrowthService(d.db); this.d = { ...d, out: { ...d.out, idle: () => { if (!this.waiting.length) d.out.idle(); } } }; this.archive = new ArchiveService(d.db); this.cache = new AnswerCache(d.db, d.now); this.reports = new ReportService(d.db); this.reviews = new ReviewService(d.db); this.insights = new InsightService(d.db); this.wake(loadThread(d.db, this.now())); }

  /** Which part of the chat is open. */
  private get room(): Room { return this.d.settings().room ?? 'general'; }
  /** When it changed the part by itself. Later, it goes back by itself too. */ private shifted = 0; /** In a talk: how often something heavy came up, and whether they only want to be heard. */ private weight = 0; private hush = false; /** Said once that there is no AI. */ private warned = false;
  /** Each part of the chat has its own messages, and an answer is built only on those. */
  history(limit = 200, room = this.room): ChatMessage[] { return (this.d.db.prepare('SELECT * FROM (SELECT * FROM messages WHERE room=? ORDER BY id DESC LIMIT ?) ORDER BY id').all(room, limit) as Row[]).map((r) => ({ id: r.id, role: r.role, text: r.text, at: r.at, card: r.card ? parsed<ChatCard | null>(r.card, null) : null, via: r.via, room: r.room })); }
  /** Clears one part of the chat, or all of them. */
  clear(room?: Room): void {
    this.stop(); this.weight = 0; this.hush = false; if (room) this.d.db.prepare('DELETE FROM messages WHERE room=?').run(room); else this.d.db.exec('DELETE FROM messages'); if (room === 'talk') return; this.cache.clear(); this.archive.clear(); this.corrections = []; this.pending = []; this.game = null; this.flow = null; this.expecting = null; this.long = null; this.listing = null; this.nameless = 0; this.back = 0; this.telling = null; this.along = null; this.aside = null; this.kept = null; saveThread(this.d.db, null);
  }

  /** A thread from hours ago. It does not get in the way of something new, and waits to be asked for. */
  private aside: Thread | null = null; private kept: string | null = null; private seen = 0;
  /** Everything open, as it can be written down. A question to delete something is left out: it is asked again, so nothing old is ever deleted by a late "yes". Overheard words stay in memory only. */
  private thread(): Thread | null {
    const { pending, game, flow, expecting, listing, nameless, telling } = this, long = this.long && this.long !== this.along?.text ? this.long : null, open = pending.length > 0 || Boolean(game || flow || expecting); if (!open && !telling && !long && !listing) return null;
    const last = this.history(4).findLast((m) => m.role === 'assistant'); return { at: this.now(), question: last?.text.replace(/^Let’s go on! I asked: /, '').slice(0, 1500) ?? '', options: last?.card?.type === 'choice' ? last.card.options ?? [] : [], open, state: { pending, game, flow, expecting, listing, nameless, telling, long } };
  }
  private wake(t: Thread | null): void {
    if (!t) return; if (this.now() - t.at > FRESH) { this.aside = t; return; } this.seen = t.at;
    const s = t.state as Record<string, any>; this.pending = Array.isArray(s.pending) ? s.pending : []; this.game = s.game?.answer instanceof RegExp ? s.game : null; this.flow = s.flow ?? null; this.expecting = typeof s.expecting === 'string' ? s.expecting : null; this.listing = s.listing ?? null; this.nameless = Number(s.nameless) || 0; this.telling = Array.isArray(s.telling?.more) ? s.telling : null; this.long = typeof s.long === 'string' ? s.long : null;
  }
  /** Writes the thread down after every message, so that nothing is lost when the app closes. */
  private keep(): void {
    try { const t = this.thread(), v = t ?? this.aside, text = JSON.stringify(v); this.seen = this.now(); if (t) this.aside = null; if (text === this.kept) return; this.kept = text; saveThread(this.d.db, v); } catch (error) { this.d.out.failed?.(error); }
  }
  /** The question that still waits for an answer, for a friendly reminder. */
  openThread(): string | null { const t = this.aside ?? this.thread(); return t?.open && t.question ? t.question : null; }
  /** "Let's continue", "where were we?" Returns false when there is nothing of that kind to go on with, and the words mean something else. */
  private async goOn(sure: boolean, id: number): Promise<boolean> {
    const old = this.aside; if (old && (sure || !this.thread())) { this.aside = null; this.wake({ ...old, at: this.now() }); }
    const t = old && !this.aside ? old : this.thread(); if (t?.open && t.question) { this.d.out.face('happy'); this.say(`Let’s go on! I asked: ${t.question}`, t.options.length ? { type: 'choice', title: '', options: t.options } : null); return true; }
    if (this.telling?.more.length) { this.explain(further(this.telling)); return true; }
    // The app was closed before an answer came.
    const before = this.history(60).filter((m) => m.id < id), last = before.at(-1); if (last?.role === 'user' && !this.history(60).some((m) => m.role === 'assistant' && m.id > last.id) && !wantsBack(last.text) && this.now() - last.at < KEPT) { this.current = last.id; await this.turn(last.id, last.text); return true; }
    // A bare "go on" right after an answer asks for more of it. After a pause, or at the start, it means the conversation.
    if (!sure && last && this.now() - last.at < 10 * 60_000) return false;
    if (t?.state.long) { this.say('You gave me a long text, and we were looking at it. Shall I save it, or do you want to talk about it?', { type: 'choice', title: '', options: ['Save it as a note', 'I want to talk'] }); return true; }
    const mine = before.findLastIndex((m) => m.role === 'user' && m.text.trim().split(/\s+/).length > 2 && !wantsBack(m.text)), said = before[mine], reply = before.slice(mine + 1).find((m) => m.role === 'assistant' && m.card?.type !== 'problem'); if (!said) { this.say('This is where we start! What would you like to talk about?'); return true; }
    const cut = (s: string, n: number) => { const x = s.replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n).replace(/\s\S*$/, '')}…` : x; }; this.say(`You said: “${cut(said.text, 140)}”${reply ? ` And I said: “${cut(reply.text, 200)}”` : ''} Go on, I’m listening!`); return true;
  }
  casualCorrections(): Correction[] { return this.corrections.slice(-12); }
  /** Stops the answer being written and forgets what was waiting. */
  stop(): void { this.abort?.abort(); this.abort = null; const w = this.waiting; this.waiting = []; for (const m of w) m.done(); }

  add(role: 'user' | 'assistant', text: string, card: ChatCard | null = null, via: string | null = null): ChatMessage {
    const at = this.now(), { room } = this, id = Number(this.d.db.prepare('INSERT INTO messages (role, text, at, card, via, room) VALUES (?,?,?,?,?,?)').run(role, text, at, card ? JSON.stringify(card) : null, via, room).lastInsertRowid), m = { id, role, text, at, card, via, room };
    this.d.out.message(m); return m;
  }
  /** Something Quibbit says without being asked, such as a greeting. */
  say(text: string, card: ChatCard | null = null, aloud = true): void { this.add('assistant', text, card); if (aloud) this.d.out.speak(text, true); this.d.out.idle(); }

  async handle(input: string): Promise<void> {
    const text = clean(input).trim(); if (!text) return this.d.out.idle();
    // These can never wait behind a long answer.
    if (CRISIS.test(text) || /^(?:(?:please |quibbit )?(?:stop|wait|cancel|be quiet|shut up|never ?mind))[.! ]*$/i.test(text)) this.stop();
    else if (this.waiting.length >= MOST_WAITING) return this.say('That is a lot at once! Let me finish these first, then send me the rest.', null, false);
    const { id } = this.add('user', text); if (this.working) return new Promise((done) => this.waiting.push({ id, text, done }));
    this.working = true; try { await this.answer(id, text); for (let m = this.waiting.shift(); m; m = this.waiting.shift()) { try { await this.answer(m.id, m.text); } finally { m.done(); } } } finally {
      // Whatever happened, nobody is left waiting for an answer that never comes.
      this.working = false; const left = this.waiting; this.waiting = []; for (const m of left) m.done(); this.keep();
    }
  }
  /** One message that fails is explained in the chat, and the ones after it still get their answers. */
  private async answer(id: number, text: string): Promise<void> {
    try { await this.turn(id, text); } catch (error) { this.abort = null; this.d.out.failed?.(error); const line = readable(error); this.say(line, { type: 'problem', title: line, action: 'retry' }); }
  }
  /** Brings up what they ask for, from everything they saved. Returns false when it is not that kind of question. */
  private lookUp(text: string, id: number): boolean {
    const { d } = this, now = this.now(), show = (say: string, options: string[], card: ChatCard | null = null) => { this.expecting = null; this.confirm = null; d.out.face('read'); this.say(this.meantBefore(say, text, id), card ?? (options.length ? { type: 'choice', title: '', options } : null)); return true; };
    const ask = practiceAsk(tidy(text)); if (ask) { const a = practiceAnswer(ask, d.db, now); return show(a.say, a.options); }
    // "Remind me about the office meeting", which is already there with its time.
    const again = /^(?:please )?remind me (?:about|of) (?:the |my )?([^\d]{3,60})$/i.exec(text.replace(/[.!?]+$/, ''))?.[1], have = again && !this.expecting ? byWords(d.reminders.list(), again, now) : []; if (have.length === 1) { const r = have[0]!, when = describeTime(r.dueAt, now); return show(`You already have that one: ${low(when)}, ${you(low(r.message))}. Say “move it to 5 PM” to change it.`, [], { type: 'reminder', id: r.id, title: r.message, detail: when }); }
    if (listRequest(text) || pageRequest(text)) return false; const r = findRequest(text, now); if (!r || (this.expecting && !r.sure)) return false;
    const f = find(r, d, now), one = f.hits.length === 1 ? f.hits[0]! : null; if (!r.sure && (!f.hits.length || (f.hits.every((h) => h.shelf === 'fact') && r.words.length < 2) || (r.words.length < 2 && f.hits.length > 6))) return false;
    if (!f.hits.length) {
      const talked = r.words.length && r.shelves.length > 3 ? this.archive.answer({ topic: r.label, from: 0, until: this.d.db.prepare('SELECT at FROM messages WHERE id=?').get(id)?.at as number ?? now, when: '' }, now) : ''; if (talked.startsWith('Yes!')) return show(`Nothing saved about ${r.label}, but we talked about it. ${talked.slice(5)}`, []);
      const name = r.label && r.label[0]!.toUpperCase() + r.label.slice(1), set = name && r.shelves.includes('reminder') && r.shelves.length < 4 && r.hour ? parseRequest(`remind me ${r.day && !/week|yesterday/.test(r.day.name) ? r.day.name : ''} at ${r.hour.h}:${String(r.hour.m).padStart(2, '0')}${r.hour.half || r.hour.h > 12 ? '' : r.hour.h < 7 || r.hour.h === 12 ? ' pm' : ' am'} to go`.replace(/ {2,}/g, ' ').replace(/(\d+):(\d\d)$/, '$1:$2'), now) : null;
      if (set?.kind === 'reminder') { const at = set.dueAt, when = low(describeTime(at, now)); show(`${nothing(r)} Shall I set one for ${when}?`, ['Yes, set it', 'No, thanks']); this.confirm = { say: '', confirm: { run: () => { const x = d.reminders.save({ message: name, dueAt: at, repeat: 'none' }); d.notes.remember('Reminder removed', () => d.reminders.act(x.id, 'cancel')); return `Done! ${describeTime(at, now)}: ${low(name)}.`; }, no: 'Okay, I won’t.' }, changed: ['reminders'] }; return true; }
      return show(nothing(r), name && r.shelves.length < 4 && r.shelves.includes('reminder') ? [`Remind me about ${r.label}`] : name && r.shelves[0] === 'todo' ? [`Add ${r.label} to my list`] : []);
    }
    const said = tell(r, f, now); if (one?.reminder) return show(said, [], { type: 'reminder', id: one.id, title: one.name, detail: describeTime(one.at!, now) });
    const shelves = new Set(f.hits.map((h) => h.shelf)); return show(said, [...(one?.todo && !one.todo.done ? [`Mark ${one.name} as done`] : one?.shelf === 'practice' ? [`Practise ${one.name}`] : []), ...(shelves.has('note') || shelves.has('todo') || shelves.has('reminder') ? ['Open my notes'] : [])]);
  }
  /** It did not understand, and now they said it in another way. That is the moment to learn what the first words mean. */
  private meantBefore(say: string, text: string, id: number): string {
    if (!this.d.settings().useMemory) return say; const l = this.history(8).filter((m) => m.id < id), first = l.findLast((m) => m.role === 'user')?.text.trim() ?? '';
    if (!UNSURE.test(l.at(-1)?.text ?? '') || first.split(/\s+/).length > 12 || first.length < 4 || phraseKey(first) === phraseKey(text) || !checkInput(first).ok) return say; try { this.growth.teach(first, 'do', text, this.now()); } catch { return say; }
    const kept = this.growth.known(first); if (kept) this.d.notes.remember('Forgotten again', () => { this.growth.unteach(kept.id); }); this.d.out.changed('growth'); return `${say} And now I know what “${first.replace(/[?.!]+$/, '')}” means. Say “undo” if that is wrong.`;
  }
  private lesson(l: Lesson, id: number): void {
    const { growth, d } = this, { out } = d, kept = (at: number) => { d.notes.remember('Forgotten again', () => { growth.unteach(at); }); out.changed('growth'); out.face('proud'); };
    if (l.do === 'how') { out.face('love'); return this.say(growth.told(this.now())); }
    if (l.do === 'list') { const p = growth.phrases(); return this.say(p.length ? `You taught me ${p.length}: ${p.slice(0, 6).map((x) => `“${x.say}”`).join(', ')}${p.length > 6 ? ' and more' : ''}. You can see and remove them on the Progress page.` : 'Nothing yet. Try: when I say good night, say sleep well.'); }
    if (l.do === 'forget') { const p = growth.phrases().find((x) => phraseKey(x.say) === phraseKey(l.say)); if (!p) return this.say(`I don’t know a phrase “${l.say}”.`); growth.unteach(p.id); d.notes.remember('I know that again', () => { growth.teach(p.say, p.kind, p.does); }); out.changed('growth'); return this.say(`Okay, “${p.say}” is a normal phrase again.`); }
    if (l.do === 'correct') { const asked = this.history(12).filter((m) => m.role === 'user' && m.id < id).at(-1)?.text.trim() ?? ''; if (!asked || asked.length > 200) return this.say('What was that about? Say it like: when I ask “…”, say “…”.'); kept(growth.teach(asked, 'say', l.does, this.now())); return this.say(`Thank you, I learned that. Next time you say “${asked}”, I’ll answer: ${l.does}`); }
    kept(growth.teach(l.say, l.kind, l.does, this.now())); this.say(l.kind === 'say' ? `Learned! When you say “${l.say}”, I’ll say: ${l.does}` : `Learned! “${l.say}” now means: ${l.does}.`);
  }
  /** Opens another part of the chat, and takes the message that led there along. */
  private goTo(room: Room, id: number, byItself = true): void {
    if (room === this.room) return; this.d.out.adjust({ room }); if (this.room !== room) return;
    const move = this.d.db.prepare('UPDATE messages SET room=? WHERE id=?'); for (const m of [id, ...this.waiting.map((w) => w.id)]) move.run(room, m); this.shifted = byItself && room !== 'general' ? this.now() : 0; this.weight = 0; this.hush = false; this.see();
  }
  private see(): void { const s = this.d.settings(); this.archive.sees = s.linkTalks ? 'all' : this.room === 'talk' ? 'talk' : 'rest'; }
  /** Where this message belongs, when that is clear. Something to do is done wherever they are, so it never moves them. */
  private shift(text: string, id: number): void {
    const s = this.d.settings(); /* Asked for plainly, so a quiz or a question that is still open ends here. */ if (s.autoRoom && this.room !== 'talk' && wantsTalk(text)) { this.pending = []; this.game = null; this.flow = null; this.confirm = null; this.expecting = null; }
    if (!s.autoRoom || this.pending.length || this.game || this.flow || this.confirm || this.expecting || isLong(text)) return; const f = feeling(text);
    if (this.room !== 'talk') { if ((wantsTalk(text) || (f && f !== 'happy' && f !== 'tired' && (text.trim().split(/\s+/).length > 3 || /^i(?:['’]m| am| feel)\b/i.test(text.trim())))) && !wantsCalm(text) && !english(text) && !this.practiceTopic(text) && !severalRequests(text, this.now()).length) return this.goTo('talk', id); }
    // Much later, a talk that was opened by itself is over.
    if (this.shifted && !f && this.seen && this.now() - this.seen > 30 * 60_000) this.goTo('general', id);
  }
  private greet(room: Room): string {
    if (room === 'general') return 'Okay, back to everything. What’s next?'; if (room === 'practice') return `Practice time! I listen, tell you one thing to improve, and ask the next question. ${nextQuestion(this.d.out.session?.() ?? null, this.turns, [], '')}`;
    // A friend remembers what was hard the last time.
    const last = this.history(60, 'talk').findLast((m) => m.role === 'user' && this.now() - m.at > 6 * 3_600_000 && this.now() - m.at < 21 * 86_400_000 && !['happy', null].includes(feeling(m.text)) && mirror(m.text)); return last ? `I’m here. ${named(last.at, this.now())} you told me: ${low(mirror(last.text)!)}. How is that now?` : 'I’m all ears, and there’s no hurry. This stays between us. What’s on your mind?';
  }
  /** Does what was asked, right away. Returns whether that was everything in the message. */
  private async command(found: Command[], rest: string, id: number): Promise<boolean> {
    const { out, memory } = this.d, said: string[] = []; let card: ChatCard | null = null;
    for (const c of found) {
      if (c.do === 'say') said.push(c.say);
      else if (c.do === 'set') { if (c.change.useMemory === false && this.room !== 'general') this.see(); out.adjust(c.change); if (c.change.linkTalks !== undefined) this.see(); said.push(c.say); }
      else if (c.do === 'room') { const same = this.room === c.room; this.goTo(c.room, id, false); if (this.room === 'talk') out.face('listen'); said.push(same && c.room === 'talk' ? 'I’m all ears. Tell me.' : this.greet(c.room)); }
      else if (c.do === 'clear') { const { room } = this; this.confirm = { say: '', confirm: { run: () => { this.clear(room); out.cleared?.(); return 'All clean. A fresh start!'; }, no: 'Okay, I kept it.' } }; said.push(`Shall I delete all messages in ${room === 'talk' ? 'Conversation' : room === 'practice' ? 'Practice' : 'General'}? Notes, lists and reminders stay. This can’t be undone.`); card = { type: 'choice', title: '', options: ['Yes, delete them', 'No, keep them'] }; }
      else if (c.do === 'forget') { this.confirm = { say: '', confirm: { run: () => { memory.clear(); out.changed('memory'); return 'Done. I forgot what I knew about you.'; }, no: 'Okay, I kept it.' } }; said.push('Shall I forget everything you told me about yourself? This can’t be undone.'); card = { type: 'choice', title: '', options: ['Yes, forget it', 'No, keep it'] }; }
      else if (c.do === 'topics') { for (const t of c.topics) out.topic?.(t); said.push(`Added ${c.topics.length} topics to your practice list: ${c.topics.join(', ')}.`); card = { type: 'choice', title: '', options: [`Practise ${c.topics[0]}`, 'Later'] }; }
      else if (c.do === 'plan' && out.path) { const p = await out.path(c.topic, c.interview), next = p.steps.find((s) => !s.done) ?? p.steps[0]!; said.push(`Here is your path for ${p.topic}:\n${p.steps.map((s, i) => `${i + 1}. ${s.title}${s.done ? ' (done)' : ''}`).join('\n')}\nIt is on the Practice page too. Shall we start?`); card = { type: 'choice', title: '', options: [`Practise ${next.title}`, 'Later'] }; }
      else { const r = await out.run?.(c); if (r) { said.push(r.say); if (r.options?.length) card = { type: 'choice', title: '', options: r.options }; } }
    }
    if (!said.length) return false; const more = rest ? severalRequests(rest, this.now()) : []; if (more.length) this.act(more, said.join(' ')); else this.say(said.join(' '), card); return true;
  }
  /** In a talk. A strong model answers by itself, with its own instructions. Without one, fixed rules listen better than a very small model does. */
  private async friend(text: string): Promise<boolean> {
    const state = await this.d.router.status(), s = { ok: state.ok && !state.trouble, basic: state.basic }, f = feeling(text), around = () => ({ turn: this.turns, mine: this.history(12).filter((m) => m.role === 'assistant').map((m) => m.text), heavy: this.weight, quiet: this.hush, said: this.history(12).filter((m) => m.role === 'user').map((m) => m.text).join(' ') });
    if (f && f !== 'happy') this.weight++; const a = attend(text, around(), !s.ok); if (a?.quiet !== undefined) this.hush = a.quiet; if (!a || (s.ok && !s.basic && a.quiet !== true && !a.options)) { if (f) this.d.out.face(f === 'happy' ? 'celebrate' : f === 'sad' || f === 'lonely' ? 'hug' : 'love'); return false; }
    this.d.out.face(a.face); this.say(a.say, a.options ? { type: 'choice', title: '', options: a.options } : null); return true;
  }
  /** In practice: a small correction, then the next question. */
  private async mentor(text: string, found: Correction[]): Promise<boolean> {
    if (text.split(/\s+/).length < 4 || /\?\s*$/.test(text) || worldly(text) || this.practiceTopic(text)) return false; const s = await this.d.router.status(); if (s.trouble) s.ok = false; this.fix = found.length ? remarks(found, this.turns) : ''; if (s.ok && !s.basic) return false;
    const all = this.history(40); this.say(`${remarks(found, this.turns)} ${nextQuestion(this.d.out.session?.() ?? null, this.turns, all.filter((m) => m.role === 'assistant').map((m) => m.text), all.filter((m) => m.role === 'user').map((m) => m.text).join(' '))}`); this.d.out.face(found.length ? 'encourage' : 'proud'); return true;
  }
  private fix = '';
  private async turn(id: number, text: string): Promise<void> {
    const { out } = this.d, name = this.d.settings().petName; this.current = id;
    if (CRISIS.test(text)) { this.pending = []; this.flow = null; this.expecting = null; out.face('love'); return this.say(CARE); }
    const taught = this.pending.length || this.game || this.flow || this.confirm || this.expecting ? null : this.growth.known(text); if (taught?.kind === 'say') { out.face('happy'); return this.say(taught.does); } if (taught) text = taught.does;
    const verdict = checkInput(text); if (!verdict.ok) { this.pending = []; this.expecting = null; out.face(verdict.reason === 'harm' ? 'confused' : 'giggle'); return this.say(verdict.reply); }
    // Rules listen for the request itself, so a greeting by name in front of it is dropped.
    const words0 = text.replace(new RegExp(`^(?:(?:hey|hi|hello|ok|okay)[ ,]+)?(?:${name.replace(/[^\p{L}\p{N} ]/gu, '.')}|quibbit)[ ,!.]+(?=\\S)`, 'iu'), '');
    this.see(); const { found: wanted, rest } = commandsIn(repair(words0), this.d.settings(), this.now()); if (wanted.length && (await this.command(wanted, rest, id))) { this.seen = this.now(); return; }
    // "Turn off the water reminders" means its own nudges, unless they saved such a reminder themselves.
    const nudge = careRequest(words0); if (nudge?.do === 'set' && nudge.minutes === 0 && !byWords(this.d.reminders.list(), nudge.what, this.now()).length) return this.say(out.care(nudge));
    this.shift(words0, id); if (this.room !== 'general' && wantsOut(words0)) { const was = this.room; this.goTo('general', id); if (this.d.settings().room === 'general') { out.face('happy'); return this.say(was === 'talk' ? 'Okay. Thank you for talking with me. I’m here whenever you need me.' : 'Well done today! Practice is over. What’s next?'); } }
    // What is said in a talk stays there, unless they connected it with the rest.
    const apart = this.room === 'talk' && !this.d.settings().linkTalks;
    if (!apart && this.d.settings().useMemory && [...this.d.memory.learn(text), ...this.d.memory.notice(text, this.now())].length) out.changed('memory');
    const found = apart ? [] : findMistakes(text); this.corrections.push(...found);
    for (const c of found) this.d.db.prepare("INSERT INTO corrections (said, better, why, origin, at, context) VALUES (?,?,?,?,?,'chat')").run(c.said, c.better, c.why, c.from, this.now());
    for (const c of found) this.reviews.add(c.said, c.better, this.now());
    let plainText = this.meant(spelled(repair(words0))); this.turns++;
    // Hours later, the next words are not an answer to the old question.
    if (this.seen && this.now() - this.seen > FRESH) { const t = this.thread(); if (t) { this.aside = { ...t, at: this.seen }; this.pending = []; this.game = null; this.flow = null; this.expecting = null; this.listing = null; this.nameless = 0; this.telling = null; this.long = null; } this.confirm = null; } this.seen = this.now();
    const goOn = wantsBack(plainText); if (goOn && (await this.goOn(goOn.sure, id))) return;
    // About the chat itself. Each "and before that" goes one further back.
    // Words it was taught. In the middle of a question or a game, they are the answer to that instead.
    const lesson = this.pending.length || this.game || this.flow || this.confirm ? null : lessonRequest(text); if (lesson) return this.lesson(lesson, id);
    // A question about something saved is answered before anything could be saved from its words. What was waiting for an answer goes on waiting.
    if (wantsActions(plainText)) { out.face('happy'); return this.say('Here are some things I can do. Tap one, or just say it, like “climb”.', { type: 'choice', title: '', options: ACTIONS }); }
    if (!this.flow && !this.game && !isLong(text) && !(this.room === 'talk' && !SAVED.test(plainText)) && this.lookUp(plainText, id)) return;
    const look = backRequest(plainText), wentBack = this.back; this.back = 0; /* A full question means the answer before the one just given. A bare "before that" can mean anything, unless they were looking back already. */ const from = wentBack || (/\bdid\b/i.test(plainText) ? 1 : 0); if (look && (look.step !== 'more' || from)) { const told = lookBack(look, this.history(200).filter((m) => m.id < id), from); this.back = told.at; return this.say(told.say); }
    if (/^(?:please )?(?:stop|that's it|it(?:'s| is) over|stop (?:it|listening(?: along)?|now))[.! ]*$/i.test(plainText) && out.listen?.(false)) return this.say('Okay, one moment. I’m putting it together.');
    if (LISTEN.test(plainText) && out.listen) { out.listen(true); return this.say('Okay, I’m listening along: to the computer and to the room. Say or press “Stop” when it is over.'); }
    if (this.along && this.now() - this.along.at < 2 * 3_600_000) { const told = askHeard(plainText, this.along.text); if (told) { this.long = this.along.text; return this.say(told, { type: 'choice', title: '', options: ['Save it as a note'] }); } }
    const start = this.expecting, long = this.long; this.expecting = null; this.long = null; const /* In a talk, "I have to see my boss tomorrow" is something they tell, not something to save. */ told0 = this.room === 'talk' && !EXPLICIT.test(plainText), whole = isLong(text) || told0 ? [] : severalRequests(plainText, this.now());
    // A question of their own, or a request about something else, is not the answer to what it asked.
    const other = start && !start.endsWith(':') && (/\?\s*$|^(?:what|who|why|how|where|can you|could you|do you|are you|is|tell me|quiz me|show me|i (?:think|feel|love|hate|like|am|was)|i'm)\b/i.test(plainText) || aboutMe(plainText, this.d.settings(), 0) !== null);
    if (start && !other) { if (isNo(plainText)) return this.say('Okay, never mind.'); if (!whole.length && !clarify(plainText, false)) plainText = `${start} ${start.endsWith(':') ? plainText : low(plainText)}`; }
    const sure = this.confirm; this.confirm = null; if (sure) { if (/^(?:yes|yeah|yep|sure|ok(?:ay)?|do it|remove (?:it|them)|delete (?:it|them))\b/i.test(plainText) && plainText.split(/\s+/).length < 6) { const line = sure.confirm!.run(); sure.changed?.forEach((k) => out.changed(k)); if (sure.sign) out.effect?.(sure.sign); return this.say(line); } if (isNo(plainText)) return this.say(sure.confirm!.no ?? 'Okay, I kept it.'); }
    if (this.answerPending(plainText)) return;
    if (this.flow) { const f = this.flow; this.flow = null; if (/^(?:stop|cancel|never ?mind|not now|quit|exit)\b/i.test(plainText)) return this.say('Okay, we can do that another time.'); if (f.kind === 'day' && f.left.length) { if (this.timed(f, plainText)) return; } else if (f.kind === 'day' ? !/\?\s*$/.test(plainText) && !aboutMe(plainText, this.d.settings(), 0) : !whole.length && !aboutMe(plainText, this.d.settings(), 0)) return this.go(next(f, plainText)); }
    if (long && /\bsave\b.*\bnote\b|^save (?:it|this)\b/i.test(plainText)) { /* One note holds 20,000 characters. A long film or a long text becomes several, so nothing is lost. */ const title = long.trim().split(/\s+/).slice(0, 8).join(' ').slice(0, 80), parts = long.match(/[\s\S]{1,19000}(?=\s|$)|[\s\S]{1,19000}/g) ?? [long], all = parts.map((text, i) => this.d.notes.saveNote({ title: parts.length > 1 ? `${title} (${i + 1} of ${parts.length})` : title, text: text.trim() })), n = all[0]!; this.d.notes.remember(all.length > 1 ? 'Notes removed' : 'Note removed', () => { for (const x of all) this.d.db.prepare('DELETE FROM notes WHERE id=?').run(x.id); }); out.changed('notes'); return this.say('Saved in your notes.', { type: 'note', id: n.id, title: n.title }); }
    if (this.game) { const g = this.game; this.game = null; const right = solved(g, text); if (g.review && (right || text.split(/\s+/).length > 1 || !/\?$/.test(text))) this.reviews.grade(g.review, right, this.now()); if (right) { out.face('celebrate', 'quiz'); return this.say(`Yes, that’s right! “${g.right}” ${g.review ? 'It is sticking.' : ''} Want another one? Say “quiz me”.`.replace(/ {2,}/g, ' ')); } if ((text.split(/\s+/).length > 2 || g.review) && !/\?$/.test(text) && !whole.length) { out.face('encourage'); return this.say(`Good try! The answer is “${g.right}” Say “quiz me” for another.`); } }
    if (/^(?:please )?(?:undo|undo (?:that|it|this|the last (?:one|thing))|take (?:that|it) back|(?:actually |no,? |wait,? )*(?:bring|get|put) (?:it|that|them) back)(?: please)?[.! ]*$/i.test(plainText)) { const label = this.d.notes.undo(); for (const k of ['notes', 'todos', 'reminders', 'memory', 'progress'] as const) out.changed(k); this.d.reminders.check(); if (label) out.effect?.('undo'); return this.say(label ? `Done. ${label}.` : 'There is nothing to undo.'); }
    const keep = /^(?:(?:please|can you|could you) )*(?:add|save|put|keep) (?:the topic )?(.{3,120}?) (?:to|in|as) (?:my |a |the )?(?:practi[cs]e(?: topics?| list| page)?|practi[cs]e|topics)[.! ]*$/i.exec(plainText)?.[1]; if (keep && out.topic) { const t = keep.replace(/^["“]|["”]$/g, ''), topic = t[0]!.toUpperCase() + t.slice(1); out.topic(topic); return this.say(`“${topic}” is in your practice topics now. Shall we try it?`, { type: 'choice', title: '', options: [`Practise ${topic}`, 'Later'] }); }
    const vague = /^(?:add|put) (?:this|that|it)(?: one)? to (?:my |the )?(?:(?:[\w-]+ )?list|to-?dos?|to do|tasks)[.! ]*$/i.test(plainText) ? this.justSaid(id) : null; if (vague?.length) return this.act(vague.map((t) => ({ kind: 'todo', text: t })));
    if (!start && !told0 && !isLong(text) && this.organise(plainText, spelled(repair(lines(words0))), whole)) return;
    if (this.fun && /^(?:(?:ok|okay|haha|hehe|yes|please|tell me|give me|and|now)[ ,]+)*(?:another(?: one)?|one more(?: time)?|more|again|next(?: one)?)(?: please)?[.!? ]*$/i.test(plainText)) plainText = this.fun;
    // "My name is Rahul" is an answer on its own. With more behind it, the name is kept and the rest is answered as usual.
    const called = /^(?:hi,? |hello,? |hey,? )?(?:my name is|my name's|(?:you can |please )?call me|i am called) ([\p{L}'-]{2,30}(?: \p{Lu}[\p{L}'-]{1,30})?)(?=[.!, ]*$|(?:,| and) )/iu.exec(plainText)?.[1];
    if (called && !/^(?:when|later|back|tomorrow|today|at|on|if|after|before|a|an|the|by|again|now|not|in|crazy|please|as|for|mr|ms|dr)\b/i.test(called) && !takeover(called)) { const n = called[0]!.toUpperCase() + called.slice(1); out.adjust({ name: n }); if (/^\W*$/.test(plainText.slice(plainText.toLowerCase().indexOf(called.toLowerCase()) + called.length))) { out.face('wave'); return this.say(`Nice to meet you, ${n}! What do you like to do?`); } }
    if (/^(?:do you (?:know|remember) my name|what(?:'s| is) my name|who am i)[?.! ]*$/i.test(plainText)) { const n = this.d.settings().name; return this.say(n ? `You’re ${n}, of course!` : 'You haven’t told me yet. What’s your name? Say it like “My name is Sam”.'); }
    // "Cancel it", right after something was set, means that thing.
    const made = /^(?:(?:no|oh|wait|actually|please)[ ,]+)*(?:cancel|delete|remove) (?:it|that|that one|this)(?: please)?[.! ]*$/i.test(plainText) ? this.history(8).findLast((m) => m.role === 'assistant' && m.card && ['reminder', 'todo', 'note'].includes(m.card.type)) : undefined;
    if (!made && /^(?:cancel|delete|remove) (?:it|that)[.! ]*$/i.test(plainText)) return this.say('I’m not sure which one you mean. Say it like “cancel the milk reminder”.');
    if (!this.fun && /^(?:another one|one more)[.!? ]*$/i.test(plainText)) return this.say('Another what? Pick one!', { type: 'choice', title: '', options: ['Tell me a joke', 'Teach me a new word', 'Ask me a question'] });
    if (made?.card) plainText = `delete the ${made.card.type === 'todo' ? 'to-do' : made.card.type} about ${made.card.title}`;
    if (/^what did i just say[?.! ]*$/i.test(plainText)) { const mine = this.history(6).filter((m) => m.role === 'user' && !/^what did i just say/i.test(m.text)).at(-1); if (mine) return this.say(`You said: “${mine.text.slice(0, 300)}”`); }
    if (/^(?:what is|what's|tell me) your name[?.! ]*$/i.test(plainText)) { out.face('wave'); return this.say(`I’m ${this.d.settings().petName}! ${this.d.settings().name ? 'Nice to talk to you.' : 'And what is your name?'}`); }
    if (this.learned && /^forget (?:that|it|this|what i (?:just )?said)[.! ]*$/i.test(plainText)) { const what = this.learned; this.learned = ''; return this.known({ do: 'forget', what }); }
    if (/^(?:what (?:did i (?:say|do|get) wrong|(?:was|were|is|are) (?:wrong|my mistakes?)(?: (?:with|in) (?:that|my (?:sentence|english)))?|mistakes? did i make)|did i (?:make (?:a|any) mistakes?|say (?:that|it) (?:right|correctly|wrong))|was (?:that|my english) (?:right|correct|ok|okay|good))[?.! ]*$/i.test(plainText)) return this.reportMistakes();
    if (patternRequest(plainText)) return this.patterns();
    if (insightRequest(plainText)) { const s = this.d.settings(), i = this.insights.build(30, s.water ? s.waterGoal : 0, this.now()); out.face('proud'); return this.say(i.say, { type: 'choice', title: '', options: i.enough ? ['Open my progress', 'Quiz me'] : ['Ask me a question', 'Quiz me'] }); }
    if (moveRequest(plainText)) { out.open?.('settings'); return this.say('In Settings, open “Data and help”. “Export everything” makes one file with all of it. On the other computer, choose “Import everything” and pick that file.'); }
    const page = pageRequest(plainText); if (page && out.open) { out.open(page); return this.say(`Here you go, your ${PAGES[page]}.`, null); }
    if (out.diary && /^(?:(?:so|and|hey|ok|tell me) )*(?:what (?:have you been (?:doing|up to)|did you do|were you doing|have you done)(?: (?:today|all day|so far|lately|while i was (?:away|gone)))*|how was your day|(?:show|open)(?: me)? your (?:diary|activity))[?.! ]*$/i.test(plainText)) return this.say(out.diary());
    const told = memoryRequest(plainText); if (told) return this.known(told);
    const quiet = focusRequest(plainText), timer = quiet && (quiet.do === 'left' || (quiet.do === 'end' && /\btimer\b/i.test(plainText))) ? this.d.reminders.list().find((r) => r.message === TIME_UP) : undefined;
    // A timer someone set is a reminder. "Focus for 25 minutes" has its own.
    if (timer && quiet!.do === 'left') { const m = Math.max(1, Math.ceil((timer.dueAt - this.now()) / 60_000)); return this.say(`${m} ${m === 1 ? 'minute' : 'minutes'} left on your timer.`); }
    if (timer) { this.d.reminders.act(timer.id, 'cancel'); this.d.notes.remember('Timer restored', () => this.d.reminders.restore(timer)); out.changed('reminders'); return this.say('Timer stopped.'); }
    if (quiet) return this.say(out.focus(quiet));
    const want = wish(plainText, this.d.settings()) ?? wish(plainly(plainText), this.d.settings()); if (want) { out.adjust(want.change); return this.say(want.say); }
    const care = careRequest(plainText); if (care) return this.say(out.care(care));
    const heavyNow = this.now() - this.comforted < 10 * 60_000, before = this.lastWords(), little = (heavyNow && /\bwhat (?:should|can|do) i do\b/i.test(plainText)) || !/[\p{L}\p{N}]/u.test(plainText) ? small(plainText || text, { before, basic: true, name: this.d.settings().name, turn: this.turns, heavy: heavyNow }) : null; if (little) return this.little(little);
    const asksList = this.room === 'talk' && !SAVED.test(plainText) ? null : listRequest(plainText), listed = asksList && answerList(asksList, this.d, this.now()); if (listed) { if (listed.confirm) this.confirm = listed; else { listed.changed?.forEach((k) => out.changed(k)); this.signed(listed); } return this.say(listed.say, listed.options ? { type: 'choice', title: '', options: listed.options } : null); }
    const unsure = doubt(plainText); if (unsure) { out.face('listen'); return this.say(unsure); }
    // "Also buy a gift for mom", right after something was saved, belongs to it.
    const also = /^(?:and |oh |oh and )?also,? (?:i (?:need|have) to |to )?(.{3,120}?)[.! ]*$/i.exec(plainText)?.[1]; if (also && VERB.test(also) && !/\?\s*$/.test(plainText) && this.history(2).some((m) => m.role === 'assistant' && ['reminder', 'todo'].includes(m.card?.type ?? '')) && !whole.length) return this.act([{ kind: 'todo', text: also }]);
    const missing = told0 ? null : clarify(plainText, this.turns < 3); if (missing) { this.expecting = missing.then ?? null; return this.say(missing.say, missing.options ? { type: 'choice', title: '', options: missing.options } : null); }
    const only = start && whole.length === 1 ? whole[0]! : start && !other ? severalRequests(plainText, this.now())[0] : undefined; if (!other && start?.startsWith('remind me to') && only?.kind === 'reminder' && only.message === 'Reminder') { this.expecting = `${plainText.replace(/^remind me to/i, 'remind me').replace(/[.!?]+$/, '')} to`; return this.say('Got it. And what should I remind you about?'); }
    const requests = isLong(text) ? severalRequests(text, this.now()) : start ? severalRequests(plainText, this.now()) : whole; if (requests.length) return this.act(requests);
    if (isLong(text) && this.room !== 'talk') return this.read(text);
    if (this.room === 'talk' && (await this.friend(plainText))) return; if (this.room === 'practice' && (await this.mentor(plainText, found))) return;
    const guided = wantsFlow(plainText); if (guided) return this.go(begin(guided));
    const past = recallRequest(plainText, this.now()); if (past) { if (past !== 'last') return this.say(this.archive.answer(past, this.now())); const morning = new Date(this.now()).setHours(0, 0, 0, 0); if (!/\b(?:last|previous)\b/i.test(plainText) && this.archive.told(morning, this.now() + 1).length) return this.say(this.archive.answer({ topic: '', from: morning, until: this.now() + 1, when: 'today' }, this.now())); const day = this.archive.lastDay(this.now()); return this.say(this.archive.answer(day ? { topic: '', from: day, until: day + 86_400_000, when: named(day, this.now()).toLowerCase().replace(/on (\w)/, (_m, c: string) => `on ${c.toUpperCase()}`) } : { topic: '', from: 0, until: 1, when: '' }, this.now())); }
    const period = reportRequest(plainText); if (period) { out.face('proud'); return this.say(this.reports.build(period, this.now()).say, { type: 'report', title: period }); }
    const renamed = RENAME.exec(text)?.[1]; if (renamed && !/^(?:later|back|again|tomorrow|today|tonight|now|soon|when|if|after|before|at|on|in|from|every|once|this|next|as|about|to|for|and|or|but|monday|tuesday|wednesday|thursday|friday|saturday|sunday|up|out|a|an|the)\b/i.test(renamed) && !takeover(renamed)) { const n = renamed[0]!.toUpperCase() + renamed.slice(1); out.rename(n); out.face('celebrate'); return this.say(`I love it! From now on, I'm ${n}.`); }
    if (wantsNear(plainText, name)) return this.say(out.come?.() ?? 'Coming!');
    const asked = trick(plainText, name); if (asked) { out.perform(asked.mood, asked.thing); /* Trying them one after another: the list stays. */ const list = this.history(4).findLast((m) => m.role === 'assistant')?.card; return this.say(asked.line, list?.type === 'choice' && list.options?.length === ACTIONS.length && list.options.every((o, i) => o === ACTIONS[i]) ? list : null); }
    const me = aboutMe(plainText, this.d.settings(), this.asks); if (me) { this.asks++; out.face('happy'); return this.say(me.say, me.options.length ? { type: 'choice', title: '', options: me.options } : null); }
    // The person says the last answer was wrong. Then it is worked out again, in another way.
    if (isWrong(plainText) && (await this.again(id))) return;
    const rules = !this.d.settings().aiFirst || !(await this.d.router.status()).ok; /* Without a working model there is nothing else to use. */ const teach = english(plainText); if (teach && rules) { out.face('proud'); return this.say(teach.say, teach.options ? { type: 'choice', title: '', options: teach.options } : null); }
    // What the last answer was about goes on for one more message: "yes", "tell me more".
    const told2 = this.telling; this.telling = null; if (told2?.more.length && wantsMore(plainText)) return this.explain(further(told2));
    const sureOf = knownThing(plainText); if (sureOf) { if (rules) return this.explain(sureOf, depth(plainText, this.d.settings().replyLength) === 'deep'); this.telling = sureOf.more.length ? { title: sureOf.title, more: sureOf.more } : null; return this.reply(sureOf.say, { sure: [sureOf.say, ...sureOf.more].join(' ') }); }
    if (askedFeeling(plainText)) return this.say(feelingLine(out.feeling()));
    if (/\b(?:my mistakes|correct my english|any mistakes|how was my english|show (?:my )?corrections)\b/i.test(text)) return this.reportMistakes();
    const topic = this.practiceTopic(plainText); if (topic) { if (this.d.settings().autoRoom) this.goTo('practice', id); this.say(`Great, let's practise ${topic.label}. I've prepared a short brief. Open it when you're ready, then tell me in your own words.`, { type: 'practice', title: topic.label }); return out.practice(topic.topic, topic.interview); }
    const calm = wantsCalm(plainText); if (calm) { this.say(`Good idea. Let's breathe together for ${calm === 1 ? 'a minute' : `${calm} minutes`}. Follow my tummy.`, null, false); return out.breathe(calm); }
    if (wantsJoke(plainText)) { this.fun = 'tell me a joke'; const j = joke(Math.floor(this.now() / 86_400_000) + this.turns); out.face(j.mood); return this.say(j.text); }
    if (wantsFact(plainText)) { this.fun = 'tell me something interesting'; out.face('curious'); return this.say(`${factOf(this.turns)} Did you know that?`); }
    if (wantsDare(plainText)) { out.face('encourage'); return this.say(`Here is a small one for today: ${dare(Math.floor(this.now() / 86_400_000) + this.turns)}`); }
    if (/^i (?:just )?want to talk[.!]*$/i.test(plainText)) { out.face('listen'); return this.say("I'm all ears, and there's no hurry. What's on your mind?"); }
    const words = { before, name: this.d.settings().name, turn: this.turns, heavy: heavyNow }, talk = small(plainText, { ...words, basic: true }) && small(plainText, { ...words, basic: rules }); if (talk) { if (talk.face === 'read') this.fun = 'tell me a story'; return this.little(talk); }
    // Kind words and a way to feel better come first. After that, the model listens and answers.
    const weight = this.room === 'talk' ? null : heavy(plainText); if (weight) { out.face(weight === 'sad' ? 'hug' : 'love'); if (this.now() - this.comforted > 10 * 60_000) { this.comforted = this.now(); return this.say(kind(weight, this.turns), { type: 'choice', title: '', options: COMFORT }); }
      // A small model answers pain with office phrases, so the kind words stay fixed.
      if ((await this.d.router.status()).basic) return this.say(`${kind(weight, this.turns)} Do you want to tell me what happened next?`); }
    const exact = fact(plainText, this.now()); if (exact) return this.say(exact);
    const due = /\b(?:quiz me|test (?:me|my (?:english|grammar))|review my (?:words|mistakes)|play a game)\b/i.test(plainText) ? this.reviews.due(this.now()) : null;
    if (due) { const word = due.front.startsWith('word:'); this.game = { answer: answerOf(due.back), right: due.back, review: due.id, ...(word ? {} : { bad: due.front }) }; return this.say(word ? `Do you still know this one? Which word or phrase means “${due.front.slice(5)}”?` : `This one is from you! Earlier you said “${due.front}”. How would you say it better?`); }
    const own = /\b(?:quiz me|test my (?:english|grammar))\b/i.test(plainText) && this.games % 2 === 0 ? out.mistake(this.games / 2) : null;
    if (own) { this.games++; this.game = { answer: answerOf(own.better), right: own.better, bad: own.said }; return this.say(`This one is from you! Earlier you said “${own.said}”. How would you say it better?`); }
    const exercise = quick(plainText, this.now(), this.games); if (exercise) { this.games++; this.fun = plainText; this.game = exercise.game ?? null; if (exercise.learn) this.reviews.add(exercise.learn.front, exercise.learn.back, this.now()); return this.say(exercise.say); }
    // The first word most people type. It gets a warm answer at once, also while the model is still loading.
    if (/^(?:hi+|hey+|hello+|hiya|good (?:morning|afternoon|evening)|namaste)(?: (?:there|otter|buddy|again))?(?:[!?., ]+(?:are you there|anyone there))?[!?., ]*$/i.test(plainText.replace(new RegExp(`[ ,]+(?:${name.replace(/[^\p{L}\p{N} ]/gu, '.')}|quibbit)`, 'iu'), ''))) { out.face('happy'); const hi = hello(this.d.settings().name, this.now(), this.turns, this.worthSaying()); return rules ? this.say(hi) : this.reply(hi); }
    const face = weight ? null : empathy(text); if (face) out.face(face);
    // Something should be saved or changed, but the rules did not understand it. A model would say "done" and do nothing, so it asks.
    if (/^(?:(?:please|can you|could you|will you|i want you to|hey|ok|okay|now|also|and)[ ,]+)*(?:add|put|save|update|change|edit|set|create|remind|cancel|delete|remove)\b/i.test(plainText) && /\b(?:to-?dos?|to do|list|remind(?:ers?)?|notes?|alarm|timer|tasks?)\b/i.test(plainText) && plainText.split(/\s+/).length < 26) { out.face('curious'); return this.say('I want to get this right, and I did not catch it. Which one do you mean?', { type: 'choice', title: '', options: ['Add a to-do', 'Set a reminder', 'Take a note', 'What’s on my list?'] }); }
    await this.reply(small(plainText, { ...words, basic: true })?.say ?? '');
  }

  /**
   * Everything about plans and lists that is said the way people talk, not as a command. Speech and typing both come through here,
   * so a list started by voice goes on in the chat. Returns whether it was one of those.
   */
  private organise(text: string, list: string, whole: ParsedRequest[]): boolean {
    const { reminders, out } = this.d, now = this.now(), change = whole.length ? null : changeIn(text), last = change ? this.lastReminder() : null; if (this.listing && now - this.listing.at > 15 * 60_000) this.listing = null;
    // "Remind me tomorrow at 2." A pause. "Meeting with a teammate." People stop in the middle, above all when they speak.
    const open = this.nameless && reminders.list().find((r) => r.id === this.nameless); if (open && change?.do !== 'move') {
      this.nameless = 0; if (isNo(text) || /^(?:nothing|just (?:that|a reminder)|it doesn'?t matter)\b/i.test(text)) { this.say('Okay, just a reminder then.'); return true; }
      const r = whole.length || /\?\s*$/.test(text) || text.split(/\s+/).length > 20 || listRequest(text) ? null : parseRequest(`remind me in 1 hour about ${text.replace(/^(?:it(?:'s| is)|that(?:'s| is)) (?:about |for |to )?/i, '')}`, now);
      if (r?.kind === 'reminder' && r.message !== 'Reminder') { const named = reminders.save({ id: open.id, message: r.message, dueAt: open.dueAt, repeat: open.repeat, noteId: open.noteId }); this.d.notes.remember('Name removed', () => reminders.restore(open)); out.changed('reminders'); out.changed('notes'); this.say(`Got it. ${describeTime(open.dueAt, now)}: ${you(low(r.message))}.`, { type: 'reminder', id: named.id, title: named.message, detail: describeTime(named.dueAt, now) }); return true; }
    }
    const answer = (a: Answer | null): boolean => { if (!a) return false; if (a.confirm) this.confirm = a; else { a.changed?.forEach((k) => out.changed(k)); this.signed(a); } this.say(a.say, a.options ? { type: 'choice', title: '', options: a.options } : null); return true; };
    if (change?.do === 'move') {
      const about = change.about ? byWords(reminders.list(), change.about, now) : []; if (!change.about && last) return answer(answerList({ do: 'move', words: last.message, time: change.time, id: last.id }, this.d, now));
      if (about.length) return answer(answerList({ do: 'move', words: change.about, time: change.time, ...(about.length === 1 ? { id: about[0]!.id } : {}) }, this.d, now));
    }
    if (change?.do === 'cancel' && byWords(reminders.list(), change.about, now).length) return answer(answerList({ do: 'remove', what: 'reminder', words: change.about, which: '' }, this.d, now));
    if (change?.do === 'again' && last) {
      const day = change.time.replace(/^the /i, '').replace(/^same time\s*/i, ''), at = new Date(last.dueAt), r = parseRequest(`remind me ${day}${/\d|noon|midnight|\bat\b/i.test(day) ? '' : ` at ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`} to go`, now);
      if (r?.kind === 'reminder') { this.act([{ ...r, message: last.message }]); return true; }
    }
    // A plan: "I have a meeting at 2". A clear request in the same words goes first, unless the plan ends with "…and remind me".
    const plan = planIn(text), found = plan && (plan.asked || !whole.length) ? severalRequests(plan.text, now) : [], first = found[0];
    if (plan && first && found.every((r) => r.kind === 'reminder' || r.kind === 'ask')) {
      const vague = first.kind === 'ask' && !first.day && !first.suggestion, empty = (first.kind === 'reminder' || first.kind === 'ask') && first.message === 'Reminder';
      // "Remember that my demo is on Friday" is a fact to keep, until they name an hour.
      const kept = first.kind === 'ask' && memoryRequest(text)?.do === 'remember';
      if (plan.asked || (!kept && !vague && !empty && !(first.kind === 'ask' && plan.feeling))) {
        const all = found.map((r): ParsedRequest => (r.kind !== 'ask' || !r.day ? r : r.suggestion && /\b(?:birthday|anniversary)\b/i.test(r.message) ? { kind: 'reminder', message: r.message, dueAt: r.suggestion, repeat: r.repeat } : /^What time /.test(r.question) ? { ...r, question: `Good to know! ${r.question} Then I’ll remind you.` } : r));
        this.act(all, '', { plan: true, after: plan.feeling === 'nervous' ? 'It’s normal to feel nervous. It means you care. Shall we practise? Say “let’s practise”, and I’m in.' : plan.feeling === 'excited' ? 'I’m excited with you!' : '' }); if (plan.feeling) out.face(plan.feeling === 'excited' ? 'excited' : 'encourage'); return true;
      }
    }
    const add = (things: string[], after = ''): true => { if (this.listing) { this.listing.at = now; this.listing.count += things.length; } this.act(things.map((t) => ({ kind: 'todo', text: t })), '', { after }); return true; };
    const work = !whole.length && listsWork(list) ? dayItems(list) : []; if (work.length > 1) return add(work);
    const made = whole.length ? null : newList(list); if (made) { if (made.open) { this.listing = { at: now, count: 0 }; const have = this.d.notes.todos().filter((t) => !t.done).length; this.say(`Sure! Tell me what goes on it, one by one or all at once. You can talk or type. Say “that’s all” when you’re done.${have ? ` ${have === 1 ? 'One thing is' : `${have} things are`} already on your list, and I’ll keep ${have === 1 ? 'it' : 'them'}.` : ''}`); return true; } if (made.items.length) return add(made.items); }
    if (this.listing) {
      if (listEnds(text)) { const n = this.listing.count; this.listing = null; if (!n) { this.say('Okay. Your list is there whenever you need it.'); return true; } const say = answerList({ do: 'show', what: 'todo', today: false }, this.d, now)!.say; out.face('proud'); out.effect?.('ready'); this.say(`Great, your list is ready! ${say}`); return true; }
      if (whole.length) { this.listing.at = now; if (whole.every((r) => r.kind === 'todo')) return add(whole.map((r) => (r as { text: string }).text), 'What else?'); return false; }
      if (listRequest(text) || careRequest(text) || focusRequest(text)) return false;
      const things = clarify(text, false) ? [] : thingsSaid(list); if (things.length) return add(things, 'What else?'); this.listing = null;
    }
    if (/^(?:(?:ok|okay|no)[ ,]+)?that(?:'?s| is) (?:all|it)(?: (?:for now|thanks|thank you))*[.! ]*$/i.test(text)) { this.say('Okay! I’m right here when you need me.'); return true; }
    if (whole.length) return false;
    const lately = this.history(5).some((m) => m.role === 'assistant' && m.card?.type === 'todo' && now - m.at < 10 * 60_000), more = moreItems(list, lately); if (more.length) return add(more);
    const might = mightDo(text); if (might && !lately) { this.confirm = { say: '', confirm: { run: () => { this.d.notes.addTodo(might); return `Added to your list: ${you(low(might))}.`; }, no: 'Okay, I leave it to you.' }, changed: ['todos'], sign: 'todo' }; this.say(`Shall I put “${might}” on your list?`, { type: 'choice', title: '', options: ['Yes, add it', 'No, thanks'] }); return true; }
    if (might) return add(itemsIn(might)); return false;
  }
  /** Shows and sounds what was done. Something finished is celebrated: a to-do, the last to-do, or a reminder. */
  private signed(a: Answer): void { if (!a.sign) return; const { out } = this.d; out.effect?.(a.sign); if (a.sign === 'tick') out.face('celebrate', a.changed?.includes('reminders') ? 'reminder' : this.d.notes.todos().some((t) => !t.done) ? 'todo' : 'list'); }
  /** The reminder they were just talking about. */
  private lastReminder(): Reminder | null {
    const all = this.d.reminders.list(), m = this.history(10).findLast((x) => x.role === 'assistant' && x.card?.type === 'reminder' && this.now() - x.at < 30 * 60_000), r = m && all.find((x) => x.id === (m.card as { id: number }).id); if (!r) return null;
    return all.find((x) => x !== r && r.message.startsWith(`${x.message} (in `)) ?? r;
  }

  /** "Remind me about it at 5": the thing they were just talking about takes the place of "it". */
  private meant(text: string): string {
    if (!/\bremind me\b/i.test(text) || !/\b(?:about|of|to do) (?:it|this|that)(?= |[.!?]|$)/i.test(text)) return text;
    const m = this.history(8).findLast((x) => x.role === 'assistant' && x.card && ['todo', 'reminder', 'note'].includes(x.card.type) && this.now() - x.at < 30 * 60_000), what = m?.card?.title ?? this.justSaid(this.current)?.[0]; return what && what !== 'Reminder' ? text.replace(/\b(?:about|of|to do) (?:it|this|that)(?= |[.!?]|$)/i, `about ${low(what)}`) : text;
  }
  /** What "add this to my list" points at: the message before it, when that names something to do. */
  private justSaid(before: number): string[] | null { const m = this.history(6).findLast((x) => x.role === 'user' && x.id < before && this.now() - x.at < 10 * 60_000); if (!m || /\?\s*$/.test(m.text) || m.text.split(/\s+/).length > 30) return null; const t = spelled(repair(m.text)), might = mightDo(t); if (might) return itemsIn(might); const l = listsWork(t) ? dayItems(t) : thingsSaid(t); return l.length && l.every((x) => x.split(' ').length <= 8) ? l : null; }
  /** Real things worth a word in a greeting: what comes next, what is open, and what they enjoy. */
  private worthSaying(): string[] {
    const now = this.now(), all = this.d.notes.todos().filter((t) => !t.done), next = this.d.reminders.list().filter((r) => r.dueAt > now && r.dueAt < now + 6 * 3_600_000).sort((a, b) => a.dueAt - b.dueAt)[0], like = this.d.settings().useMemory ? this.d.memory.list().map((m) => /^They (?:enjoy|like) (.{3,40})$/.exec(m.fact)?.[1]).filter((x): x is string => Boolean(x)) : [];
    return [...(next ? [`${describeTime(next.dueAt, now)}: ${you(low(next.message))}. Are you ready for it?`] : []), ...(all.length ? [all.length === 1 ? `One thing is on your list: ${you(low(all[0]!.text))}. Shall we get it done?` : `You have ${all.length} things on your list. Which one comes first?`] : []), ...(like.length ? [`Did you have time for ${like[this.turns % like.length]} lately?`] : [])];
  }
  /** Planning a day: they give a time for one thing after the other. Returns whether the message was about that. */
  private timed(f: Extract<Flow, { kind: 'day' }>, text: string): boolean {
    const [now, ...later] = f.left, t = text.trim().replace(/[.!]+$/, ''), end = listEnds(t) && !/^(?:no|nope)$/i.test(t), skip = /^(?:no(?: time)?(?: yet)?|nope|skip(?: it| this)?|not (?:now|sure|yet)|later|any ?time|whenever|i don'?t know)$/i.test(t);
    if (end) { this.say('Good plan! Everything is on your list, and I’ll ring for what has a time.'); return true; }
    const ask = (l: string[]): { flow: Flow | null; say: string } => (l.length ? { flow: { ...f, left: l }, say: `And ${low(whenFor(l[0]!))}` } : { flow: null, say: 'That’s your plan! Say “what’s on my list” whenever you need it.' });
    if (skip) { const n = ask(later); this.flow = n.flow; this.say(n.say, n.flow ? { type: 'choice', title: '', options: ['No time yet', 'That’s all'] } : null); return true; }
    if (/\?$/.test(t) || t.split(/\s+/).length > 14) return false; const tidy = t.replace(/^(?:(?:maybe|around|about|let'?s say|say|yes|i(?:'ll| will)(?: do it)?|probably)[\s,]+)+/i, ''), day = f.when === 'tomorrow' && !/\b(?:today|tomorrow|day|in \d)/i.test(tidy) ? 'tomorrow ' : '';
    // "Shopping at 5" names another one of them first.
    const first = f.left.find((x) => x.toLowerCase().split(/\W+/).some((w) => w.length > 2 && !/^(?:the|and|for|get|buy|make|you|few)$/.test(w) && tidy.toLowerCase().split(/\W+/).some((y) => y === w))) ?? now!, when = tidy.replace(/^.*?\b(?=(?:at|in|on|by|after|before|tomorrow|today|tonight|this|noon|\d))/i, ''), r = parseRequest(`remind me ${day}${/^(?:in|at|on|by|today|tomorrow|tonight|this|noon)\b/i.test(when) ? when.replace(/^by /i, 'at ') : `at ${when}`} to ${low(first)}`, this.now());
    if (!r || r.kind === 'todo' || r.kind === 'note') return false; const rest = f.left.filter((x) => x !== first), n = ask(rest); if (r.kind === 'ask') { this.act([r]); return true; } this.act([r], '', { after: n.say }); this.flow = n.flow; return true;
  }

  /** One step of a guided talk, and what follows from the last one. */
  private go(t: Turn): void {
    const { db, notes, out } = this.d, r = t.result; this.flow = t.flow;
    if (r?.do === 'checkin') { db.prepare('INSERT INTO checkins (at, mood, good, next) VALUES (?,?,?,?)').run(this.now(), r.mood, r.good, r.next); if (r.next) { notes.addTodo(r.next[0]!.toUpperCase() + r.next.slice(1)); out.changed('todos'); } out.face(r.mood <= 2 ? 'hug' : 'proud'); out.changed('progress'); }
    if (r?.do === 'plan') { out.face('excited'); const step = r.when ? parseRequest(`remind me ${/^(?:in|at|on|today|tomorrow|tonight|every|next|this)\b/i.test(r.when) ? r.when : `at ${r.when}`} to ${low(r.first)}`, this.now()) : null; return this.act([step ?? { kind: 'todo', text: r.first[0]!.toUpperCase() + r.first.slice(1) }], step?.kind === 'reminder' ? 'Now it is a real plan.' : 'It is on your list. Tell me a time whenever you know it.'); }
    if (r?.do === 'day') {
      const all = dayItems(spelled(repair(lines(r.said)))); if (!all.length) return this.say('A free day? Lovely! What would you enjoy most?');
      // "Call mom at 5" already has its time. The rest gets one, thing by thing.
      const day = r.when === 'tomorrow' ? 'tomorrow ' : '', wanted = all.map((t): ParsedRequest => { const p = /\d|\b(?:noon|tonight|tomorrow|morning|evening|afternoon)\b/i.test(t) ? parseRequest(`remind me ${/\btomorrow\b/i.test(t) ? '' : day}to ${low(t)}`, this.now()) : null; return p?.kind === 'reminder' ? p : { kind: 'todo', text: t }; }), left = wanted.flatMap((w) => (w.kind === 'todo' ? [w.text] : [])).slice(0, 6);
      out.face('proud'); this.act(wanted, '', { after: left.length ? `Now a time for each, so it really happens. ${whenFor(left[0]!)}` : 'That is a real plan!' }); if (left.length) this.flow = { kind: 'day', when: r.when, left, asked: true }; return;
    }
    if (!r && t.flow?.kind === 'checkin' && t.flow.step === 1 && t.flow.mood <= 2) out.face('hug'); this.say(t.say, t.options ? { type: 'choice', title: '', options: t.options } : null);
  }
  private known(r: NonNullable<ReturnType<typeof memoryRequest>>): void {
    const { memory, out } = this.d; if (r.do === 'tell') return this.say(memory.about(this.d.settings().name)); if (r.do === 'remember') { this.learned = r.what; const line = memory.remember(r.what); out.changed('memory'); return this.say(line); }
    const n = memory.forget(r.what); if (n) out.changed('memory'); this.say(n ? `Done. I forgot ${n === 1 ? 'that' : `those ${n} things`}.` : 'I don’t have anything saved about that.');
  }
  /** Reads a long text piece by piece. A basic model would invent things, so there the main sentences are picked out instead. */
  private async read(text: string): Promise<void> {
    const { router, out } = this.d, abort = (this.abort = new AbortController()), points: string[] = []; let basic = true; try { const s = await router.status(); basic = s.basic || !s.ok; } catch { /* Read it by rules. */ }
    if (!basic) try { for (const p of pieces(text).slice(0, 4)) { if (abort.signal.aborted) return; out.partial(`Reading… part ${points.length + 1}`); const said = plain(await router.chat({ messages: [{ role: 'system', content: pointPrompt }, { role: 'user', content: quoted('text', p) }], maxTokens: 60, temperature: 0.2, signal: abort.signal })).trim(); if (said) points.push(said); } } catch { points.length = 0; }
    if (this.abort !== abort || abort.signal.aborted) return; this.abort = null; this.long = text; this.say(tellPoints(text, points.length ? points : mainPoints(text)), { type: 'choice', title: '', options: ['Save it as a note', 'I want to talk'] });
  }

  /** Words the otter overheard. They stay in memory only, until they are saved as a note or the chat is cleared. */
  private along: { text: string; at: number } | null = null;
  heard(text: string, minutes: number): void {
    if (!text) { this.along = null; return this.say('I listened, but I didn’t hear any clear words. Is the sound on?'); }
    this.along = { text, at: this.now() }; this.long = text; this.say(summary(text, minutes, points(text)), { type: 'choice', title: '', options: ['Save it as a note', 'Show me the words'] });
  }

  /** What it learned from what they do, with a button for each thing that could come by itself. */
  private patterns(): void {
    if (!this.d.settings().useMemory) return this.say('I don’t look for patterns now, because “Remember things about me” is off. You can turn it on in Settings, under About you.');
    const h = new HabitService(this.d.db), l = h.list(this.now()).slice(0, 6), again = h.again(this.now()).slice(0, 2); this.d.out.face(l.length ? 'proud' : 'think'); if (!l.length) return this.say('I don’t see a clear pattern yet. I need about four different days, and then I can tell you when you usually focus, practise or finish things.');
    this.say(`Here is what I noticed:\n${l.map((x) => `• ${x.text}.`).join('\n')}${again.length ? `\nShall I make ${again.length > 1 ? 'one of them' : 'it'} repeat, so you don’t have to set it again?` : ''}`, again.length ? { type: 'choice', title: '', options: again.map((a) => a.say.replace(/^r/, 'R')) } : null);
  }
  /** Answers the last question once more. A checked answer wins, else the model thinks again and is told what was wrong. */
  private async again(id: number): Promise<boolean> {
    const all = this.history(30).filter((m) => m.id < id), at = all.findLastIndex((m) => m.role === 'user' && !isWrong(m.text)), q = all[at], was = all.slice(at + 1).find((m) => m.role === 'assistant'); if (!q || !was || was.card?.type === 'problem') return false;
    const sure = knownThing(this.meant(spelled(repair(q.text)))); if (sure && !was.text.startsWith(sure.say)) { this.explain(sure); return true; }
    if (!sure && !was.via) return false;
    // Only a question about the world can be thought over. A reminder or a joke gets the kind words instead.
    if (!worldly(q.text) || fact(q.text, this.now())) return false; const keep = this.current; this.current = q.id; try { await this.reply(small('that is wrong', { before: was.text, name: this.d.settings().name, turn: this.turns, heavy: false, basic: true })?.say ?? '', { wrong: was.text }); } finally { this.current = keep; } return true;
  }
  /** What was just explained, so that "yes" or "more" can go on with it. */
  private telling: { title: string; more: string[] } | null = null;
  private explain(k: { say: string; title: string; more: string[] }, full = false): void {
    if (full && k.more.length) { this.telling = null; this.d.out.face('proud'); return this.say([k.say, ...k.more].join('\n\n'), k.title ? { type: 'choice', title: '', options: [`Let’s practise explaining ${k.title}`] } : null); }
    this.telling = k.more.length ? { title: k.title, more: k.more } : null; this.d.out.face('proud'); const go = [...(k.more.length ? ['Tell me more'] : []), ...(k.title ? [`Let’s practise explaining ${k.title}`] : [])];
    this.say(k.more.length ? `${k.say}${k.say.includes('\n') ? '\n' : ' '}Want to hear more?` : k.say, go.length ? { type: 'choice', title: '', options: go } : null);
  }
  private practiceTopic(text: string): { topic: string; label: string; interview: boolean } | null {
    if (/\b(?:ask|give|send) me (?:some |a few |an? )?(?:\w+ ){0,2}interview questions?\b|\bhelp(?: me)? (?:with|in|for|prepare for) (?:my |an |the |this )?(?:job )?interview\b|^(?:a |start (?:a |the )?|do a )?mock interview[.! ]*$|\binterview me\b/i.test(text)) return { topic: 'Tell me about yourself', label: 'introducing yourself', interview: true };
    if (!PRACTICE.test(text) || text.length > 220 || /^(?:i (?:was|have been|had|did)|yesterday|do you|did you)\b/i.test(text) || !/\b(?:let'?s|want|can (?:we|you|i)|could (?:we|you)|help|start|please|need|practi[cs]e|prepare|prep)\b/i.test(text)) return null;
    const interview = /\binterview\b/i.test(text), topic = (/\b(?:practi[cs]e|prepare(?: me)?|prep|rehearse|help(?: me)?|explain(?:ing)?|talk(?:ing)?)\b(?: (?:me|for|with|on|about|explaining|talking|to|the|my|an?|topic|of|prep|preparing|practising|practicing|explain|talk))* ([\w\s'/+#-]{3,60}?)(?=[.,!?]| (?:interview|with you|please|today|now)\b|$)/i.exec(text)?.[1] ?? '').replace(/^(?:(?:practi[cs]e|prepare|prep|me|for|with|on|about|an?|the|my|to|job)\b\s*)+/i, '').trim();
    if (!topic || /^(?:interview|english|speaking|speaking english|conversation|my english|something|job|this|that|it|my conversation)$/i.test(topic)) return interview ? { topic: 'Tell me about yourself', label: 'introducing yourself', interview: true } : null;
    return { topic, label: topic, interview };
  }

  private answerPending(text: string): boolean {
    const p = this.pending[0]; if (!p) return false; const rest = this.pending.slice(1); this.pending = [];
    /** Settles this one, then asks about the next one that is still unclear. */
    const settle = (r: ParsedRequest | null, words = '') => { this.act([...(r ? [r] : []), ...rest], words); return true; };
    if (isNo(text)) return settle(null, "Okay, I won't set that one.");
    if (YES.test(text) && p.suggestion) return settle({ kind: 'reminder', message: p.message, dueAt: p.suggestion, repeat: p.repeat });
    if (NUDGE.test(p.message)) { // "Yes, 5 minutes before" is a choice. "Make it 3" is about the meeting itself.
      const n = /\b(\d{1,2}|five|fifteen|twenty|thirty)[ -]?min/i.exec(text), before = n && !changeIn(text) ? { five: 5, fifteen: 15, twenty: 20, thirty: 30 }[n[1]!.toLowerCase()] ?? Number(n[1]) : 0, at = (p.suggestion ?? 0) + (10 - before) * 60_000;
      return before && at > this.now() ? settle({ kind: 'reminder', message: p.message.replace(NUDGE, `(in ${before} minutes)`), dueAt: at, repeat: p.repeat }) : false;
    }
    if (text.split(/\s+/).length > 12) return false;
    // A new request is not an answer. "Remind me at 6 to call Ravi" must never become the time of the reminder before it.
    if (listRequest(text) || severalRequests(text, this.now()).some((r) => r.kind === 'todo' || r.kind === 'note' || r.message !== 'Reminder')) return false;
    // "at five", "nine thirty", "make it 4 pm": combine the new time with the original request.
    const time = text.replace(/^(?:make it|let'?s say|say|how about|at|around|maybe|yes,?|no,?|um,?)\s+/i, ''), day = /\b(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|in \d+|minutes?|hours?)\b/i.test(time) ? '' : ` ${p.day}`;
    const again = p.repeat === 'monthly' ? parseRequest(`remind me every month on ${/\d(?:st|nd|rd|th)\b|last day/i.test(time) ? time : `${p.day} at ${time}`} about it`, this.now()) : parseRequest(`remind me ${/^\s*in\b/i.test(time) || /\b(?:minutes?|hours?)\b/i.test(time) ? (/^\s*in\b/i.test(time) ? time : `in ${time}`) : `${day} at ${time.replace(/[.!?]+$/, '')}`} about it`, this.now());
    // "I met him at 5 yesterday" holds a time too, but it is talk.
    if (again && (again.kind === 'reminder' || again.kind === 'ask') && again.message.split(/[^\p{L}\p{N}']+/u).some((w) => w && !FILLER.test(w))) return false;
    if (again?.kind === 'reminder') return settle({ ...again, message: p.message, repeat: p.repeat === 'none' ? again.repeat : p.repeat });
    if (again?.kind === 'ask' && again.suggestion && /\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve/i.test(time)) return settle({ ...again, message: p.message });
    return false;
  }

  /** Does everything that is clear at once, then asks about the rest, one question at a time. One undo reverses all of it. */
  private act(wanted: ParsedRequest[], before = '', how: { plan?: boolean; after?: string } = {}): void {
    // Said twice, or once by voice and once in the chat, it is still one thing.
    const have = this.d.notes.todos().filter((t) => !t.done).map((t) => same(t.text)), set = this.d.reminders.list(), already: string[] = [];
    wanted = wanted.map((r) => (r.kind === 'todo' ? { ...r, text: r.text.replace(/ to (?:my|the) (?:(?:[\w-]+ )?list|to-?dos?|to do|tasks)$/i, '') } : r));
    const list = wanted.filter((r) => { const what = r.kind === 'todo' && have.includes(same(r.text)) ? `“${r.text}” is already on your list.` : r.kind === 'reminder' && r.message !== TIME_UP && set.some((x) => x.dueAt === r.dueAt && x.repeat === r.repeat && same(x.message) === same(r.message)) ? `I already have that one: ${low(describeTime(r.dueAt, this.now()))}, ${you(low(r.message))}.` : ''; if (what) already.push(what); return !what; });
    if (!list.length) return this.say([before, ...already, how.after].filter(Boolean).join(' '));
    // No time was said, but this person usually picks the same one for it.
    const usually = (r: Ask): Ask => { const u = r.message !== 'Reminder' && (!r.suggestion || r.day) && r.repeat === 'none' && this.d.settings().useMemory && /^What time/.test(r.question) ? usualTime(r.message, this.d.db) : null; if (!u) return r; const at = new Date(r.suggestion ?? this.now()); at.setHours(u.h, u.m, 0, 0); if (at.getTime() <= this.now()) { if (r.suggestion) return r; at.setDate(at.getDate() + 1); } return { ...r, suggestion: at.getTime(), question: `${r.question} You usually pick ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.` }; };
    const { notes, db } = this.d, done: Done[] = [], asks = list.filter((r): r is Ask => r.kind === 'ask').map(usually), said = before ? [before] : [];
    transaction(db, () => { for (const r of list) if (r.kind !== 'ask') done.push(this.perform(r)); });
    if (done.length) { notes.remember(done.length > 1 ? `${done.length} things removed` : done[0]!.label, () => done.forEach((d) => d.undo())); for (const k of new Set(done.flatMap((d) => d.kinds))) this.d.out.changed(k); }
    if (done.length === 1) said.push(how.plan ? done[0]!.say.replace(/^Done!/, 'Saved! I’ll remind you.') : done[0]!.say); else if (done.length) {
      // To-dos are named together, so a shopping list reads as one sentence.
      const todos = list.filter((r) => r.kind === 'todo').map((r) => you(low(r.text))), others = done.filter((d) => !d.kinds.includes('todos')).map((d) => d.short);
      said.push([done.length === 2 ? 'Both done!' : `All ${done.length} done!`, ...others, ...(todos.length ? [`On your list: ${todos.length > 1 ? `${todos.slice(0, -1).join(', ')} and ${todos.at(-1)}` : todos[0]}.`] : [])].join(' '));
    }
    said.push(...already); if (how.after) said.push(how.after); this.pending = asks; const ask = asks[0];
    if (ask) { const when = ask.suggestion ? describeTime(ask.suggestion, this.now()) : ''; if (said.length || asks.length > 1) said.push(`About “${you(low(ask.message))}”:`); said.push(ask.question); return this.say(said.join(' '), { type: 'choice', title: ask.message, detail: when, options: ask.suggestion ? [`Yes, ${low(when)}`, 'No, cancel'] : [] }); }
    const only = done.length === 1 && done[0]!.card?.type === 'reminder' && done[0]!.card.title === 'Reminder' ? done[0]!.card : null; if (only) { this.nameless = (only as { id: number }).id; said.push('What is it about?'); }
    const nudge = done.length === 1 && !how.after ? done[0]!.nudge : undefined; if (nudge && this.d.settings().headsUp) said.push(`I’ll also tell you ${this.d.settings().headsUp} minutes before, so you can get ready.`); else if (nudge) { said.push('Want a nudge ten minutes before?'); this.pending = [nudge]; }
    this.say(said.join(' '), done[0]?.card ?? null);
  }

  private perform(r: Exclude<ParsedRequest, Ask>): Done {
    const { notes, reminders, db } = this.d;
    if (r.kind === 'todo') { const t = notes.addTodo(r.text), what = you(low(r.text)); return { say: `Added to your list: ${what}.`, short: `On your list: ${what}.`, label: 'To-do removed', card: { type: 'todo', id: t.id, title: r.text }, kinds: ['todos'], undo: () => { db.prepare('DELETE FROM todos WHERE id=?').run(t.id); } }; }
    if (r.kind === 'note') { const n = notes.saveNote({ title: r.text.slice(0, 60), text: r.text }); return { say: "Noted. I'll keep that safe for you.", short: `Noted: ${you(low(r.text.slice(0, 60)))}.`, label: 'Note removed', card: { type: 'note', id: n.id, title: r.text }, kinds: ['notes'], undo: () => { db.prepare('DELETE FROM notes WHERE id=?').run(n.id); } }; }
    const when = describeTime(r.dueAt, this.now()), every = { none: '', daily: ', every day', weekdays: ', every weekday', weekly: ', every week', monthly: ', every month' }[r.repeat], what = you(low(r.message));
    const n = notes.saveNote({ title: r.message, /* The date itself: "today" would be wrong tomorrow. */ text: noteText(r.dueAt, r.repeat) }), saved = reminders.save({ message: r.message, dueAt: r.dueAt, repeat: r.repeat, noteId: n.id, monthDay: r.monthDay });
    const soon = r.dueAt - this.now() > Math.max(25, this.d.settings().headsUp + 2) * 60_000 && /meeting|interview|call|appointment|demo|presentation|class/i.test(r.message) && !NUDGE.test(r.message);
    return { say: `Done! ${when}${every}: ${what}.`, short: `${when}${every}: ${what}.`, label: 'Reminder removed', card: { type: 'reminder', id: saved.id, title: r.message, detail: `${when}${every}` }, kinds: ['reminders', 'notes'], ...(soon ? { nudge: { kind: 'ask', message: `${r.message} (in 10 minutes)`, question: '', suggestion: r.dueAt - 600_000, repeat: r.repeat, day: '' } } : {}),
      undo: () => { db.prepare('DELETE FROM reminders WHERE id=?').run(saved.id); db.prepare('DELETE FROM notes WHERE id=?').run(n.id); } };
  }

  private lastWords(): string { const l = this.history(6).findLast((m) => m.role === 'assistant' && m.card?.type !== 'problem' && !m.text.startsWith('Sorry, let me make it easier')); return l ? l.text : ''; }
  private little(s: NonNullable<ReturnType<typeof small>>): void { if (s.face) this.d.out.face(s.face); this.say(s.say, s.options ? { type: 'choice', title: '', options: s.options } : null); }
  private polished = false;
  private reportMistakes(): void {
    const c = this.corrections.slice(-3); if (!c.length) return this.say(this.polished ? 'Nothing new since last time. Keep going!' : "I haven't noticed any clear mistakes in our chat. Nice work!"); this.polished = true;
    this.say(`Here ${c.length === 1 ? 'is one thing' : `are ${c.length} things`} to polish. ${c.map((x) => `Instead of “${x.said}”, say “${x.better}”.`).join(' ')}`); this.corrections = [];
  }

  /** `instead` is said when the model cannot answer, for small moments that should never end in an error. */
  private async reply(instead = '', help: { /** Checked facts to answer from. */ sure?: string; /** An answer that was not right. */ wrong?: string; /** The other place to ask, after the first one failed. */ where?: 'local' | 'online' } = {}): Promise<void> {
    let blocked = false; const abort = (this.abort = new AbortController()), s = this.d.settings(), { router, memory, out } = this.d;
    const mode = help.where ?? s.mode, { basic, label } = await router.status(help.where); if (abort.signal.aborted) return;
    if (basic && otherScript(this.history(60).find((m) => m.id === this.current)?.text ?? '')) { this.abort = null; out.face('confused'); return this.say('I only understand English for now. Can you try it in simple English? Small mistakes are fine, that is how we learn.'); }
    const later = new Set(this.waiting.map((w) => w.id)), all = this.history(60).filter((m) => !later.has(m.id)), asked = all.find((m) => m.id === this.current), ordered = asked ? [...all.filter((m) => m !== asked), asked] : all;
    const recent = mode === 'online' ? shareable(ordered) : ordered.filter((m) => m.card?.type !== 'problem'); let size = 0; const turns: ChatTurn[] = [];
    // Keep the newest messages that fit comfortably in a small model's memory.
    for (const m of recent.reverse()) { size += m.text.length; if (size > (basic ? 1500 : 5000) || turns.length >= (basic ? 6 : 16)) break; turns.unshift({ role: m.role, content: m.text.slice(0, 2000) }); }
    while (turns[0]?.role === 'assistant') turns.shift();
    const message = turns.at(-1)?.content ?? '', length = depth(message, s.replyLength), { room } = this, before = turns.filter((t) => t.role === 'assistant').at(-1)?.content ?? '';
    // A question about the world goes to a small model alone. Its character and the chat before only confuse it. A short "why?" still needs what came before.
    const ask = Boolean(help.sure || help.wrong) || worldly(message), list = ask ? listSize(message) : 0, lean = ask && basic && (!/\b(?:it|its|that|this|they|them|those|these|he|she)\b/i.test(message) && message.split(/\s+/).length > 2); if (lean) turns.splice(0, turns.length - 1);
    const known = ask && basic ? [] : router.allows('memory', mode) ? [...(s.about ? relevant(parseAbout(s.about).fields, message, basic ? 1 : 6) : []), ...(s.useMemory && (room !== 'talk' || s.linkTalks) ? memory.relevant(message, basic ? 2 : 8) : [])] : [];
    // What the person said longer ago, when it belongs to this message. The start of a long chat is kept as its main sentences.
    const past = !(ask && basic) && s.useMemory && router.allows('memory', mode) ? this.archive.related(message, this.now()) : null; if (past) known.push(past);
    // Saved plans and notes help it to give answers that fit. They stay on this computer: online, only what is shared in Settings goes out.
    if (mode === 'local' && !basic && room !== 'talk') known.push(...related(message, this.d, this.now()));
    // A general question that was answered before needs no model. Another model or answer length gets its own answer.
    const general = ask && !help.sure && !help.wrong && !known.length && steady(message), model = `${label}|${length}`; if (help.wrong) this.cache.drop('answer', message);
    const give = (kept: { text: string; via: string } | null): boolean => { if (kept) { out.speak(kept.text, true); this.add('assistant', kept.text, null, kept.via); } return Boolean(kept); };
    if (general && give(this.cache.get('answer', message, model))) { this.abort = null; return out.idle(); }
    const finish = () => { const t = this.finishSmall(shape!, mode, message); if (general && t) this.cache.put('answer', message, model, mode, t); };
    const dropped = basic ? [] : keySentences(recent.slice(turns.length).reverse().filter((m) => m.role === 'user' && this.now() - m.at < 12 * 3_600_000).map((m) => m.text), 4);
    const system = [ask && basic ? answerPersona(list, length) : basic ? (room === 'talk' ? smallFriend : smallPersona)(router.allows('memory', mode) ? s.name : '', s.petName) : room === 'talk' && !ask ? friendPersona(router.allows('memory', mode) ? s.name : '', s.petName, length, feeling(message) ?? '', this.hush) : room === 'practice' && !ask ? mentorPersona(router.allows('memory', mode) ? s.name : '', s.petName, length, out.session?.()?.topic, this.fix) : persona(router.allows('memory', mode) ? s.name : '', s.petName, length, ask ? { list } : null), known.length ? facts(known) : '', help.sure ? checked(help.sure) : '', help.wrong ? rethink(help.wrong) : '', dropped.length ? earlier(dropped) : ''].filter(Boolean).join('\n\n'), split = new SentenceSplitter(!basic), guard = new ReplyGuard(basic ? smallPersona('', s.petName) : persona('', s.petName, length)), shape = basic ? new ReplyShaper({ short: 2, normal: 3, long: 5, deep: 6 }[length], message, before, { list, plainly: ask }) : null; split.byLine = list > 0; let text = '';
    /** Shows and speaks a finished sentence from a small model, once it has been checked. */
    const sentence = (piece: string) => { const ok = shape!.take(plain(piece)); if (ok) { out.partial(shape!.text); out.speak(ok, false); } };
    try {
      await router.chat({ where: mode, messages: [{ role: 'system', content: system }, ...turns], maxTokens: list ? 60 + list * (basic ? 40 : 60) : ask ? (basic ? { short: 90, normal: 140, long: 220, deep: 260 } : { short: 160, normal: 280, long: 480, deep: 900 })[length] : { short: basic ? 60 : 80, normal: basic ? 90 : 160, long: basic ? 140 : 320, deep: basic ? 160 : 800 }[length], temperature: ask ? (basic ? 0.1 : 0.3) : basic ? 0.4 : 0.7, signal: abort.signal }, (chunk) => {
        if (abort.signal.aborted) return; text += chunk; if (guard.bad(text)) { text = ''; blocked = true; abort.abort(); return; }
        if (shape) { for (const piece of split.push(chunk)) sentence(piece); if (shape.done) abort.abort(); return; }
        out.partial(plain(text)); for (const piece of split.push(chunk)) if (!falseClaim(piece)) out.speak(plain(piece), false);
      });
      if (shape && !shape.done && !abort.signal.aborted) for (const piece of split.end()) sentence(piece);
      if (shape && !blocked && (shape.done || !abort.signal.aborted)) return finish();
      if (blocked) throw new ModelError('cancelled', ''); if (abort.signal.aborted) return;
      for (const piece of split.end()) if (!falseClaim(piece)) out.speak(plain(piece), false);
      const said = whole(plain(text)), final = said || fallback(this.turns, message); out.speak(said ? '' : final, true);
      this.add('assistant', final, null, mode); if (general && said) this.cache.put('answer', message, model, mode, said);
    } catch (error) {
      const e = error instanceof ModelError ? error : new ModelError('bad-reply', 'Something went wrong while I was thinking. Please try again.');
      if (blocked) { out.partial(''); this.add('assistant', SWERVE, null, mode); out.speak(SWERVE, true); return; }
      if (shape?.done) return finish();
      if (abort.signal.aborted || e.kind === 'cancelled') { if (shape) text = shape.text; if (text.trim()) this.add('assistant', `${plain(text).trim()}…`, null, mode); return; }
      // Whatever is there is used: the model here when online fails, and online when none here can answer and that is allowed.
      const other = mode === 'online' ? 'local' : s.onlineBackup ? 'online' : null; if (other && !help.where && !text && e.kind !== 'privacy' && (await router.status(other)).ok && !abort.signal.aborted) return await this.reply(instead, { ...help, where: other });
      if (general && !text && give(this.cache.get('answer', message))) return;
      if (instead) { this.add('assistant', instead, null, mode); out.speak(instead, true); return; }
      // Nobody is left without an answer. That there is no AI is said once, and what else works goes on as always.
      const calm = !text && this.room !== 'practice' && !worldly(message) ? attend(message, { turn: this.turns, mine: this.history(8).filter((m) => m.role === 'assistant').map((m) => m.text), heavy: 0, quiet: false, said: message }, true) : null;
      if (calm && (this.room === 'talk' || (['missing', 'key', 'privacy', 'offline'].includes(e.kind) && this.warned)) && !/\?\s*$/.test(message)) { out.face(calm.face); this.add('assistant', calm.say); out.speak(calm.say, true); return; } this.warned = true;
      out.speak(e.message, true); this.add('assistant', e.message, { type: 'problem', title: e.message, action: ['key', 'missing', 'privacy', 'limit'].includes(e.kind) ? 'settings' : 'retry' });
    } finally { if (this.abort === abort) { this.abort = null; out.idle(); } }
  }
  /** Returns its answer, or nothing when it had none and something general was said. */
  private finishSmall(shape: ReplyShaper, via: string, said: string): string { const more = shape.followUp(said, this.turns); if (more) this.d.out.speak(more, false); const text = shape.text || fallback(this.turns, said); if (shape.text) this.d.out.speak('', true); else this.d.out.speak(text, true); this.add('assistant', text, null, via); return shape.text; }
  private now(): number { return this.d.now?.() ?? Date.now(); }
}

/** The end of an answer from a bigger model: without a sentence cut off by the length limit, and without claims to have saved or sent something, which only fixed rules can do. */
export function whole(text: string): string {
  const lines = text.trim().split('\n'), last = lines.at(-1) ?? '';
  if (lines.length === 1 || !/^\s*(?:\d{1,2}[.)]|[-•])\s/.test(last)) { if (last.length > 40 && !/[.!?…:;)"”’'`}\]]$/.test(last)) { const end = Math.max(...['. ', '! ', '? '].map((x) => last.lastIndexOf(x))); if (end > 20) lines[lines.length - 1] = last.slice(0, end + 1); } }
  return lines.map((l) => (l.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|[^.!?]+[.!?]+/g) ?? [l]).filter((p) => !falseClaim(p)).join('')).join('\n').trim();
}

/**
 * What may go online: only the online part of the chat, without reminders, notes and to-dos.
 * Settings promises this, so a chat that was private before the switch stays private.
 */
function shareable(all: ChatMessage[]): ChatMessage[] {
  const start = all.findLastIndex((m) => m.role === 'assistant' && m.via !== 'online' && !m.card) + 1;
  return all.slice(start).filter((m, i, rest) => !m.card && !(m.role === 'user' && rest[i + 1]?.card));
}

/** "Open settings", "go to my history", "show me the progress page". Notes and lists are read out instead, unless they ask for the page. */
const moveRequest = (text: string): boolean => /^(?:(?:please|can you|could you|how (?:do|can) i|i want to|hey|ok|help me) )*(?:export|back ?up|import|transfer|move|take|copy) (?:all |everything|my (?:data|stuff|things)|(?:all )?(?:of )?(?:my|your|the) (?:data|stuff|things|memory|chats|files))(?: (?:data|my data|of it|to|from|into|in|a|an|the|my|new|old|other|another|file|backup|laptop|computer|pc|machine|with me))*[.!? ]*$|^(?:(?:how|what) .{0,30})?(?:i (?:have|got|bought|am getting)|i'm getting|when i (?:change|get|buy)) (?:a |my |to a )?new (?:laptop|computer|pc)[.!? ]*$/i.test(text.trim());
function pageRequest(text: string): Page | null {
  const m = /^(?:(?:please|can you|could you|hey|ok) )*(open|go to|take me to|(?:i want to |let me |i'd like to )?(?:see|view|look at|check)|show(?: me)?|switch to)(?: up)? (?:the |my |your )?(chat|notes?|to-?dos?|reminders?|practi[cs]e|progress|reports?|history|settings)( (?:page|window|tab|screen))?(?: please)?[.!? ]*$/i.exec(text.trim()); if (!m) return null; const w = m[2]!.toLowerCase(), page: Page = /^(?:note|to|remind)/.test(w) ? 'notes' : /^pract/.test(w) ? 'practice' : /^(?:progress|report)/.test(w) ? 'progress' : (w as Page);
  return page === 'notes' && !m[3] ? null : /^report/.test(w) && !m[3] ? null : page;
}

/** Accepts the right answer with or without its article or "to". */
const answerOf = (t: string): RegExp => new RegExp(t.replace(/[’‘]/g, "'").replace(/^(?:to|an?) /i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[.!?\\]+$/, ''), 'i');

const SWERVE = "Hmm, my thoughts got tangled there. Let's try that again. What would you like to talk about?";
const plain = (t: string) => withoutLinks(t).replace(/```\w*\n?/g, '').replace(/ \* /g, ' × ').replace(/[*_#`]+/g, '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/[ \t]+/g, ' ');
