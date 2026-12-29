/**
 * Asking about and changing what is already saved: "what are my reminders", "mark milk as done", "cancel the reminder about mum".
 * All rules. A language model must never answer these, because it would say "done" without doing anything.
 * Removing always asks first, and can be undone.
 */
import type { NoteService } from '../notes/service.ts';
import type { ReminderService } from '../reminders/service.ts';
import type { Reminder } from '../../shared/types.ts';
import { describeTime, parseRequest } from '../reminders/parse.ts';

export type Kind = 'reminder' | 'todo' | 'note';
export type ListRequest = { do: 'show'; what: Kind | 'all'; today: boolean; tomorrow?: boolean; /** A weekday by name. */ day?: string } | { do: 'clear' } | { do: 'has'; words: string } | { do: 'when'; words: string } | { do: 'find'; words: string } | { do: 'done'; words: string; sure: boolean } | { do: 'remove'; what: Kind; words: string; which: 'last' | 'next' | 'all' | ''; /** They did not say what kind of thing it is. */ loose?: true } | { do: 'move'; words: string; time: string; /** Exactly this one. */ id?: number } | { do: 'edit'; words: string; to: string; /** They said that it is a to-do. */ sure: boolean };
export interface Answer { say: string; options?: string[]; /** Runs after a clear yes. */ confirm?: { run: () => string; /** What to say after a no. */ no?: string }; changed?: ('reminders' | 'todos' | 'notes')[]; /** Its own sound and picture. */ sign?: 'tick' | 'moved' | 'gone' | 'todo' }

