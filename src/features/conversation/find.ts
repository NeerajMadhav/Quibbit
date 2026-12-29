/**
 * Finds what someone asks for in everything they saved: reminders, to-dos, notes, documents, practice, facts and old chats.
 * Rules and searching only, no AI, so it never invents an appointment. It only reads; saving stays with the requests in reminders/parse.ts.
 */
import type { Reminder, Todo, Note } from '../../shared/types.ts';
import type { Db, Row } from '../../storage/database.ts';
import { describeTime } from '../reminders/parse.ts';

export type Shelf = 'reminder' | 'todo' | 'note' | 'document' | 'practice' | 'fact';
export interface FindRequest {
  shelves: Shelf[]; /** What it is about. Empty means "all of them". */ words: string[]; /** The same words as they were said, one part for each "and". */ parts: string[][]; label: string;
  hour: { h: number; m: number; half: 'am' | 'pm' | null } | null; day: { from: number; until: number; name: string } | null; missed: boolean; next: boolean;
  /** They clearly asked for something saved, so "I have nothing about that" is an answer. Otherwise it only speaks up when it found something. */ sure: boolean;
  /** Asked whether it is done. */ done: boolean;
}

const DAY = 86_400_000, NUMBERS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'], WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** How people hesitate and wrap a question when they speak. "Like" only counts as noise where a verb cannot be meant. */
const NOISE = /\b(?:u+h+m*|u+m+|e+r+m*|h+m+|basically|actually|you know|i mean|kind of|sort of|kinda|just|please|quickly|for me|again|right now|by the way)\b|\blike,|, ?like\b|(?<=\b(?:you|me|it|be)) like\b/g;
const LEAD = /^(?:(?:hey|hi|hello|so|ok|okay|and|also|now|well|alright|quibbit|buddy|if i ask(?: you)?|(?:can|could|would|will) you(?: help me)?|can i|could i|i want(?: you)? to|i need(?: you)? to|i'd like to|let me|let's|help me|are you able to|do you know (?:if|whether|what)|(?:tell|remind) me (?:if|whether|what|when|which)|let me know (?:if|whether|what)|(?:check|see|look) (?:if|whether)|find out (?:if|whether|what)|say if|to) *,? *)+/;
const SHOW = /^(?:bring(?: me)?(?: (?:up|back|out))?|bring|pull(?: me)? up|show(?: me)?|find(?: me)?|search(?: for| in| through)?|look (?:up|for|through)|get me|fetch(?: me)?|give me|open|read(?: out| me)*|check|see|tell me|list|locate|dig up|where (?:is|are|did i (?:put|write|save)))\b/;
const ASKS = /^(?:i have any|i've got any|do i (?:have|need|still)|have i (?:got|any|already)|is there|are there|was there|were there|did i|have i|what|which|when|where|any|anything|something|how many|who|what's|am i)\b/;
/** These save or change something. They must never be answered with a search. */
const MAKES = /^(?:remind me|add|put|set|create|make|schedule|note (?:that|down)|write (?:that|this|down)|save|remember|delete|remove|cancel|change|move|update|edit|mark|tick|finish|start|stop|play|dance|sing|teach|translate|explain|define|correct|practi[cs]e|let's|wake)\b/;
const NOUN: [Shelf, RegExp][] = [
  ['reminder', /\b(?:reminders?|alarms?|remainders?|appointments?|schedule|calendar|agenda)\b/], ['todo', /\b(?:to-? ?dos?(?: lists?)?|tasks?|(?:shopping |grocery |my |the )lists?|check-?lists?)\b/], ['note', /\b(?:notes?|i (?:wrote|noted|write|written)|did i note)\b/],
  ['document', /\b(?:documents?|docs?|files?|pdfs?)\b/], ['practice', /\b(?:practi[cs]ed?|practi[cs]es|practi[cs]ing|sessions?|rehears\w+)\b/]];
/** Words that carry no meaning of their own here, because they only name where to look or hold the sentence together. */
const EMPTY = new Set(`a an the my me i you your we our us it its is are was were be been am do does did have has had got get there here that this these those of for and or but with about regarding related relating concerning on in at to from by into over up out any some all every everything anything something nothing thing things stuff item items one ones what which when where who how many much if so not no yes can could will would should need still already yet left ever
bring show find search look tell give open read check see list say said saying says wrote written write noted note notes reminder reminders remainder remainders alarm alarms todo todos do's task tasks lists document documents doc docs file files saved save put set took take taken added add made make kept keep details detail info information regards o'clock oclock clock pm am today tomorrow yesterday tonight this next last week weekend month morning afternoon evening day days upcoming coming later due pending open remaining current finished finish done complete completed missed miss forgot forget practice practise practiced practised practicing sessions session called named know remember told schedule calendar agenda appointment appointments anywhere exactly go going time please also back then`.split(/\s+/));

const root = (w: string) => w.replace(/'s$/, '').replace(/(?:ings?|ed|es|s)$/, (e) => (w.length - e.length >= 3 ? '' : e)).replace(/(.)\1$/, '$1'), tokens = (s: string) => (s.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? []);
/** One wrong, missing or extra letter. Only for longer words, where it cannot turn one word into another so easily. */
function near(a: string, b: string): boolean {
  if (a === b) return true; if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** How many of the words are in the text. */
const score = (words: string[], text: string): number => { const has = [...new Set(tokens(text).map(root))]; return words.filter((w) => has.some((h) => near(root(w), h))).length; };

function dayIn(t: string, now: number): FindRequest['day'] {
  const at = (n: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); }, span = (a: number, b: number, name: string) => ({ from: at(a), until: at(b), name }), dow = new Date(now).getDay();
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(t)) return span(0, 1, 'today'); if (/\bday after tomorrow\b/.test(t)) return span(2, 3, 'the day after tomorrow'); if (/\btomorrow\b/.test(t)) return span(1, 2, 'tomorrow'); if (/\byesterday\b/.test(t)) return span(-1, 0, 'yesterday');
  if (/\bnext week\b/.test(t)) { const m = ((8 - dow) % 7) || 7; return span(m, m + 7, 'next week'); } if (/\bthis week\b/.test(t)) return span(0, ((7 - dow) % 7) + 1, 'this week'); if (/\blast week\b/.test(t)) return span(-7, 0, 'last week');
  const w = WEEK.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t)); if (w < 0) return null; const n = (w - dow + 7) % 7; return span(n, n + 1, `on ${WEEK[w]![0]!.toUpperCase()}${WEEK[w]!.slice(1)}`);
}
function hourIn(t: string): FindRequest['hour'] {
  if (/\b(?:at )?noon\b/.test(t)) return { h: 12, m: 0, half: 'pm' }; if (/\bmidnight\b/.test(t)) return { h: 0, m: 0, half: 'am' };
  const m = new RegExp(`\\b(?:(?:at|around|by|for) )?(\\d{1,2}|${NUMBERS.join('|')})(?:[:.](\\d\\d))? ?(a\\.?m\\b\\.?|p\\.?m\\b\\.?|o'? ?clock)`).exec(t) ?? new RegExp(`\\b(?:at|around) (\\d{1,2}|${NUMBERS.join('|')})(?:[:.](\\d\\d))?\\b(?! (?:\\w+ )?(?:percent|euros?|dollars?|people))()`).exec(t);
  if (!m) return null; const n = NUMBERS.indexOf(m[1]!), h = n < 0 ? Number(m[1]) : n || 12; if (h > 23) return null; const half = /^a/.test(m[3] ?? '') ? 'am' : /^p/.test(m[3] ?? '') ? 'pm' : null; return { h: half ? (h % 12) + (half === 'pm' ? 12 : 0) : h, m: Number(m[2] ?? 0), half };
}
const atHour = (x: Reminder, h: NonNullable<FindRequest['hour']>) => { const d = new Date(x.dueAt), hours = d.getHours(); return d.getMinutes() === h.m && (h.half || h.h > 12 ? hours === h.h : hours % 12 === h.h % 12); };
export const clock = (h: NonNullable<FindRequest['hour']>): string => (h.half ? new Date(2000, 0, 1, h.h, h.m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : `${h.h}${h.m ? `:${String(h.m).padStart(2, '0')}` : ''} o’clock`);

/** The question itself, without the hesitation and politeness around it. */
export function tidy(said: string): string {
  const t = said.toLowerCase().replace(/[’‘]/g, "'").replace(/["“”?!,;]+/g, (c) => (c.includes(',') ? ', ' : ' ')).replace(/\.(?=\s|$)/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
  return t.replace(/ ,/g, ',').replace(LEAD, '').replace(/\bto-dos?\b/g, (m) => m.replace('-', '')).replace(/\bremainder(s?)\b/g, 'reminder$1').replace(/\bto do('?s)?\b(?= (?:list|about|for|regarding|or|and|on)\b|$)/g, 'todo$1').replace(/[ ,]+$/, '').trim();
}
/** Questions about the world, not about what was saved: "what is a task", "how do I write a note". */
const GENERAL = /^(?:what(?:'s| is| are) (?:a|an)\b|how (?!many)|what does .* mean|who |why )/;

/** "Can you bring me up the reminder about the office meeting at 2 o'clock?", "do I have anything about the client?", "did I finish the invoice?" */
export function findRequest(said: string, now: number): FindRequest | null {
  // "Note: the deadline is Friday" writes something down.
  if (/^\s*[\w -]{2,20}:/.test(said) && !/\d:\d/.test(said)) return null; const t = tidy(said); if (t.split(' ').length > 32 || MAKES.test(t) || GENERAL.test(t)) return null;
  const show = SHOW.exec(t), details = /^(?:the )?(?:details?|info|information) (?:of|about|on|for)\b|^(?:about|regarding) /.test(t), noun = NOUN.filter(([, re]) => re.test(t)).map(([s]) => s), any = /\b(?:anything|everything|any ?where|all (?:the )?(?:things|stuff))\b/.test(t), plural = /^(?:(?:(?:my|the|all|any) )+(?:reminder|todo|note|task)s?|(?:reminders|todos|notes|tasks) (?:about|for|on|regarding))\b/.test(t);
  if (!show && !details && !ASKS.test(t) && !(plural && t.split(' ').length <= 10)) return null;
  // "Give me a reminder at 5 to call mom" and "get me a note that says …" ask for a new one.
  if (/^(?:give|get|bring)(?: me)?(?: up)? (?:a|an|some|one)? ?(?:new )?(?:reminder|alarm|note|task|todo)\b.*\b(?:to (?!do\b)[a-z]{2,}|that (?:says|i))\b/.test(t)) return null;
  const done = /^(?:did i|have i)(?: already)? (?:finish|complete|do|done|finished|completed|send|sent|call|called|pay|paid|buy|bought|book|booked)\b/.test(t), must = /^(?:do i (?:still )?(?:have|need) to|am i supposed to|should i still)\b/.test(t), time = /^when\b/.test(t), hour = hourIn(t), day = dayIn(t, now), missed = /\b(?:miss(?:ed)?|forgot|forget)\b/.test(t), next = /\bnext (?:reminder|appointment|meeting|thing|task|alarm)\b/.test(t);
  const rest = t.replace(/\b\d{1,2}(?:[:.]\d\d)? ?(?:a\.?m|p\.?m|o'? ?clock)\b\.?/g, ' ').replace(hour ? new RegExp(`\\b(?:at|around|by|for) (?:\\d{1,2}(?:[:.]\\d\\d)?|${NUMBERS.join('|')})(?: o'? ?clock| [ap]\\.?m)?\\b`, 'g') : /(?!)/g, ' ').replace(day ? new RegExp(`\\b(?:${WEEK.join('|')})\\b`, 'g') : /(?!)/g, ' ');
  const full = done ? rest.replace(/^(?:did|have) i(?: already)?/, '') : rest, meaning = (s: string) => tokens(s).filter((w) => !EMPTY.has(w) && !(show && show[0].split(' ').includes(w))), parts = full.split(/\s+(?:and|or|plus|as well as)\s+|, /).map(meaning).filter((p) => p.length), words = [...new Set(parts.flat())];
  // Practice alone is only a question when it is asked like one: "show me practice for interviews" wants to start.
  const plan = /\b(?:have|anything|planned|scheduled|happening|coming up|free|busy)\b|^what(?:'s| is) (?:at|on)\b/.test(t), talks = show !== null && /^tell me/.test(show[0]), mine = /^(?:what do i have|what have i got|do i have|have i got|did i (?:write|save|note|add)|is there|are there)\b.*\b(?:about|on|regarding|for|related)\b/.test(t);
  const event = (show !== null || details) && /\b(?:my|the|our)\b.*\b(?:meeting|stand-?up|call|appointment|interview|event|trip|deadline|exam|class|flight)\b/.test(t) && !talks;
  // "Did I pay the rent?" with nothing saved: saying so is better than letting a model guess.
  const sure = event || (done && words.length > 0 && !/^(?:did i|have i)(?: already)? (?:do|done)\b/.test(t)) || noun.some((s) => s !== 'practice') || (noun.length > 0 && words.length > 0 && /^(?:did i|have i|when|what did)/.test(t)) || (any && !talks && (show !== null || details || /\b(?:about|regarding|related|concerning|on|for|from)\b/.test(t) || Boolean(hour || day))) || (mine && words.length > 0) || (Boolean(hour || day) && !words.length && plan) || missed && /^(?:what|which|did i|any|have i)/.test(t) && !words.length;
  if (words.length > 9 || (!words.length && !sure && !next)) return null;
  // Without a word for where to look, it only counts when something is really found. "What is pricing" is not about a note.
  if (!sure && !show && !details && !must && !done && !time && !/^(?:what|which|do i|did i|have i|is there|are there)\b.*\b(?:my|the|our|i)\b/.test(t)) return null; if (!sure && /^what (?:should|can|could|would|shall)\b/.test(t)) return null;
  const all: Shelf[] = ['reminder', 'todo', 'note', 'document', 'practice', 'fact'], shelves = done || must ? (['todo', 'reminder'] as Shelf[]) : noun.length && !any ? noun : (hour || missed || next) && !noun.length ? (['reminder'] as Shelf[]) : all;
  return { shelves: [...new Set(shelves)], words, parts, label: words.length ? tokens(full).filter((w, i, l) => words.includes(w) || (['the', 'of', 'with', 'for', 'and', 'to'].includes(w) && i > 0 && words.includes(l[i - 1]!) && words.includes(l[i + 1]!))).join(' ') : '', hour, day, missed, next, sure, done };
}

interface Hit { shelf: Shelf; id: number; /** How it is said in a sentence. */ line: string; name: string; score: number; at?: number; todo?: Todo; reminder?: Reminder; note?: Note }
export interface Found { hits: Hit[]; /** Nothing had every word, so these are only close. */ close: boolean; /** The words fit, but the time does not. */ otherTime: boolean }
export interface Shelves { db: Db; reminders: { list(): Reminder[] }; notes: { todos(): Todo[]; notes(search?: string): Note[] }; memory: { list(): { id: number; fact: string }[] } }

const low = (s: string) => (/^[A-Z][a-z]/.test(s) && !/^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s), short = (s: string, n = 160) => { const t = s.trim().replace(/\s+/g, ' '); return t.length > n ? `${t.slice(0, n).replace(/\s\S*$/, '')}…` : t; };
/** The sentence of a longer text that has most of the words. */
const best = (text: string, words: string[]): string => { const all = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean); return short([...all].sort((a, b) => score(words, b) - score(words, a))[0] ?? ''); };
const ago = (at: number, now: number) => { const d = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `on ${new Date(at).toLocaleDateString('en-US', { weekday: 'long' })}` : `on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`; };

export function find(r: FindRequest, s: Shelves, now: number): Found {
  const on = (x: Shelf) => r.shelves.includes(x), all: Hit[] = [], rows = (sql: string) => s.db.prepare(sql).all() as Row[];
  if (on('reminder')) { const l = s.reminders.list(); for (const x of l) {
    // "Call mom (in 10 minutes)" is part of "Call mom", and not one more thing to hear about.
    if (l.some((y) => y !== x && x.message.startsWith(`${y.message} (in `)) || (r.missed && x.state !== 'due')) continue; all.push({ shelf: 'reminder', id: x.id, name: x.message, line: `${x.state === 'due' ? 'waiting for you since' : ''} ${low(describeTime(x.dueAt, now))}: ${low(x.message)}`.trim(), score: score(r.words, x.message), at: x.dueAt, reminder: x });
  } }
  if (on('todo') && !r.missed && !r.next && !(r.hour && !r.words.length)) for (const x of s.notes.todos()) if (r.words.length || !x.done) all.push({ shelf: 'todo', id: x.id, name: x.text, line: `“${x.text}”${x.done ? ', already done' : ''}`, score: score(r.words, x.text), todo: x });
  const timeless = !r.hour && !r.day && !r.missed && !r.next;
  if (on('note') && (timeless || r.words.length)) for (const x of s.notes.notes()) all.push({ shelf: 'note', id: x.id, name: x.title, line: r.words.length ? `“${x.title}”${x.text.trim() && x.text.trim() !== x.title ? `: ${best(x.text, r.words)}` : ''}` : `“${x.title}”`, score: score(r.words, `${x.title} ${x.text}`), note: x });
  if (on('document') && (r.words.length || !on('note'))) for (const x of rows('SELECT id, name, text FROM documents ORDER BY id DESC')) { const n = r.words.length ? score(r.words, `${x.name} ${x.text}`) : 0; all.push({ shelf: 'document', id: x.id, name: x.name, line: `“${x.name}”${n && r.words.length ? `: ${best(x.text, r.words)}` : ''}`, score: n }); }
  if (r.words.length && on('practice')) for (const x of rows('SELECT id, topic, started_at FROM sessions ORDER BY id DESC LIMIT 300')) all.push({ shelf: 'practice', id: x.id, name: x.topic, line: `“${x.topic}”, ${ago(x.started_at, now)}`, score: score(r.words, x.topic), at: x.started_at });
  if (r.words.length && on('fact')) for (const x of s.memory.list()) all.push({ shelf: 'fact', id: x.id, name: x.fact, line: x.fact.replace(/[.\s]+$/, ''), score: score(r.words, x.fact) });

  // A fixed time belongs to reminders. A note about the same thing is still worth showing.
  const fits = (h: Hit) => !h.reminder || ((!r.day || (h.at! >= r.day.from && h.at! < r.day.until)) && (!r.hour || atHour(h.reminder, r.hour)));
  if (!r.words.length) { let l = all.filter(fits); if (r.next) l = l.filter((h) => h.reminder?.state === 'scheduled').slice(0, 1); return { hits: l, close: false, otherTime: false }; }
  let hits = all.filter((h) => h.score === r.words.length), close = false;
  // "The dentist reminder and the invoice task" are two things, each found by its own words.
  if (!hits.length && r.parts.length > 1) { const each = r.parts.map((p) => all.filter((h) => score(p, h.shelf === 'note' || h.shelf === 'document' ? `${h.name} ${h.line}` : h.name) === p.length)); if (each.every((e) => e.length)) hits = [...new Set(each.flat())]; }
  if (!hits.length && r.sure) { const top = Math.max(0, ...all.map((h) => h.score)); if (top && top >= r.words.length / 2) { hits = all.filter((h) => h.score === top); close = true; } }
  const right = hits.filter(fits); return right.length || !hits.length ? { hits: right, close, otherTime: false } : { hits, close, otherTime: true };
}

const NAME: Record<Shelf, [string, string]> = { reminder: ['Reminder', 'Reminders'], todo: ['To-do', 'To-dos'], note: ['Note', 'Notes'], document: ['Document', 'Documents'], practice: ['Practice', 'Practice'], fact: ['You told me', 'You told me'] }, PLACES: Record<Shelf, string> = { reminder: 'reminder', todo: 'to-do', note: 'note', document: 'document', practice: 'practice', fact: 'fact' };
/** What was found, grouped by where it is, most useful first. */
export function tell(r: FindRequest, f: Found, now: number): string {
  const groups = r.shelves.map((s) => [s, f.hits.filter((h) => h.shelf === s)] as const).filter(([, l]) => l.length), when = r.day ? ` ${r.day.name}` : '', timed = r.hour ? ` at ${clock(r.hour)}` : '';
  if (r.done && !f.close) { const t = f.hits.find((h) => h.todo) ?? f.hits[0]!; return t.todo ? (t.todo.done ? `Yes! “${t.name}” is done.` : `Not yet. “${t.name}” is still on your list.`) : `It is still planned: ${t.line}.`; }
  const intro = f.close ? `I have nothing with exactly those words. The closest: ` : f.otherTime ? `Nothing${timed}${when} about that, but I found this: ` : '';
  const only = f.hits.length === 1 ? f.hits[0]! : null, up = (s: string) => s[0]!.toUpperCase() + s.slice(1); if (only && (r.words.length || r.hour || r.next)) { const l = only.line.replace(/[.\s]+$/, ''), it = { reminder: up(l), todo: only.todo?.done ? `“${only.name}” is done already` : `${up(l)} is on your list`, note: `Your note ${l}`, document: `In your document ${l}`, practice: `You practised ${l}`, fact: `You told me: ${low(l)}` }[only.shelf]; return `${intro || 'Here it is. '}${it}.`; }
  const lines = groups.map(([s, l]) => `${NAME[s][l.length > 1 ? 1 : 0]}: ${l.slice(0, 5).map((h) => h.line.replace(/[.\s]+$/, '')).join('; ')}${l.length > 5 ? `; and ${l.length - 5} more` : ''}.`);
  const empty = r.words.length || r.missed || r.next ? [] : r.shelves.filter((s) => ['reminder', 'todo', 'note', 'document'].includes(s) && !groups.some(([g]) => g === s) && !((r.hour || r.day) && s !== 'reminder')).map((s) => PLACES[s] + 's'); void now;
  return `${intro}${lines.join(' ')}${empty.length && r.shelves.length < 5 ? ` No ${empty.join(' and no ')}${when}.` : ''}`;
}
export function nothing(r: FindRequest): string {
  const where = r.shelves.length > 3 ? 'anything' : `a ${r.shelves.map((s) => PLACES[s]).join(' or ')}`, when = `${r.hour ? ` at ${clock(r.hour)}` : ''}${r.day ? ` ${r.day.name}` : ''}`;
  if (r.missed) return 'You missed nothing. All caught up!'; if (r.next) return 'Nothing is coming up. You are free!';
  return r.words.length ? `I looked everywhere, but I don’t have ${where} about ${r.label}${when}.` : r.shelves.length > 3 || (r.shelves.length === 1 && r.shelves[0] === 'reminder') ? `You have nothing${when || ' planned'}.` : `You have no ${r.shelves.map((s) => `${PLACES[s]}s`).join(' and no ')}${when}.`;
}

/** Saved things that belong to a message, as short facts for the model on this computer, so its answers fit the person's real plans. */
export function related(message: string, s: Shelves, now: number, most = 4): string[] {
  const words = [...new Set(tokens(message).filter((w) => w.length > 3 && !EMPTY.has(w)))]; if (!words.length) return []; const l: { n: number; f: string }[] = [];
  for (const x of s.reminders.list()) l.push({ n: score(words, x.message), f: `They have a reminder ${low(describeTime(x.dueAt, now))}: ${x.message}` }); for (const x of s.notes.todos()) if (!x.done) l.push({ n: score(words, x.text), f: `On their to-do list: ${x.text}` }); for (const x of s.notes.notes().slice(0, 200)) l.push({ n: score(words, x.title), f: `They have a note “${short(x.title, 60)}”: ${best(x.text, words)}` });
  return l.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, most).map((x) => x.f);
}
/** The time of day they usually choose for this kind of thing. Twice is a habit, once is chance. */
export function usualTime(message: string, db: Db): { h: number; m: number } | null {
  const words = tokens(message).filter((w) => !EMPTY.has(w)); if (!words.length) return null; const count = new Map<number, number>();
  for (const r of db.prepare('SELECT message, due_at FROM reminders ORDER BY id DESC LIMIT 400').all() as Row[]) if (!/\(in \d+ minutes\)$/.test(r.message) && score(words, r.message) === words.length) { const d = new Date(r.due_at), k = d.getHours() * 60 + d.getMinutes(); count.set(k, (count.get(k) ?? 0) + 1); }
  const [k, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [0, 0]; return n >= 2 ? { h: Math.floor(k / 60), m: k % 60 } : null;
}
