/**
 * Understands spoken or typed requests such as "remind me at two o'clock…" using rules only.
 * Why no AI: reminders must work offline, instantly, and never save a guessed time silently.
 */
import * as chrono from 'chrono-node';
import type { Repeat } from '../../shared/types.ts';

export type ParsedRequest =
  | { kind: 'reminder'; message: string; dueAt: number; repeat: Repeat; /** The day of the month a monthly one belongs to. */ monthDay?: number }
  | { kind: 'ask'; message: string; question: string; suggestion: number | null; repeat: Repeat; day: string }
  | { kind: 'todo'; text: string } | { kind: 'note'; text: string };

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'twenty-five': 25, fifty: 50, sixty: 60, ninety: 90 };
const WORD = 'twenty[- ]five|forty[- ]five|' + Object.keys(NUM).filter((w) => !w.includes('-')).sort((a, b) => b.length - a.length).join('|');
const value = (w: string) => NUM[w.toLowerCase().replace(' ', '-')] ?? Number(w);
const two = (n: number) => String(n).padStart(2, '0');

/** Rewrites spoken times as digits, only where the words clearly mean a time. */
export function spokenTimes(input: string): string {
  const H = `(${WORD}|\\d{1,2})`;
  const re = (s: string) => new RegExp(s, 'gi'), A = `(${WORD}|an?|\\d{1,3})`, amount = (w: string) => (/^an?$/i.test(w) ? 1 : value(w)), CLOCK = `(${WORD}|\\d{1,2})(?::(\\d{2}))?( ?[ap]m)?`;
  /** "10 minutes before 5" is 4:50. */
  const earlier = (n: string, unit: string, h: string, m: string | undefined, half: string | undefined) => { const at = (((value(h) % 12) * 60 + Number(m ?? 0) - amount(n) * (/^h/i.test(unit) ? 60 : 1)) % 720 + 720) % 720, flips = (value(h) % 12) * 60 + Number(m ?? 0) < amount(n) * (/^h/i.test(unit) ? 60 : 1); return `${Math.floor(at / 60) || 12}:${two(at % 60)}${half ? (flips ? (/a/i.test(half) ? ' pm' : ' am') : half) : ''}`; };
  return input.replace(/[’‘]/g, "'").replace(/\b([ap])\.\s?m\.?(?=\W|$)/gi, '$1m')
    .replace(re(`\\b${A} and a half hours?\\b`), (_m, h) => `${amount(h) * 60 + 30} minutes`).replace(re(`\\b${A} hours? and a half\\b`), (_m, h) => `${amount(h) * 60 + 30} minutes`)
    .replace(re(`\\b${A} (?:hours?|hrs?)(?:,? and|,)? ${A} (?:minutes?|mins?)\\b`), (_m, h, m) => `${amount(h) * 60 + amount(m)} minutes`).replace(/\b(\d{1,2}\.\d{1,2}) (?:hours?|hrs?)\b/gi, (_m, h) => `${Math.round(Number(h) * 60)} minutes`)
    .replace(re(`\\b${A} (minutes?|mins?|hours?) before ${CLOCK}(?![:\\d])\\b`), (_m, n, u, h, m, p) => `at ${earlier(n, u, h, m, p)}`)
    .replace(re(`\\b${A} (minutes?|mins?|hours?) before ((?:my |the |our |a )?[a-z][a-z' ]{1,50}?) at ${CLOCK}(?![:\\d])\\b`), (_m, n, u, what, h, m, p) => `at ${earlier(n, u, h, m, p)} about ${what}`)
    .replace(/\b(\d{1,2}(?::\d{2})?) ?ish\b/gi, '$1')
    .replace(/\b(at|by) ([01]?\d|2[0-3])([0-5]\d)(?= ?(?:hours|hrs|[ap]m)\b|[,.!?]|$| (?:to|about|for|and|on|every|today|tomorrow|that)\b)( ?(?:hours|hrs)\b)?/gi, '$1 $2:$3')
    .replace(re(`\\bhalf past ${H}\\b`), (_m, h) => `at ${value(h)}:30`)
    .replace(re(`\\b(?:a )?quarter past ${H}\\b`), (_m, h) => `at ${value(h)}:15`)
    .replace(re(`\\b(?:a )?quarter to ${H}\\b`), (_m, h) => `at ${value(h) === 1 ? 12 : value(h) - 1}:45`)
    .replace(re(`\\b${H} minutes? past ${H}\\b`), (_m, m, h) => `at ${value(h)}:${two(value(m))}`)
    .replace(re(`\\b${H} minutes? to ${H}\\b`), (_m, m, h) => `at ${value(h) === 1 ? 12 : value(h) - 1}:${two(60 - value(m))}`)
    .replace(re(`\\b${H}[ -](${WORD}|\\d{2})(?= ?(?:am|pm|o'?clock|in the (?:morning|afternoon|evening)))`), (_m, h, m) => `${value(h)}:${two(value(m))}`)
    .replace(re(`\\b(at|by|for|around) ${H}[ .](fifteen|thirty|forty[- ]five|\\d{2})\\b(?! ?(?:minutes?|hours?|days?|people|items))`), (_m, p, h, m) => `${p} ${value(h)}:${two(value(m))}`)
    .replace(re(`\\b${H} ?o'? ?clock\\b`), (_m, h) => `${value(h)}:00`)
    .replace(re(`\\b(${WORD})(?= ?(?:am|pm)\\b)`), (_m, h) => String(value(h)))
    .replace(re(`\\b(at|by) (${WORD})(?=[,.!?]|$| (?:today|tomorrow|tonight|on|to|for|in the|that|every|sharp|about)\\b)`), (_m, p, h) => `${p} ${value(h)}`)
    .replace(re(`\\b(${WORD})(?= (?:minutes?|mins?|hours?|hrs?|days?|weeks?)\\b)`), (_m, n) => String(value(n)))
    .replace(/\b(?:in )?half an hour\b/gi, 'in 30 minutes').replace(/\b(\d+) and a half hours?\b/gi, (_m, h) => `${+h * 60 + 30} minutes`).replace(/\ban hour and a half\b/gi, '90 minutes')
    .replace(/\ban hour\b/gi, '1 hour').replace(/\bin in\b/gi, 'in');
}

