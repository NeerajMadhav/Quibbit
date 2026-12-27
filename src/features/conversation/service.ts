/**
 * One conversation turn: understand the request, act on it with rules, or ask the language model.
 * The model can only produce words. Creating or changing anything is always done by the code here.
 */
import { aboutMe } from './self.ts';
import { english } from './english.ts';
import { small, spelled } from './small.ts';
import { parsed, transaction, type Db, type Row } from '../../storage/database.ts';
import { readable } from '../../shared/errors.ts';
import type { ChatCard, ChatMessage, Correction, Feeling, PetMood, Reminder, Settings } from '../../shared/types.ts';
import type { ReminderService } from '../reminders/service.ts';
import type { NoteService } from '../notes/service.ts';
import type { MemoryService } from '../memory/service.ts';
import type { ModelRouter } from '../../ai/router.ts';
import { ModelError, type ChatTurn } from '../../ai/provider.ts';
import { earlier, facts, persona, pointPrompt, quoted, smallPersona } from '../../ai/prompts/index.ts';
import { describeTime, noteText, parseRequest, type ParsedRequest } from '../reminders/parse.ts';
import { checkInput, clean, ReplyGuard, takeover, withoutLinks } from '../../ai/guard.ts';
import { severalRequests } from './split.ts';
import { askedFeeling, empathy, factOf, feelingLine, quick, wantsFact, wantsNear, trick, type Game } from './fun.ts';
import { findMistakes } from '../coach/rules.ts';
import { repair, SentenceSplitter } from '../../speech/turns.ts';
import { fallback, ReplyShaper } from '../../ai/shape.ts';
import { COMFORT, heavy, joke, kind, wantsCalm, wantsJoke } from '../care/calm.ts';
import { careRequest, type CareRequest } from '../care/service.ts';
import { parseAbout, relevant } from '../memory/about.ts';
import { fact, otherScript } from './facts.ts';
import { clarify } from './clarify.ts';
import { answerList, byWords, listRequest, type Answer } from './lists.ts';
import { changeIn, planIn } from './plans.ts';
import { itemsIn, lines, listed as thingsSaid, listEnds, mightDo, moreItems, newList, same } from './todos.ts';
import { isLong, mainPoints, pieces, tellPoints } from './long.ts';
import { wish } from './wishes.ts';
import { ArchiveService, named, recallRequest } from '../memory/archive.ts';
import { keySentences } from '../memory/digest.ts';
import { memoryRequest } from '../memory/service.ts';
import { begin, dare, next, wantsDare, wantsFlow, type Flow, type Turn } from '../growth/flows.ts';
import { ReviewService } from '../growth/review.ts';
import { focusRequest, type FocusRequest } from '../focus/service.ts';
import { ReportService, reportRequest } from '../report/service.ts';

export interface Output {
  message(m: ChatMessage): void; partial(text: string): void; idle(): void; changed(kind: 'notes' | 'todos' | 'reminders' | 'memory' | 'progress'): void;
  /** Called with each speakable piece; `last` closes the turn. */
  speak(text: string, last: boolean): void; practice(topic: string, interview: boolean): void;
  /** Asks the otter to do or show something, and how it feels now. */
  /** Called over to the pointer. Returns what it says, because sometimes it would rather not. */ come?(): string; perform(mood: PetMood, thing?: string): void; face(mood: PetMood): void; feeling(): Feeling; rename(name: string): void;
  /** Water and break requests. Returns what to say. */
  care(r: CareRequest): string; breathe(minutes: number): void;
  /** Focus sessions and "don't disturb me". Returns what to say. */
  focus(r: FocusRequest): string; adjust(change: Partial<Settings>): void;
  /** One of the user's earlier mistakes, for the quiz. */
  mistake(turn: number): { said: string; better: string } | null;
  /** The own sound and picture of something that happened. See shared/sounds.ts. */
  effect?(name: string): void;
  /** Something went wrong. For the log only, the person is told in the chat. */
  failed?(error: unknown): void;
}