const NOUN = "(reminders?|alarms?|timers?|to-?dos?|to do(?:s| items?)?|tasks?|notes?)", LIST = "(?:(?:to-?do|to do|task|shopping|grocery) )?list";
const kindOf = (w: string): Kind => (/^(?:rem|al|tim)/.test(w) ? 'reminder' : /^n/.test(w) ? 'note' : 'todo');
const strip = (t: string) => t.trim().replace(/^["“”']+|["“”']+$/g, '').trim();

export function listRequest(text: string): ListRequest | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim().replace(/^(?:(?:can|could|would|will) you |please |hey |ok |okay |so |and |quibbit,? )+/, '').replace(/,? (?:please|for me|now)$/, ''); if (t.length > 160) return null; let m; const plain = text.replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim().replace(/^(?:(?:can|could|would|will) you |please |hey |ok |okay |so |and |quibbit,? )+/i, '').replace(/,? (?:please|for me|now)$/i, '');
  if ((m = /^(?:when|what time|what day)(?:'s| is| are| does) (?:my |the |our )(.{2,50}?)(?: (?:start|begin|leave|again))?$/.exec(t)) && !/\b(?:reminder|alarm)s?$/.test(m[1]!)) return { do: 'when', words: strip(m[1]!) };
  if (/^(?:my )?(?:(?:to-?do|shopping|grocery|task) )?(?:list|to-?dos)$/.test(t)) return { do: 'show', what: 'todo', today: false };
  if ((m = /^(?:did i (?:already )?(?:add|put|write down|save)|is|are|do i (?:already )?have|have i (?:added|got)) (?:the |my |a |an )?(.{2,60}?)(?: (?:already )?(?:to|on|in) (?:my |the )?(?:[\w-]+ )?list)?(?: (?:already|yet))?$/.exec(t)) && (/^(?:did i|have i added)/.test(t) || /\blist\b/.test(t))) return { do: 'has', words: strip(m[1]!) };
  // Everyday words for the same questions: "what meetings do I have on Friday", "am I free tomorrow", "clear the done ones".
  if ((m = /^(?:(?:what|which|any|how many|do i have(?: any| an?)?|have i got(?: any| an?)?)(?: \w+)? (?:meetings?|appointments?|events?|plans?|calls?|class(?:es)?|interviews?)(?: (?:do i have|are there|planned|coming up))*|am i (?:free|busy)|what(?:'s| is)(?: on| planned| happening)?|what do i have(?: planned| on)?|show me|do i have anything(?: planned| on)?)(?: (?:for|on))? ?(today|tomorrow|(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)?$/.exec(t)) && (m[1] || /meeting|appointment|event|plan|call|class|interview/.test(t))) return { do: 'show', what: 'reminder', today: m[1] === 'today', tomorrow: m[1] === 'tomorrow', ...(m[1]?.endsWith('sday') || /(?:mon|fri|satur|sun)day$/.test(m[1] ?? '') ? { day: m[1]!.replace(/^(?:this|next) /, '') } : {}) };
  if (/^how many (?:things?|tasks?|to-?dos?|items?)(?: (?:are|do i have))?(?: (?:left|still|there|on (?:my|the) list|to do))*$/.test(t) || /^(?:um+,? )?what(?: else)?(?:'s| is) (?:else )?left(?: (?:to do|on (?:my|the) list))?$/.test(t)) return { do: 'show', what: 'todo', today: false };
  if (/^(?:clear|remove|delete|clean up)(?: all)?(?: (?:the|my))? (?:done|finished|completed|ticked)(?: off)?(?: (?:ones?|items?|tasks?|things?|to-?dos?))?(?: (?:from|on|off) (?:my|the) .*list)?$/.test(t)) return { do: 'clear' };
  const today = /\btoday\b/.test(t), bare = t.replace(/ (?:for |set |left |coming up |due )?(?:today|tomorrow|this week|right now|set|left|coming up|do i have|are there)\b/g, '').trim();
  if ((m = new RegExp(`^(?:what(?:'s| is| are)?|which|show(?: me)?|list|read(?: out)?(?: me)?|tell me|see|check|do i have|have i got|are there|any|open)(?: (?:on|all|any|my|the|of|other|open|current|saved))* ${NOUN}(?: (?:do i have|are there))?$`).exec(bare))) return { do: 'show', what: kindOf(m[1]!), today };
  if (new RegExp(`^(?:(?:what(?:'s| is)?|show(?: me)?|read(?: out)?(?: me)?|tell me|check|open)(?: (?:on|in))? (?:my|the) ${LIST}|what(?:'s| is) (?:on|in) (?:my|the) ${LIST})$`).test(bare) || /^what (?:do i|should i|must i) (?:have|need)?(?: ?to)? ?do$/.test(bare)) return { do: 'show', what: 'todo', today };
  if (/^(?:what(?:'s| is)(?: on| planned| happening| coming up)?|what do i have|do i have anything)(?: planned| on)?(?: for)? tomorrow$/.test(t)) return { do: 'show', what: 'reminder', today: false, tomorrow: true };
  if (/^(?:what time|when)(?:'s| is| are) (?:my|the|that) (?:next )?(?:reminder|alarm)s?$/.test(t)) return { do: 'show', what: 'reminder', today: false };
  if (/^did i (?:miss|forget) (?:anything|something)(?: today)?$/.test(t)) return { do: 'show', what: 'all', today: false };
  if (/^what(?:'s| is) (?:coming up|next|planned|on my (?:schedule|calendar|agenda|plate))(?: (?:for )?(?:me|today))?$|^what do i have (?:planned )?(?:for )?today$|^(?:do i have|have i got) anything (?:planned|coming up|to do)?(?: ?(?:for )?today)?$/.test(t)) return { do: 'show', what: 'all', today };
  if ((m = /^(?:find|search(?: for)?|show(?: me)?|open|read(?: me)?|where(?:'s| is)|what(?:'s| is| does| was)(?: in| on)?|look for)(?: (?:my|the|a|that))? ?(?:notes? (?:about|on|for|with|of|called|named|say(?:s|ing)?(?: about)?) (.+?)(?: say)?|(.{2,40}?) notes?)$/.exec(t)) && !/^(?:last|latest|newest|all|my|the|any|new)$/.test((m[1] ?? m[2])!)) return { do: 'find', words: strip((m[1] ?? m[2])!) };
  if ((m = /^(?:mark|set|tick|check) (.+?) (?:as |off as )?(?:done|finished|complete|completed|off)$/.exec(t) ?? /^(?:check|tick|cross) off (.+)$/.exec(t))) return { do: 'done', words: thing(m[1]!), sure: true };
  if ((m = /^(?:i(?:'ve| have)? |i'm )?(?:just |already )?(?:finished|completed|done with|did(?! (?:i|you|we|he|she|they)\b.*\b(?:finish|send|call|pay|buy|do|practi[cs]e|book|complete)\b)|bought|booked|called|paid|sent|cleaned|fixed|submitted|ordered|washed|packed|printed|emailed|returned|picked up) (.{2,80})$/.exec(t))) return { do: 'done', words: thing(m[1]!), sure: false };
  if ((m = /^(?:change|move|reschedule|postpone|push|shift|update) (?:my |the |that )?(.*?) ?\b(?:reminder|alarm)\b(?: (?:about|for|to) (.+?))? (?:to|till|until) (.+)$/.exec(t))) return { do: 'move', words: `${m[1] ?? ''} ${m[2] ?? ''}`.trim(), time: m[3]! };
  // "Change milk to curd", "update the to-do milk to oat milk", "replace milk with curd in my list". The new words keep their capitals.
  if ((m = /^(?:change|rename|edit|update|replace|correct|swap)\s+(?:my |the )?(?:(to-?do|task|item)\s+(?:about |called |named )?)?(.{2,80}?)(?:\s+(?:to-?do|task|item))?\s+(?:to|with|into|for|as)\s+(.{2,200}?)(?:\s+(?:in|on|from) (?:my |the )?(?:[\w-]+ )?list)?$/i.exec(plain)) && !/\b(?:reminder|alarm|volume|voice|look|size|mode|theme|name)\b/i.test(m[2]!)) return { do: 'edit', words: strip(m[2]!), to: strip(m[3]!), sure: Boolean(m[1]) || /\blist$/i.test(plain) };
  const del = '(?:delete|remove|cancel|clear|erase|drop|get rid of|turn off|take)';
  if ((m = new RegExp(`^${del} (.+?) (?:from|off) (?:my |the )?${LIST}$`).exec(t))) return { do: 'remove', what: 'todo', words: strip(m[1]!.replace(/^(?:the|my) /, '')), which: '' };
  if (new RegExp(`^${del} (?:all |everything (?:on|from|in) )?(?:of )?(?:my |the )?(?:whole )?${LIST}$`).test(t)) return { do: 'remove', what: 'todo', words: '', which: 'all' };
  if ((m = new RegExp(`^${del} (?:(all|every|everything|both)(?: of)? ?)?(?:my |the |that |this |a )*(?:(last|latest|newest|next|first) )?(.*?) ?\\b${NOUN}\\b(?: (?:about|for|to|called|named|saying|that says|i (?:just )?set)(?: (.+))?)?$`).exec(t))) { const words = strip(`${m[3] ?? ''} ${m[5] ?? ''}`); return { do: 'remove', what: kindOf(m[4]!), words, which: m[1] || (!words && !m[2] && /s$/.test(m[4]!)) ? 'all' : m[2] ? (/next|first/.test(m[2]) ? 'next' : 'last') : '' }; }
  // "Remove gym": only when something with those words is there. See answerList.
  if ((m = /^(?:delete|remove|cancel|cross out) (?:the |my )?(.{2,60})$/.exec(t)) && !/^(?:it|that|this|them|everything|all)\b/.test(m[1]!)) return { do: 'remove', what: 'todo', words: strip(m[1]!.replace(/ ones?$/, '')), which: '', loose: true };
  return null;
}
const thing = (s: string) => strip(s.replace(/\b(?:the|my|a|an)\b ?/g, '').replace(/ ?\b(?:task|to-?do|reminder|item)s?\b/g, ''));

const SMALL = new Set('a an the my to of for and or with about at on in is it i me you your that this o clock'.split(' ')), tokens = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !SMALL.has(w)), root = (w: string) => w.replace(/(?:ing|ed|es|s)$/, (e) => (w.length - e.length >= 3 ? '' : e));
/** Exactly the same words win. Otherwise every word asked for must be there. */
function matching<T>(list: T[], words: string, name: (x: T) => string): T[] {
  const want = tokens(words).map(root); if (!want.length) return []; const same = list.filter((x) => tokens(name(x)).map(root).join(' ') === want.join(' ')); if (same.length) return same.slice(0, 1);
  return list.filter((x) => { const has = new Set(tokens(name(x)).map(root)); return want.every((w) => has.has(w)); });
}
const low = (s: string) => (/^[A-Z][a-z]/.test(s) && !/^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s), MOST = 5;
const several = (l: string[], more: number) => `${l.join('; ')}${more > 0 ? `; and ${more} more, all under Notes` : ''}`;
const EVERY: Record<Reminder['repeat'], string> = { none: '', daily: ', every day', weekdays: ', every weekday', weekly: ', every week', monthly: ', every month' };

export function answerList(r: ListRequest, d: { notes: NoteService; reminders: ReminderService }, now: number): Answer | null {
  const { notes, reminders } = d, end = new Date(now).setHours(24, 0, 0, 0), open = () => notes.todos().filter((t) => !t.done);
  if (r.do === 'clear') { const gone = notes.todos().filter((t) => t.done); if (!gone.length) return { say: 'Nothing on your list is ticked off yet.' }; notes.together(`${gone.length} finished ${gone.length === 1 ? 'thing' : 'things'} restored`, () => gone.forEach((t) => notes.deleteTodo(t.id))); return { say: `Cleared ${gone.length} finished ${gone.length === 1 ? 'thing' : 'things'}. ${open().length ? `${open().length} left to do.` : 'Your list is empty now.'}`, changed: ['todos'], sign: 'gone' }; }
  if (r.do === 'edit') {
    const hit = matching(open(), r.words, (x) => x.text); if (!hit.length) return r.sure ? { say: `I can’t find “${r.words}” on your list. Say “add ${r.to}” to put it there.` } : null; if (hit.length > 1) return { say: 'Which one do you mean?', options: hit.slice(0, 4).map((x) => `Change the to-do ${x.text} to ${r.to}`) };
    // "Buy milk", changed to "curd", is still something to buy.
    const old = hit[0]!.text, verb = /^(Buy|Get|Order) /.exec(old)?.[1], to = verb && !/\s/.test(r.to) && !new RegExp(`\\b${verb}\\b`, 'i').test(r.words) ? `${verb} ${low(r.to)}` : r.to[0]!.toUpperCase() + r.to.slice(1), id = hit[0]!.id;
    notes.editTodo(id, to); notes.remember('To-do changed back', () => notes.editTodo(id, old)); return { say: `Updated: “${old}” is now “${to}”.`, changed: ['todos'], sign: 'tick' };
  }
  if (r.do === 'when') { const at = byWords(reminders.list(), r.words, now); return at.length ? { say: `${at.slice(0, 3).map((x) => `${describeTime(x.dueAt, now)}${EVERY[x.repeat]}: ${low(x.message)}`).join('. ')}.` } : null; }
  if (r.do === 'has') { const hit = matching(notes.todos(), r.words, (x) => x.text), at = hit.length ? [] : byWords(reminders.list(), r.words, now); return { say: hit.length ? `Yes, “${hit[0]!.text}” is on your list${hit[0]!.done ? ', and it is done' : ''}.` : at.length ? `Yes, as a reminder: ${low(describeTime(at[0]!.dueAt, now))}, ${low(at[0]!.message)}.` : `No, I don’t see “${r.words}” there. Say “add ${r.words}”, and I’ll put it on your list.` }; }
  if (r.do === 'show') {
    // A nudge is part of what it belongs to, so it is not read out as one more thing.
    const every = reminders.list(), soon = every.filter((x) => !every.some((y) => y !== x && x.message.startsWith(`${y.message} (in `))).filter((x) => r.day ? x.dueAt > now && x.dueAt < now + 7 * 86_400_000 && new Date(x.dueAt).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() === r.day : r.tomorrow ? x.dueAt >= end && x.dueAt < end + 86_400_000 : !r.today || x.dueAt < end), todo = open(), said: string[] = [];
    if (r.what === 'reminder' || r.what === 'all') said.push(soon.length ? `${soon.length === 1 ? 'You have one reminder' : `You have ${soon.length} reminders`}${r.today ? ' today' : r.tomorrow ? ' tomorrow' : ''}: ${several(soon.slice(0, MOST).map((x) => `${x.state === 'due' ? 'due now' : `${low(describeTime(x.dueAt, now))}${EVERY[x.repeat]}`}, ${low(x.message)}`), soon.length - MOST)}.` : `You have no reminders${r.today ? ' today' : r.tomorrow ? ' for tomorrow' : r.day ? ` for ${r.day[0]!.toUpperCase()}${r.day.slice(1)}` : ' set'}.`);
    if (r.what === 'todo' || r.what === 'all') said.push(todo.length ? `On your list: ${several(todo.slice(0, MOST).map((x) => low(x.text)), todo.length - MOST)}.` : 'Your to-do list is empty.');
    if (r.what === 'note') { const n = notes.notes(); said.push(n.length ? `Your newest notes: ${several(n.slice(0, MOST).map((x) => `“${x.title}”`), n.length - MOST)}.` : 'You have no notes yet.'); }
    return { say: said.join(' ') };
  }
  if (r.do === 'find') { const n = matching(notes.notes(), r.words, (x) => `${x.title} ${x.text}`); return { say: !n.length ? `I can’t find a note about “${r.words}”.` : n.length === 1 ? `Here it is: “${n[0]!.text.trim() ? n[0]!.text.trim().slice(0, 300) : n[0]!.title}”` : `I found ${n.length} notes: ${several(n.slice(0, MOST).map((x) => `“${x.title}”`), n.length - MOST)}.` }; }
  if (r.do === 'done') {
    // "Bought milk and eggs": each of them is ticked off, when each is on the list.
    const parts = r.words.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean), each = parts.length > 1 && !matching(open(), r.words, (x) => x.text).length ? parts.map((p) => matching(open(), p, (x) => x.text)) : [];
    if (each.length && each.every((h) => h.length === 1)) { const all = [...new Map(each.map((h) => [h[0]!.id, h[0]!])).values()], flip = (done: boolean) => all.forEach((t) => { const now = notes.todos().find((x) => x.id === t.id); if (now && now.done !== done) notes.toggleTodo(t.id); }); flip(true); notes.remember('Back on your list', () => flip(false)); return { say: `Well done! I ticked off ${all.map((t) => `“${t.text}”`).join(' and ')}.`, changed: ['todos'], sign: 'tick' }; }
    const hit = matching(open(), r.words, (x) => x.text), due = reminders.list().filter((x) => x.state === 'due'), rung = matching(due, r.words, (x) => x.message);
    // "I finished the eggs" is only half of "Buy eggs and bread", so the rest must not disappear with it.
    if (hit.length === 1 && / and /i.test(hit[0]!.text)) { const said = new Set(tokens(r.words)); if (hit[0]!.text.split(/ and /i).some((half) => !tokens(half).some((w) => said.has(w)))) return { say: `“${hit[0]!.text}” is one thing on your list. Is all of it done?`, options: [`Mark ${hit[0]!.text} as done`, 'Not yet'] }; }
    if (hit.length === 1) { const t = hit[0]!; notes.toggleTodo(t.id); notes.remember('Back on your list', () => { if (notes.todos().find((x) => x.id === t.id)?.done) notes.toggleTodo(t.id); }); return { say: `Well done! I ticked off “${t.text}”.`, changed: ['todos'], sign: 'tick' }; }
    if (hit.length > 1) return { say: 'Which one did you finish?', options: hit.slice(0, 4).map((x) => `Mark ${x.text} as done`) };
    if (rung.length === 1) { reminders.act(rung[0]!.id, 'done'); return { say: `Done with “${rung[0]!.message}”.`, changed: ['reminders'], sign: 'tick' }; }
    return r.sure ? { say: `I can’t find “${r.words}” on your list.` } : null;
  }
  if (r.do === 'move') {
    const all = reminders.list(), hit = r.id ? all.filter((x) => x.id === r.id) : tokens(r.words).length ? byWords(all, r.words, now) : all.length === 1 ? all : []; if (!all.length) return { say: 'You have no reminders to change.' };
    if (hit.length !== 1) return { say: hit.length || !tokens(r.words).length ? 'Which reminder shall I change?' : `I can’t find a reminder about “${r.words}”.`, options: (hit.length ? hit : all).slice(0, 4).map((x) => `Change the reminder about ${x.message} to ${r.time}`) };
    const it = hit[0]!, day = new Date(it.dueAt).toDateString() !== new Date(now).toDateString() && !/\b(?:today|tomorrow|tonight|in \d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}(?:st|nd|rd|th)|january|february|april|june|july|august|september|october|november|december)\b/.test(r.time);
    const when = parseRequest(`remind me ${/^(?:in|at|on|today|tomorrow|tonight|next|this|the)\b/.test(r.time) || /^[a-z]+day\b/.test(r.time) ? r.time : `at ${r.time}`} to go`, now), at = when?.kind === 'reminder' ? when.dueAt : null; if (at === null) return { say: 'Which time shall I change it to? Say it like “change the reminder to 6 PM”.' };
    // "Change it to 6" keeps the day it already has.
    // And "to 7" keeps the half of the day it has: 6 PM becomes 7 PM, also when it is asked at night.
    let time = at; if (/^(?:at )?\d{1,2}(?::\d\d)?(?: o'?clock)?$/.test(r.time.trim())) { const d = new Date(at); d.setHours(d.getHours() % 12 + (new Date(it.dueAt).getHours() >= 12 ? 12 : 0)); if (Number(/\d+/.exec(r.time)![0]) <= 12 && (day || d.getTime() > now)) time = d.getTime(); }
    let to = time; if (day) { const a = new Date(it.dueAt), b = new Date(time); a.setHours(b.getHours(), b.getMinutes(), 0, 0); if (a.getTime() > now) to = a.getTime(); }
    reminders.save({ id: it.id, message: it.message, dueAt: to, repeat: it.repeat, noteId: it.noteId }); const nudge = reminders.nudgeOf(it), sooner = nudge && nudge.dueAt + (to - it.dueAt); if (nudge) { if (sooner! > now) reminders.save({ id: nudge.id, message: nudge.message, dueAt: sooner!, repeat: nudge.repeat, noteId: nudge.noteId }); else reminders.act(nudge.id, 'cancel'); } notes.remember('Reminder changed back', () => { reminders.restore(it); if (nudge) reminders.restore(nudge); }); return { say: `Changed: ${low(describeTime(to, now))}${EVERY[it.repeat]}, ${low(it.message)}.`, changed: ['reminders', 'notes'], sign: 'moved' };
  }
  if (r.do === 'remove' && r.loose) { const kind = matching(open(), r.words, (x) => x.text).length ? 'todo' : byWords(reminders.list(), r.words, now).length ? 'reminder' : matching(notes.notes(), r.words, (x) => x.title).length ? 'note' : null; return kind && answerList({ do: 'remove', what: kind, words: r.words, which: '' }, d, now); }
  const word = { reminder: 'reminder', todo: 'to-do', note: 'note' }[r.what], all: { id: number; name: string; at?: number }[] = r.what === 'reminder' ? reminders.list().map((x) => ({ id: x.id, name: x.message, at: x.dueAt })) : r.what === 'todo' ? open().map((x) => ({ id: x.id, name: x.text })) : notes.notes().map((x) => ({ id: x.id, name: x.title }));
  if (!all.length) return { say: `You have no ${word}s.` };
  const hit = r.which === 'all' && !r.words ? all : r.which === 'last' ? [r.what === 'note' ? all[0]! : all.reduce((a, b) => (b.id > a.id ? b : a))] : r.which === 'next' ? [all[0]!] : r.words ? (r.what === 'reminder' ? byWords(reminders.list(), r.words, now).map((x) => ({ id: x.id, name: x.message, at: x.dueAt })) : matching(all, r.words, (x) => x.name)) : all.length === 1 ? all : [];
  if (!hit.length && r.words) return { say: `I can’t find a ${word} about “${r.words}”.` };
  if (!hit.length || (hit.length > 1 && r.which !== 'all')) return { say: `Which ${word} shall I remove?`, options: (hit.length ? hit : all).slice(0, 4).map((x) => `Delete the ${word} about ${x.name}`) };
  const one = hit.length === 1 ? hit[0]! : null, what = one ? `the ${word} “${one.name}”${one.at ? `, ${low(describeTime(one.at, now))}` : ''}` : `all ${hit.length} ${word}s`;
  return { say: `Shall I remove ${what}?`, options: [one ? 'Yes, remove it' : 'Yes, remove them', 'No, keep it'], confirm: { run: () => { notes.together(`${one ? word[0]!.toUpperCase() + word.slice(1) : `${hit.length} ${word}s`} restored`, () => { for (const x of hit) if (r.what === 'todo') notes.deleteTodo(x.id); else if (r.what === 'note') notes.deleteNote(x.id); else { const was = reminders.get(x.id), nudge = reminders.nudgeOf(was); for (const y of [was, ...(nudge && !hit.some((h) => h.id === nudge.id) ? [nudge] : [])]) { reminders.act(y.id, 'cancel'); notes.remember('', () => reminders.restore(y)); } } }); return one ? `Removed “${one.name}”. Say “undo” if you want it back.` : `Removed ${hit.length} ${word}s. Say “undo” if you want them back.`; } }, changed: r.what === 'reminder' ? ['reminders', 'notes'] : [r.what === 'todo' ? 'todos' : 'notes'], sign: 'gone' };
}
/** By what it says, or by its time: "the 5 pm reminder". */
export function byWords(all: Reminder[], words: string, now: number): Reminder[] {
  // A nudge has the same words as what it belongs to, and is not a choice of its own.
  const list = all.filter((x) => !all.some((y) => y !== x && x.message.startsWith(`${y.message} (in `))), hit = matching(list, words, (x) => x.message); if (hit.length || !/\d|noon|midnight/.test(words)) return hit;
  const p = parseRequest(`remind me at ${words.replace(/^at /, '')} to go`, now), at = p?.kind === 'reminder' ? p.dueAt : p?.kind === 'ask' ? p.suggestion : null; if (!at) return []; const clock = (n: number) => new Date(n).getHours() * 60 + new Date(n).getMinutes(); return list.filter((x) => clock(x.dueAt) === clock(at));
}