/** Anything that sounds like a time or a day. */
export const ANY_TIME = `\\b(?:\\d{1,2}(?::\\d\\d)?(?: ?[ap]m)?|noon|midnight|today|tonight|tomorrow|morning|afternoon|evening|(?:at|by|around) (?:${WORD}|half|quarter)|(?:${WORD}|half|quarter) (?:o'?clock|past|to|am|pm)|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|next (?:week|month)|every ?day|daily|weekly|january|february|march|april|june|july|august|september|october|november|december)\\b`;
/** What the note that belongs to a reminder says. */
export const noteText = (dueAt: number, repeat: Repeat): string => `Reminder for ${new Date(dueAt).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${{ none: '', daily: ', every day', weekdays: ', every weekday', weekly: ', every week', monthly: ', every month' }[repeat]}`;

const INTENT = /\b(remind(?:er|ers)?|alert me|nudge me|ping me|wake me|alarm|don'?t let me forget)\b/i;
const TODO = /^(?:please |can you |could you |hey quibbit,? |quibbit,? )*(?:add|put) (?:(.+?) (?:to|on|in) (?:my |the )?(?:to-?dos?(?: list)?|to do(?: list)?|(?:task |shopping |grocery )?list|tasks)|(?:a |an )?(?:new )?(?:to-?do|to do|task)(?: to| for|:|,)? (.+))[.!]?$/i;
const NOTE = /^(?:please |can you |could you |hey quibbit,? |quibbit,? )*(?:(?:take|make|write|add|save|create)(?: me)? (?:a |down a )?(?:quick )?note(?: down)?(?: that| saying| about| to| called| titled|:|,)?|note(?: down)?(?: that|:|,)?|write (?:this )?down(?: that|:|,)?) (.+)$/i;

/** Repeats it cannot keep. Saying so is better than a reminder that rings once. */
export const oddRepeat = (text: string): boolean => INTENT.test(text) && /\b(?:every|each) (?:(?:\d+|other|second|third|few|half|two|three|four|five|six|ten|fifteen|twenty|thirty|forty)(?: an)? )?(?:minutes?|mins?|hours?|hrs?)\b|\b(?:hourly|yearly|annually|biweekly|fortnightly)\b|\b(?:every|each) (?:year|(?:\d+|other|second|third|few|two|three|four) (?:days?|weeks?|months?|years?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?))\b/i.test(text);

function repeatOf(text: string): { repeat: Repeat; rest: string } {
  const rules: [RegExp, Repeat, string][] = [
    [/\b(?:every|each) (?:week ?day|working day)s?\b|\bon weekdays\b|\b(?:from )?monday (?:to|through|till|until) friday\b/i, 'weekdays', ''],
    [/\b(?:every ?day|each day|daily)\b/i, 'daily', ''], [/\bevery (morning|afternoon|evening|night)\b/i, 'daily', 'in the $1'],
    [/\b(?:every|each) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/i, 'weekly', 'on $1'], [/\b(?:of )?(?:every|each) month\b|\bmonthly\b/i, 'monthly', ''], [/\b(?:every week|weekly)\b/i, 'weekly', ''],
  ];
  for (const [re, repeat, into] of rules) if (re.test(text)) return { repeat, rest: text.replace(re, into) };
  return { repeat: 'none', rest: text };
}

function cleanMessage(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim().replace(/^["“”]([^"“”]+)["“”]$/, '$1').replace(/[,.]?(?: (?:and|so|please|can you|could you))* remind me(?: please)?$/i, '');
  const lead = /^(?:(?:hey|hi|hello|ok|okay|so|and|please|also|well|um|uh)\b,?|quibbit\b,?|basically\b|maybe\b|just\b|i (?:was|am|'m)(?: just)? (?:wondering|thinking|hoping) (?:if|that)? ?(?:you|we) (?:could|can|would)|(?:can|could|would|will) you(?: maybe| please| just)*(?: help me)?(?: to)?|(?:i (?:want|need|would like)|i'd like)(?: you)?(?: to)?|help me(?: to)?|(?:set|create|add|make|put|give me|schedule)(?: up)?(?: me)?(?: an?| the| my)? ?(?:new )?(?:reminder|alarm|alert)s?(?: for me)?|(?:an?|the) (?:reminder|alarm)|reminder|alarm|(?:to )?remind me|alert me|nudge me|ping me|wake me(?: up)?|don'?t let me forget|later\b|that|to\b|for\b|about\b|because\b|as\b|at\b|on\b|by\b|saying\b|[,.:;?!-])\s*/i;
  for (let before = ''; before !== s;) { before = s; s = s.replace(lead, ''); }
  s = s.replace(/^(?:i(?:'ve| have)(?: got)?(?: to)?|there(?:'s| is)|we have) (?=an?\b|my\b|the\b|to\b|\w)/i, '').replace(/^(?:an?|the) /i, '').replace(/^to /i, '');
  s = s.replace(/[\s,.!?;:-]+$/, '').replace(/\s+(?:at|on|by|for|in|to|please|around)$/i, '').replace(/\s+([,.])/g, '$1').replace(/^[\s,.;:-]+/, '');
  return s ? s[0]!.toUpperCase() + s.slice(1) : '';
}

/** "7 in the evening" → "7 pm". Chrono alone reads some of these an hour late. */
function partOfDay(text: string): string {
  const half = (p: string) => (/morning/i.test(p) ? 'am' : 'pm');
  return text.replace(/\bby (?=\d)/gi, 'at ')
    .replace(/\b(\d{1,2}(?::\d{2})?) (?:in the (morning|afternoon|evening)|at (night))\b/gi, (_m, t, a, b) => `${t} ${half(a ?? b)}`)
    .replace(/\bin the (morning|afternoon|evening|night),? at (\d{1,2}(?::\d{2})?)(?! ?[ap]m|:|\d)/gi, (_m, p, t) => `at ${t} ${half(p)}`)
    .replace(/\b(?:at )?(\d{1,2}(?::\d{2})?) tonight\b|\btonight at (\d{1,2}(?::\d{2})?)(?! ?[ap]m|:|\d)/gi, (_m, a, b) => `today at ${a ?? b} pm`);
}

const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export function describeTime(at: number, now = Date.now()): string {
  const day = new Date(at), today = new Date(now), tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
  const name = sameDay(day, today) ? 'Today' : sameDay(day, tomorrow) ? 'Tomorrow' : day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(day.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
  return `${name} at ${clock(at)}`;
}

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], FEAST: [RegExp, string][] = [[/\b(?:on )?christmas eve\b/i, 'December 24'], [/\b(?:on )?(?:christmas|xmas)(?: day)?\b(?! (?:gift|present|party|dinner|tree|card|shop|cake|lunch))/i, 'December 25'], [/\b(?:on )?new year'?s? eve\b/i, 'December 31'], [/\b(?:on )?new year'?s? day\b/i, 'January 1'], [/\b(?:on )?valentine'?s? day\b/i, 'February 14'], [/\b(?:on )?halloween\b(?! (?:party|costume))/i, 'October 31']];
/** "On the 30th" and "on Christmas" as dates that can be read. Without this, only the time would be kept, and it would ring today. */
function dates(text: string, now: number): string {
  let t = text; for (const [re, day] of FEAST) t = t.replace(re, `on ${day}`);
  return new RegExp(`\\b(?:${MONTHS.join('|')})\\b`, 'i').test(t) ? t : t.replace(/\b(on|by) the (\d{1,2})(?:st|nd|rd|th)\b(?! (?:floor|street|avenue|page|chapter|time|try|birthday|anniversary))/i, (m, w, n) => { const day = Number(n); if (day < 1 || day > 31) return m; const d = new Date(now); if (day < d.getDate()) d.setMonth(d.getMonth() + 1, 1); while (new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() < day) d.setMonth(d.getMonth() + 1, 1); return `${w} ${MONTHS[d.getMonth()]} ${day}`; });
}
/** Hours people normally mean when they do not say AM or PM. */
const likely = (d: Date) => d.getHours() >= 7 && d.getHours() < 22;

export function parseRequest(input: string, now = Date.now()): ParsedRequest | null {
  const text = input.trim().replace(/^(?:please )?i (?:need|have|want) to remember to /i, 'remind me to ')
    // Short and hurried: "remind 5pm gym", "set alarm 7", "remember to call dad at 9", "in 20 mins tell me to check the oven".
    .replace(/^(?:(?:pls|plz|please) )?remind (?=\d|at\b|in\b|on\b|to\b|about\b|tomorrow\b|today\b|tonight\b)/i, 'remind me ').replace(/\b(alarm|reminder) (?=\d{1,2}(?::\d\d)?(?: ?[ap]m)?\b(?! ?(?:min|hour|day|week)))/i, '$1 at ')
    .replace(/^(?:please )?remember to (?=.*(?:\d|\b(?:tomorrow|tonight|noon)\b))/i, 'remind me to ').replace(/^((?:in|after) .{2,20}?,? )(?:tell|notify) me (?=to\b|about\b|that\b)/i, '$1remind me ').replace(/^(?:please |can you )?(?:tell|notify) me ((?:in|after|at) \w+.*)$/i, 'remind me $1')
    // A timer is a reminder that says only that the time is up.
    .replace(/^(?:please |can you |could you )*(?:(?:set|start)(?: me)? )?(?:an? |the )?(?:([\w-]+[ -](?:and a half[ -])?(?:seconds?|minutes?|mins?|hours?)) timer|timer(?: for| of)? (?=\d|an? |one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|half)(.+?))(?: (?:for|to) (?!\d)(.+?))?[.! ]*$/i, (_m, a, b, what) => `remind me in ${(a ?? b).replace(/-/g, ' ')} to ${what ?? 'know the time is up'}`);
  if (text.length > 600) return null;
  if (!INTENT.test(text)) {
    const todo = TODO.exec(text); if (todo) { const t = cleanMessage((todo[1] ?? todo[2])!); return t ? { kind: 'todo', text: t } : null; }
    const note = NOTE.exec(text); return note ? { kind: 'note', text: note[1]!.trim() } : null;
  }
  // "Do you remember…", "how do reminders work?" are conversation, not requests.
  if (/^(?:how|what|why|when|who|do|did|does|is|are|which|show|list)\b/i.test(text)) return null;

  if (/^(?:i|we|he|she|they|my|it|there)\b(?!(?:'d| would)? (?:want|need|like)\b)/i.test(text) && !/\b(?:remind|alert|nudge|ping|wake) me\b|\blet me forget\b/i.test(text)) return null;

  const repeated = repeatOf(spokenTimes(text));
  const repeat = repeated.repeat; let rest = partOfDay(repeated.rest);
  // Chrono does not read "the 5th" alone as a date, so the day of the month is taken out here.
  const nth = repeat === 'monthly' ? /\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i.exec(rest) : null, last = repeat === 'monthly' && !nth ? /\b(?:on )?(?:the )?last day\b/i.exec(rest) : null, monthDay = last ? 31 : nth ? Math.max(1, Math.min(31, Number(nth[1]))) : 0;
  if (repeat === 'none') rest = dates(rest, now);
  if (nth ?? last) rest = rest.replace((nth ?? last)![0], ' ');
  const found = chrono.parse(rest, new Date(now), { forwardDate: true }).filter((r) => !/^(?:now|may|mar|march|sat|sun|second|(?:the|a|an|this|per) (?:day|week|month|year|weekend|hour|minute|second))$/i.test(r.text.trim()));
  const best = found.find((r) => r.start.isCertain('hour')) ?? found[0];
  let left = rest;
  // A second time stays in the words: "at 5 to tell her I arrive at 6".
  for (const r of found.filter((x) => x === best || !x.start.isCertain('hour')).sort((a, b) => b.index - a.index)) left = left.slice(0, r.index).replace(/\b(?:at|on|by|for|around|in)(?: the)?\s*$/i, '') + ' ' + left.slice(r.index + r.text.length);
  // A microphone often clips the first word: "…me set the reminder. I have a meeting." Only the second part matters.
  left = left.replace(/^\W*(?:\w+\W+){0,6}?(?:set|create|add|make|put)\b[^.?!]{0,16}\breminder\b[^.?!]{0,12}[.?!]\s*(?=\w)/i, '');
  const message = cleanMessage(left.replace(/^(.*?\b(?:remind me|alert me|nudge me|ping me)) (?:after|before|when|once|as soon as) .{2,40}? to /i, '$1 to ')).replace(/^Know the time is up$/, 'Your time is up') || (/\bwake me\b/i.test(text) ? 'Wake up' : /\balarm\b/i.test(text) ? 'Alarm' : 'Reminder');

  if (repeat === 'monthly') {
    const h = best?.start.isCertain('hour') ? best.start.get('hour')! : null, plain = h !== null && !best!.start.isCertain('meridiem') && h <= 12 && !/noon|midnight/i.test(best!.text);
    // Without AM or PM, the hour people are normally awake.
    const from = h === null ? null : { h: plain ? [h % 12, (h % 12) + 12].find((x) => x >= 7 && x < 22) ?? h : h, m: best!.start.get('minute') ?? 0 };
    const date = monthDay || (best && best.start.isCertain('day') ? best.start.date().getDate() : 0), first = (h: number, m: number) => { const d = new Date(now); d.setHours(h, m, 0, 0); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(date, last)); return d.getTime() > now ? d.getTime() : nextRepeat(d.getTime(), 'monthly', now, date); };
    if (!date) return { kind: 'ask', message, question: 'On which day of the month, and at what time? For example, “the 5th at 9 AM”.', suggestion: null, repeat, day: '' };
    if (!from) return { kind: 'ask', message, question: `What time on the ${ordinal(date)}?`, suggestion: first(9, 0), repeat, day: `the ${ordinal(date)}` };
    return { kind: 'reminder', message, dueAt: first(from.h, from.m), repeat, monthDay: date };
  }
  // "You remind me of my sister", "remind me what you said": talk, not a request.
  if (!best && repeat === 'none' && /\b(?:remind me|reminds? me) (?:of|what|how|why|who|where|which)\b/i.test(text)) return null;
  if (!best) return { kind: 'ask', message, question: 'What time should I remind you?', suggestion: null, repeat, day: '' };
  const day = found.filter((r) => !r.start.isCertain('hour')).map((r) => r.text).join(' ');
  if (!best.start.isCertain('hour') && !best.start.isCertain('minute')) {
    const vague = /morning|afternoon|evening|tonight|night|noon|midnight/i.test(best.text);
    if (!vague) {
      const nine = best.start.date(); nine.setHours(9, 0, 0, 0);
      return { kind: 'ask', message, question: `What time ${best.text.trim().toLowerCase()}?`, suggestion: nine.getTime() > now ? nine.getTime() : null, repeat, day: best.text };
    }
  }
  const at = best.start.date(); if (!best.start.isCertain('second')) at.setSeconds(0, 0);
  // "Tomorrow morning" without a time means nine, not six. The answer names the time, so it can be changed.
  if (/morning/i.test(best.text) && !best.start.isCertain('minute') && !/\d/.test(best.text)) at.setHours(9, 0, 0, 0);
  const midnight = /\bmidnight\b/i.test(best.text), named = midnight || /\bnoon\b/i.test(best.text); if (midnight && at.getTime() <= now) at.setDate(at.getDate() + 1);
  // Chrono may put the day in a separate result ("tomorrow … at 2"); combine the two.
  const other = found.find((r) => r !== best && !r.start.isCertain('hour') && (r.start.isCertain('day') || r.start.isCertain('weekday')));
  const dayKnown = best.start.isCertain('day') || best.start.isCertain('weekday') || Boolean(other);
  if (other) { const d = other.start.date(); at.setFullYear(d.getFullYear(), d.getMonth(), d.getDate()); }
  const relative = /\b(?:in|after)\s+(?:an?\s+|\d)|\bfrom now\b|\blater\b/i.test(best.text) || /^\d+\s*(?:min|hour|hr|sec)/i.test(best.text);
  const wake = /\bwake me\b|\balarm\b/i.test(text), spoken = `${best.text} ${other?.text ?? ''} ${rest}`;

  if (!relative && !named && best.start.isCertain('hour') && !best.start.isCertain('meridiem') && at.getHours() <= 12 && !/\b(?:[01]?\d|2[0-3]):\d{2}\b.*\b24\b/.test(spoken)) {
    const hour = at.getHours() % 12;
    const part = /\b(?:evening|tonight|night|afternoon)\b/i.test(spoken) || (hour >= 1 && /\b(?:dinner|lunch|supper|party|movie|concert|drinks)\b/i.test(spoken)) ? 'pm' : /\bmorning\b/i.test(spoken) || (wake && hour >= 4) ? 'am' : null;
    const base = new Date(dayKnown ? at : now);
    const options = [hour, hour + 12].map((h) => { const d = new Date(base); d.setHours(h, at.getMinutes(), 0, 0); return d; });
    const fits = part ? [options[part === 'am' ? 0 : 1]!] : options.filter(likely);
    // "Every day at 9" means the same nine whether it is said in the morning or the afternoon.
    if (repeat !== 'none' && fits.length > 1) fits.length = 1;
    const next = fits.find((d) => d.getTime() > now);
    if (next) return { kind: 'reminder', message, dueAt: workday(next.getTime(), repeat, now), repeat };
    const tomorrow = new Date(fits.at(-1) ?? options[1]!); if (part === null && options.filter(likely).length > 1) tomorrow.setTime(options.filter(likely)[0]!.getTime()); 
    tomorrow.setFullYear(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1);
    if (repeat !== 'none') return { kind: 'reminder', message, dueAt: nextRepeat(tomorrow.getTime() - 86_400_000, repeat, now), repeat };
    // Nobody sets an alarm for this morning in the afternoon.
    if (wake && !dayKnown) return { kind: 'reminder', message, dueAt: tomorrow.getTime(), repeat };
    return { kind: 'ask', message, question: `${clock(tomorrow.getTime())} has already passed today. Did you mean ${describeTime(tomorrow.getTime(), now).toLowerCase().replace(/am$|pm$/, (m) => m.toUpperCase())}?`, suggestion: tomorrow.getTime(), repeat, day };
  }
  // A stated time that already passed today, which Chrono quietly moved to tomorrow. "1 am" said at 10 pm is clear enough.
  const moved = !relative && !midnight && !dayKnown && !sameDay(at, new Date(now)) && at.getTime() - now > 12 * 3_600_000;
  if (at.getTime() <= now || (moved && repeat === 'none')) {
    if (repeat !== 'none') return { kind: 'reminder', message, dueAt: nextRepeat(at.getTime(), repeat, now), repeat };
    const later = new Date(at); later.setFullYear(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1);
    if (wake && !dayKnown) return { kind: 'reminder', message, dueAt: later.getTime(), repeat };
    return { kind: 'ask', message, question: `That time has already passed. Did you mean tomorrow at ${clock(later.getTime())}?`, suggestion: later.getTime(), repeat, day };
  }
  if (at.getTime() - now > 5 * 365 * 86_400_000) return { kind: 'ask', message, question: 'That is more than five years away. What time did you mean?', suggestion: null, repeat, day };
  return { kind: 'reminder', message, dueAt: workday(at.getTime(), repeat, now), repeat };
}

/** "Every weekday" said on a Saturday starts on Monday. */
const workday = (at: number, repeat: Repeat, now: number): number => (repeat === 'weekdays' && [0, 6].includes(new Date(at).getDay()) ? nextRepeat(at, repeat, now) : at);
/** Next occurrence after `now`, keeping the same wall-clock time across daylight-saving changes. `day` is the day of the month a monthly one belongs to. */
export function nextRepeat(from: number, repeat: Repeat, now: number, day = new Date(from).getDate()): number {
  const d = new Date(from);
  do {
    if (repeat === 'monthly') { d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else d.setDate(d.getDate() + (repeat === 'weekly' ? 7 : 1));
  } while (d.getTime() <= now || (repeat === 'weekdays' && [0, 6].includes(d.getDay())));
  return d.getTime();
}