const MOST_WAITING = 20, TIME_UP = 'Your time is up';
/** Words around a time that is an answer: "5 pm would be great, thanks". */
const FILLER = /^(?:it|its|it's|is|about|reminder|remind|me|to|the|a|at|on|for|then|please|thanks|thank|you|fine|good|great|okay|ok|works?|would|will|be|that|that's|time|sharp|think|i|i'd|like|let's|just|set|make|do|better|best|perfect|and|so|hmm|well|actually|sorry|same|day|there|also|maybe|around)$/i;
const NUDGE = /\(in \d+ minutes\)$/;
const YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|correct|right|please do|that works|perfect|yes please|exactly)\b[\s,.!]*(?:please|tomorrow|thanks|thank you|that's right|do it)?[.!]*$/i, NO = /^(?:no|nope|cancel|never ?mind|forget it|don't|stop)\b/i;
/** "Cancel the call reminder" and "don't disturb me" begin like a no, but they are requests of their own. */
const isNo = (t: string): boolean => NO.test(t) && t.split(/\s+/).length <= 8 && !listRequest(t) && !careRequest(t) && !focusRequest(t);
const CRISIS = /\b(?:kill(?:ing)? myself|suicid\w*|end(?:ing)? my life|want to die|hurt(?:ing)? myself|self[- ]harm|no reason to live|better off dead)\b/i;
const CARE = "I'm really glad you told me. This sounds very heavy, and you deserve real support from a person right now. If you might be in danger, please call your local emergency number. You can find a free, confidential helpline for your country at findahelpline.com. Is there someone you trust who could be with you now?";
const PRACTICE = /\b(?:practi[cs]e|prepare(?: me)?|prep|rehearse|mock)\b/i;
const you = (t: string) => t.replace(/\bmy\b/gi, 'your').replace(/\bmyself\b/gi, 'yourself').replace(/\bI'm\b/g, "you're").replace(/\bI\b/g, 'you');
const low = (t: string) => (/^[A-Z][a-z]/.test(t) && !/^(?:I|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

const HELLO = ['How is your day going?', 'What have you been up to?', 'What would you like to talk about?', 'Tell me something good from today!'];
const hello = (name: string, now: number, turn: number): string => { const h = new Date(now).getHours(); return `${h >= 5 && h < 12 ? 'Good morning' : h >= 17 && h < 22 ? 'Good evening' : 'Hello'}${name ? `, ${name}` : ''}! ${HELLO[turn % HELLO.length]}`; };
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
  private archive: ArchiveService; private reports: ReportService; readonly reviews: ReviewService;
  private d: { db: Db; reminders: ReminderService; notes: NoteService; memory: MemoryService; router: ModelRouter; settings: () => Settings; out: Output; now?: () => number };
  /** Messages sent while an answer is still being written. They are shown at once and answered in order. */
  private waiting: { id: number; text: string; done: () => void }[] = []; private working = false; private current = 0;
  constructor(d: ConversationService['d']) { this.d = { ...d, out: { ...d.out, idle: () => { if (!this.waiting.length) d.out.idle(); } } }; this.archive = new ArchiveService(d.db); this.reports = new ReportService(d.db); this.reviews = new ReviewService(d.db); }

  history(limit = 200): ChatMessage[] { return (this.d.db.prepare('SELECT * FROM (SELECT * FROM messages ORDER BY id DESC LIMIT ?) ORDER BY id').all(limit) as Row[]).map((r) => ({ id: r.id, role: r.role, text: r.text, at: r.at, card: r.card ? parsed<ChatCard | null>(r.card, null) : null, via: r.via })); }
  clear(): void { this.stop(); this.d.db.exec('DELETE FROM messages'); this.archive.clear(); this.corrections = []; this.pending = []; this.game = null; this.flow = null; this.expecting = null; this.long = null; this.listing = null; this.nameless = 0; }
  casualCorrections(): Correction[] { return this.corrections.slice(-12); }
  /** Stops the answer being written and forgets what was waiting. */
  stop(): void { this.abort?.abort(); this.abort = null; const w = this.waiting; this.waiting = []; for (const m of w) m.done(); }

  add(role: 'user' | 'assistant', text: string, card: ChatCard | null = null, via: string | null = null): ChatMessage {
    const at = this.now(), id = Number(this.d.db.prepare('INSERT INTO messages (role, text, at, card, via) VALUES (?,?,?,?,?)').run(role, text, at, card ? JSON.stringify(card) : null, via).lastInsertRowid), m = { id, role, text, at, card, via };
    this.d.out.message(m); return m;
  }
  /** Something Quibbit says without being asked, such as a greeting. */
  say(text: string, card: ChatCard | null = null, aloud = true): void { this.add('assistant', text, card); if (aloud) this.d.out.speak(text, true); this.d.out.idle(); }

  async handle(input: string): Promise<void> {
    const text = clean(input).trim(); if (!text) return this.d.out.idle();
    // These can never wait behind a long answer.
    if (CRISIS.test(text) || /^(?:(?:please |quibbit )?(?:stop|wait|cancel|be quiet|shut up|never ?mind))[.! ]*$/i.test(text)) this.stop();
    else if (this.waiting.length >= MOST_WAITING) return this.say('That is a lot at once! Let me finish these first, then send me the rest.', null, false);
    const { id } = this.add('user', text); if (this.working && this.abort) return new Promise((done) => this.waiting.push({ id, text, done }));
    this.working = true; try { await this.answer(id, text); for (let m = this.waiting.shift(); m; m = this.waiting.shift()) { try { await this.answer(m.id, m.text); } finally { m.done(); } } } finally {
      // Whatever happened, nobody is left waiting for an answer that never comes.
      this.working = false; const left = this.waiting; this.waiting = []; for (const m of left) m.done();
    }
  }
  /** One message that fails is explained in the chat, and the ones after it still get their answers. */
  private async answer(id: number, text: string): Promise<void> {
    try { await this.turn(id, text); } catch (error) { this.abort = null; this.d.out.failed?.(error); const line = readable(error); this.say(line, { type: 'problem', title: line, action: 'retry' }); }
  }
  private async turn(id: number, text: string): Promise<void> {
    const { out } = this.d, name = this.d.settings().petName; this.current = id;
    if (CRISIS.test(text)) { this.pending = []; this.flow = null; this.expecting = null; out.face('love'); return this.say(CARE); }
    const verdict = checkInput(text); if (!verdict.ok) { this.pending = []; this.expecting = null; out.face(verdict.reason === 'harm' ? 'confused' : 'giggle'); return this.say(verdict.reply); }
    if (this.d.settings().useMemory && [...this.d.memory.learn(text), ...this.d.memory.notice(text, this.now())].length) out.changed('memory');
    const found = findMistakes(text); this.corrections.push(...found);
    for (const c of found) this.d.db.prepare("INSERT INTO corrections (said, better, why, origin, at, context) VALUES (?,?,?,?,?,'chat')").run(c.said, c.better, c.why, c.from, this.now());
    for (const c of found) this.reviews.add(c.said, c.better, this.now());
    // Rules listen for the request itself, so a greeting by name in front of it is dropped.
    const words0 = text.replace(new RegExp(`^(?:(?:hey|hi|hello|ok|okay)[ ,]+)?(?:${name.replace(/[^\p{L}\p{N} ]/gu, '.')}|quibbit)[ ,!.]+(?=\\S)`, 'iu'), ''); let plainText = spelled(repair(words0)); this.turns++;
    const start = this.expecting, long = this.long; this.expecting = null; this.long = null; const whole = isLong(text) ? [] : severalRequests(plainText, this.now());
    // A question of their own, or a request about something else, is not the answer to what it asked.
    const other = start && !start.endsWith(':') && (/\?\s*$|^(?:what|who|why|how|where|can you|could you|do you|are you|is|tell me|quiz me|show me|i (?:think|feel|love|hate|like|am|was)|i'm)\b/i.test(plainText) || aboutMe(plainText, this.d.settings(), 0) !== null);
    if (start && !other) { if (isNo(plainText)) return this.say('Okay, never mind.'); if (!whole.length && !clarify(plainText, false)) plainText = `${start} ${start.endsWith(':') ? plainText : low(plainText)}`; }
    const sure = this.confirm; this.confirm = null; if (sure) { if (/^(?:yes|yeah|yep|sure|ok(?:ay)?|do it|remove (?:it|them)|delete (?:it|them))\b/i.test(plainText) && plainText.split(/\s+/).length < 6) { const line = sure.confirm!.run(); sure.changed?.forEach((k) => out.changed(k)); if (sure.sign) out.effect?.(sure.sign); return this.say(line); } if (isNo(plainText)) return this.say(sure.confirm!.no ?? 'Okay, I kept it.'); }
    if (this.answerPending(plainText)) return;
    if (this.flow) { const f = this.flow; this.flow = null; if (/^(?:stop|cancel|never ?mind|not now|quit|exit)\b/i.test(plainText)) return this.say('Okay, we can do that another time.'); if (!whole.length) return this.go(next(f, text)); }
    if (long && /\bsave\b.*\bnote\b|^save (?:it|this)\b/i.test(plainText)) { const n = this.d.notes.saveNote({ title: long.trim().split(/\s+/).slice(0, 8).join(' ').slice(0, 80), text: long.slice(0, 20_000) }); this.d.notes.remember('Note removed', () => { this.d.db.prepare('DELETE FROM notes WHERE id=?').run(n.id); }); out.changed('notes'); return this.say('Saved in your notes.', { type: 'note', id: n.id, title: n.title }); }
    if (this.game) { const g = this.game; this.game = null; const right = g.answer.test(text.replace(/[’‘]/g, "'")); if (g.review && (right || text.split(/\s+/).length > 1 || !/\?$/.test(text))) this.reviews.grade(g.review, right, this.now()); if (right) { out.face('celebrate'); return this.say(`Yes, that’s right! “${g.right}” ${g.review ? 'It is sticking.' : ''} Want another one? Say “quiz me”.`.replace(/ {2,}/g, ' ')); } if ((text.split(/\s+/).length > 2 || g.review) && !/\?$/.test(text) && !whole.length) { out.face('encourage'); return this.say(`Good try! The answer is “${g.right}” Say “quiz me” for another.`); } }
    if (/^(?:please )?(?:undo|undo (?:that|it|this|the last (?:one|thing))|take (?:that|it) back|(?:actually |no,? |wait,? )*(?:bring|get|put) (?:it|that|them) back)(?: please)?[.! ]*$/i.test(plainText)) { const label = this.d.notes.undo(); for (const k of ['notes', 'todos', 'reminders', 'memory', 'progress'] as const) out.changed(k); this.d.reminders.check(); if (label) out.effect?.('undo'); return this.say(label ? `Done. ${label}.` : 'There is nothing to undo.'); }
    if (!start && !isLong(text) && this.organise(plainText, spelled(repair(lines(words0))), whole)) return;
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
    const told = memoryRequest(plainText); if (told) return this.known(told);
    const quiet = focusRequest(plainText), timer = quiet && (quiet.do === 'left' || (quiet.do === 'end' && /\btimer\b/i.test(plainText))) ? this.d.reminders.list().find((r) => r.message === TIME_UP) : undefined;
    // A timer someone set is a reminder. "Focus for 25 minutes" has its own.
    if (timer && quiet!.do === 'left') { const m = Math.max(1, Math.ceil((timer.dueAt - this.now()) / 60_000)); return this.say(`${m} ${m === 1 ? 'minute' : 'minutes'} left on your timer.`); }
    if (timer) { this.d.reminders.act(timer.id, 'cancel'); this.d.notes.remember('Timer restored', () => this.d.reminders.restore(timer)); out.changed('reminders'); return this.say('Timer stopped.'); }
    if (quiet) return this.say(out.focus(quiet));
    const want = wish(plainText, this.d.settings()); if (want) { out.adjust(want.change); return this.say(want.say); }
    const care = careRequest(plainText); if (care) return this.say(out.care(care));
    const heavyNow = this.now() - this.comforted < 10 * 60_000, before = this.lastWords(), little = (heavyNow && /\bwhat (?:should|can|do) i do\b/i.test(plainText)) || !/[\p{L}\p{N}]/u.test(plainText) ? small(plainText || text, { before, basic: true, name: this.d.settings().name, turn: this.turns, heavy: heavyNow }) : null; if (little) return this.little(little);
    const asksList = listRequest(plainText), listed = asksList && answerList(asksList, this.d, this.now()); if (listed) { if (listed.confirm) this.confirm = listed; else { listed.changed?.forEach((k) => out.changed(k)); if (listed.sign) out.effect?.(listed.sign); } return this.say(listed.say, listed.options ? { type: 'choice', title: '', options: listed.options } : null); }
    const missing = clarify(plainText, this.turns < 3); if (missing) { this.expecting = missing.then ?? null; return this.say(missing.say, missing.options ? { type: 'choice', title: '', options: missing.options } : null); }
    const only = start && whole.length === 1 ? whole[0]! : start && !other ? severalRequests(plainText, this.now())[0] : undefined; if (!other && start?.startsWith('remind me to') && only?.kind === 'reminder' && only.message === 'Reminder') { this.expecting = `${plainText.replace(/^remind me to/i, 'remind me').replace(/[.!?]+$/, '')} to`; return this.say('Got it. And what should I remind you about?'); }
    const requests = isLong(text) ? severalRequests(text, this.now()) : start ? severalRequests(plainText, this.now()) : whole; if (requests.length) return this.act(requests);
    if (isLong(text)) return this.read(text);
    const guided = wantsFlow(plainText); if (guided) return this.go(begin(guided));
    const past = recallRequest(plainText, this.now()); if (past) { if (past !== 'last') return this.say(this.archive.answer(past, this.now())); const morning = new Date(this.now()).setHours(0, 0, 0, 0); if (!/\b(?:last|previous)\b/i.test(plainText) && this.archive.told(morning, this.now() + 1).length) return this.say(this.archive.answer({ topic: '', from: morning, until: this.now() + 1, when: 'today' }, this.now())); const day = this.archive.lastDay(this.now()); return this.say(this.archive.answer(day ? { topic: '', from: day, until: day + 86_400_000, when: named(day, this.now()).toLowerCase().replace(/on (\w)/, (_m, c: string) => `on ${c.toUpperCase()}`) } : { topic: '', from: 0, until: 1, when: '' }, this.now())); }
    const period = reportRequest(plainText); if (period) { out.face('proud'); return this.say(this.reports.build(period, this.now()).say, { type: 'report', title: period }); }
    const renamed = RENAME.exec(text)?.[1]; if (renamed && !/^(?:later|back|again|tomorrow|today|tonight|now|soon|when|if|after|before|at|on|in|from|every|once|this|next|as|about|to|for|and|or|but|monday|tuesday|wednesday|thursday|friday|saturday|sunday|up|out|a|an|the)\b/i.test(renamed) && !takeover(renamed)) { const n = renamed[0]!.toUpperCase() + renamed.slice(1); out.rename(n); out.face('celebrate'); return this.say(`I love it! From now on, I'm ${n}.`); }
    if (wantsNear(plainText, name)) return this.say(out.come?.() ?? 'Coming!');
    const asked = trick(plainText, name); if (asked) { out.perform(asked.mood, asked.thing); return this.say(asked.line); }
    const me = aboutMe(plainText, this.d.settings(), this.asks); if (me) { this.asks++; out.face('happy'); return this.say(me.say, me.options.length ? { type: 'choice', title: '', options: me.options } : null); }
    const teach = english(plainText); if (teach && (await this.d.router.status()).basic) { out.face('proud'); return this.say(teach.say, teach.options ? { type: 'choice', title: '', options: teach.options } : null); }
    if (askedFeeling(plainText)) return this.say(feelingLine(out.feeling()));
    if (/\b(?:my mistakes|correct my english|any mistakes|how was my english|show (?:my )?corrections)\b/i.test(text)) return this.reportMistakes();
    const topic = this.practiceTopic(plainText); if (topic) { this.say(`Great, let's practise ${topic.label}. I've prepared a short brief. Open it when you're ready, then tell me in your own words.`, { type: 'practice', title: topic.label }); return out.practice(topic.topic, topic.interview); }
    const calm = wantsCalm(plainText); if (calm) { this.say(`Good idea. Let's breathe together for ${calm === 1 ? 'a minute' : `${calm} minutes`}. Follow my tummy.`, null, false); return out.breathe(calm); }
    if (wantsJoke(plainText)) { this.fun = 'tell me a joke'; const j = joke(Math.floor(this.now() / 86_400_000) + this.turns); out.face(j.mood); return this.say(j.text); }
    if (wantsFact(plainText)) { this.fun = 'tell me something interesting'; out.face('curious'); return this.say(`${factOf(this.turns)} Did you know that?`); }
    if (wantsDare(plainText)) { out.face('encourage'); return this.say(`Here is a small one for today: ${dare(Math.floor(this.now() / 86_400_000) + this.turns)}`); }
    if (/^i (?:just )?want to talk[.!]*$/i.test(plainText)) { out.face('listen'); return this.say("I'm all ears, and there's no hurry. What's on your mind?"); }
    const words = { before, name: this.d.settings().name, turn: this.turns, heavy: heavyNow }, talk = small(plainText, { ...words, basic: true }) && small(plainText, { ...words, basic: (await this.d.router.status()).basic }); if (talk) { if (talk.face === 'read') this.fun = 'tell me a story'; return this.little(talk); }
    // Kind words and a way to feel better come first. After that, the model listens and answers.
    const weight = heavy(plainText); if (weight) { out.face(weight === 'sad' ? 'hug' : 'love'); if (this.now() - this.comforted > 10 * 60_000) { this.comforted = this.now(); return this.say(kind(weight, this.turns), { type: 'choice', title: '', options: COMFORT }); }
      // A small model answers pain with office phrases, so the kind words stay fixed.
      if ((await this.d.router.status()).basic) return this.say(`${kind(weight, this.turns)} Do you want to tell me what happened next?`); }
    const exact = fact(plainText, this.now()); if (exact) return this.say(exact);
    const due = /\b(?:quiz me|test (?:me|my (?:english|grammar))|review my (?:words|mistakes)|play a game)\b/i.test(plainText) ? this.reviews.due(this.now()) : null;
    if (due) { const word = due.front.startsWith('word:'); this.game = { answer: answerOf(due.back), right: due.back, review: due.id }; return this.say(word ? `Do you still know this one? Which word or phrase means “${due.front.slice(5)}”?` : `This one is from you! Earlier you said “${due.front}”. How would you say it better?`); }
    const own = /\b(?:quiz me|test my (?:english|grammar))\b/i.test(plainText) && this.games % 2 === 0 ? out.mistake(this.games / 2) : null;
    if (own) { this.games++; this.game = { answer: answerOf(own.better), right: own.better }; return this.say(`This one is from you! Earlier you said “${own.said}”. How would you say it better?`); }
    const exercise = quick(plainText, this.now(), this.games); if (exercise) { this.games++; this.fun = plainText; this.game = exercise.game ?? null; if (exercise.learn) this.reviews.add(exercise.learn.front, exercise.learn.back, this.now()); return this.say(exercise.say); }
    // The first word most people type. It gets a warm answer at once, also while the model is still loading.
    if (/^(?:hi+|hey+|hello+|hiya|good (?:morning|afternoon|evening)|namaste)(?: (?:there|otter|buddy|again))?(?:[!?., ]+(?:are you there|anyone there))?[!?., ]*$/i.test(plainText.replace(new RegExp(`[ ,]+(?:${name.replace(/[^\p{L}\p{N} ]/gu, '.')}|quibbit)`, 'iu'), ''))) { out.face('happy'); return this.say(hello(this.d.settings().name, this.now(), this.turns)); }
    const face = weight ? null : empathy(text); if (face) out.face(face);
    await this.reply();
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
    const answer = (a: Answer | null): boolean => { if (!a) return false; if (a.confirm) this.confirm = a; else { a.changed?.forEach((k) => out.changed(k)); if (a.sign) out.effect?.(a.sign); } this.say(a.say, a.options ? { type: 'choice', title: '', options: a.options } : null); return true; };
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
  /** The reminder they were just talking about. */
  private lastReminder(): Reminder | null {
    const all = this.d.reminders.list(), m = this.history(10).findLast((x) => x.role === 'assistant' && x.card?.type === 'reminder' && this.now() - x.at < 30 * 60_000), r = m && all.find((x) => x.id === (m.card as { id: number }).id); if (!r) return null;
    return all.find((x) => x !== r && r.message.startsWith(`${x.message} (in `)) ?? r;
  }

  /** One step of a guided talk, and what follows from the last one. */
  private go(t: Turn): void {
    const { db, notes, out } = this.d, r = t.result; this.flow = t.flow;
    if (r?.do === 'checkin') { db.prepare('INSERT INTO checkins (at, mood, good, next) VALUES (?,?,?,?)').run(this.now(), r.mood, r.good, r.next); if (r.next) { notes.addTodo(r.next[0]!.toUpperCase() + r.next.slice(1)); out.changed('todos'); } out.face(r.mood <= 2 ? 'hug' : 'proud'); out.changed('progress'); }
    if (r?.do === 'plan') { out.face('excited'); const step = r.when ? parseRequest(`remind me ${/^(?:in|at|on|today|tomorrow|tonight|every|next|this)\b/i.test(r.when) ? r.when : `at ${r.when}`} to ${low(r.first)}`, this.now()) : null; return this.act([step ?? { kind: 'todo', text: r.first[0]!.toUpperCase() + r.first.slice(1) }], step?.kind === 'reminder' ? 'Now it is a real plan.' : 'It is on your list. Tell me a time whenever you know it.'); }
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
    const list = wanted.filter((r) => { const what = r.kind === 'todo' && have.includes(same(r.text)) ? `“${r.text}” is already on your list.` : r.kind === 'reminder' && r.message !== TIME_UP && set.some((x) => x.dueAt === r.dueAt && x.repeat === r.repeat && same(x.message) === same(r.message)) ? `I already have that one: ${low(describeTime(r.dueAt, this.now()))}, ${you(low(r.message))}.` : ''; if (what) already.push(what); return !what; });
    if (!list.length) return this.say([before, ...already, how.after].filter(Boolean).join(' '));
    const { notes, db } = this.d, done: Done[] = [], asks = list.filter((r): r is Ask => r.kind === 'ask'), said = before ? [before] : [];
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
    const nudge = done.length === 1 && !how.after ? done[0]!.nudge : undefined; if (nudge) { said.push('Want a nudge ten minutes before?'); this.pending = [nudge]; }
    this.say(said.join(' '), done[0]?.card ?? null);
  }

  private perform(r: Exclude<ParsedRequest, Ask>): Done {
    const { notes, reminders, db } = this.d;
    if (r.kind === 'todo') { const t = notes.addTodo(r.text), what = you(low(r.text)); return { say: `Added to your list: ${what}.`, short: `On your list: ${what}.`, label: 'To-do removed', card: { type: 'todo', id: t.id, title: r.text }, kinds: ['todos'], undo: () => { db.prepare('DELETE FROM todos WHERE id=?').run(t.id); } }; }
    if (r.kind === 'note') { const n = notes.saveNote({ title: r.text.slice(0, 60), text: r.text }); return { say: "Noted. I'll keep that safe for you.", short: `Noted: ${you(low(r.text.slice(0, 60)))}.`, label: 'Note removed', card: { type: 'note', id: n.id, title: r.text }, kinds: ['notes'], undo: () => { db.prepare('DELETE FROM notes WHERE id=?').run(n.id); } }; }
    const when = describeTime(r.dueAt, this.now()), every = { none: '', daily: ', every day', weekdays: ', every weekday', weekly: ', every week', monthly: ', every month' }[r.repeat], what = you(low(r.message));
    const n = notes.saveNote({ title: r.message, /* The date itself: "today" would be wrong tomorrow. */ text: noteText(r.dueAt, r.repeat) }), saved = reminders.save({ message: r.message, dueAt: r.dueAt, repeat: r.repeat, noteId: n.id, monthDay: r.monthDay });
    const soon = r.dueAt - this.now() > 25 * 60_000 && /meeting|interview|call|appointment|demo|presentation|class/i.test(r.message) && !NUDGE.test(r.message);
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

  private async reply(): Promise<void> {
    let blocked = false; const abort = (this.abort = new AbortController()), s = this.d.settings(), { router, memory, out } = this.d;
    const { basic } = await router.status(); if (abort.signal.aborted) return;
    if (basic && otherScript(this.history(60).find((m) => m.id === this.current)?.text ?? '')) { this.abort = null; out.face('confused'); return this.say('I only understand English for now. Can you try it in simple English? Small mistakes are fine, that is how we learn.'); }
    const later = new Set(this.waiting.map((w) => w.id)), all = this.history(60).filter((m) => !later.has(m.id)), asked = all.find((m) => m.id === this.current), ordered = asked ? [...all.filter((m) => m !== asked), asked] : all;
    const recent = s.mode === 'online' ? shareable(ordered) : ordered.filter((m) => m.card?.type !== 'problem'); let size = 0; const turns: ChatTurn[] = [], length = s.replyLength;
    // Keep the newest messages that fit comfortably in a small model's memory.
    for (const m of recent.reverse()) { size += m.text.length; if (size > (basic ? 1500 : 5000) || turns.length >= (basic ? 6 : 16)) break; turns.unshift({ role: m.role, content: m.text.slice(0, 2000) }); }
    while (turns[0]?.role === 'assistant') turns.shift();
    const message = turns.at(-1)?.content ?? '', before = turns.filter((t) => t.role === 'assistant').at(-1)?.content ?? '';
    const known = router.allows('memory') ? [...(s.about ? relevant(parseAbout(s.about).fields, message, basic ? 1 : 6) : []), ...(s.useMemory ? memory.relevant(message, basic ? 2 : 8) : [])] : [];
    // What the person said longer ago, when it belongs to this message. The start of a long chat is kept as its main sentences.
    const past = s.useMemory && router.allows('memory') ? this.archive.related(message, this.now()) : null; if (past) known.push(past);
    const dropped = basic ? [] : keySentences(recent.slice(turns.length).reverse().filter((m) => m.role === 'user' && this.now() - m.at < 12 * 3_600_000).map((m) => m.text), 4);
    const system = [basic ? smallPersona(router.allows('memory') ? s.name : '', s.petName) : persona(router.allows('memory') ? s.name : '', s.petName, length), known.length ? facts(known) : '', dropped.length ? earlier(dropped) : ''].filter(Boolean).join('\n\n'), split = new SentenceSplitter(!basic), guard = new ReplyGuard(basic ? smallPersona('', s.petName) : persona('', s.petName, length)), shape = basic ? new ReplyShaper({ short: 2, normal: 3, long: 4 }[length], message, before) : null; let text = '';
    /** Shows and speaks a finished sentence from a small model, once it has been checked. */
    const sentence = (piece: string) => { const ok = shape!.take(plain(piece)); if (ok) { out.partial(shape!.text); out.speak(ok, false); } };
    try {
      await router.chat({ messages: [{ role: 'system', content: system }, ...turns], maxTokens: { short: basic ? 60 : 80, normal: basic ? 90 : 160, long: basic ? 140 : 300 }[length], temperature: basic ? 0.4 : 0.7, signal: abort.signal }, (chunk) => {
        if (abort.signal.aborted) return; text += chunk; if (guard.bad(text)) { text = ''; blocked = true; abort.abort(); return; }
        if (shape) { for (const piece of split.push(chunk)) sentence(piece); if (shape.done) abort.abort(); return; }
        out.partial(plain(text)); for (const piece of split.push(chunk)) out.speak(plain(piece), false);
      });
      if (shape && !shape.done && !abort.signal.aborted) for (const piece of split.end()) sentence(piece);
      if (shape && !blocked && (shape.done || !abort.signal.aborted)) return this.finishSmall(shape, s.mode, message);
      if (blocked) throw new ModelError('cancelled', ''); if (abort.signal.aborted) return;
      for (const piece of split.end()) out.speak(plain(piece), false); out.speak('', true);
      this.add('assistant', plain(text), null, s.mode);
    } catch (error) {
      const e = error instanceof ModelError ? error : new ModelError('bad-reply', 'Something went wrong while I was thinking. Please try again.');
      if (blocked) { out.partial(''); this.add('assistant', SWERVE, null, s.mode); out.speak(SWERVE, true); return; }
      if (shape?.done) return this.finishSmall(shape, s.mode, message);
      if (abort.signal.aborted || e.kind === 'cancelled') { if (shape) text = shape.text; if (text.trim()) this.add('assistant', `${plain(text).trim()}…`, null, s.mode); return; }
      out.speak(e.message, true); this.add('assistant', e.message, { type: 'problem', title: e.message, action: ['key', 'missing', 'privacy', 'limit'].includes(e.kind) ? 'settings' : 'retry' });
    } finally { if (this.abort === abort) { this.abort = null; out.idle(); } }
  }
  private finishSmall(shape: ReplyShaper, via: string, said: string): void { const more = shape.followUp(said, this.turns); if (more) this.d.out.speak(more, false); const text = shape.text || fallback(this.turns, said); if (shape.text) this.d.out.speak('', true); else this.d.out.speak(text, true); this.add('assistant', text, null, via); }
  private now(): number { return this.d.now?.() ?? Date.now(); }
}

/**
 * What may go online: only the online part of the chat, without reminders, notes and to-dos.
 * Settings promises this, so a chat that was private before the switch stays private.
 */
function shareable(all: ChatMessage[]): ChatMessage[] {
  const start = all.findLastIndex((m) => m.role === 'assistant' && m.via !== 'online' && !m.card) + 1;
  return all.slice(start).filter((m, i, rest) => !m.card && !(m.role === 'user' && rest[i + 1]?.card));
}

/** Accepts the right answer with or without its article or "to". */
const answerOf = (t: string): RegExp => new RegExp(t.replace(/[’‘]/g, "'").replace(/^(?:to|an?) /i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[.!?\\]+$/, ''), 'i');

const SWERVE = "Hmm, my thoughts got tangled there. Let's try that again. What would you like to talk about?";
const plain = (t: string) => withoutLinks(t).replace(/[*_#`]+/g, '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/[ \t]+/g, ' ');
