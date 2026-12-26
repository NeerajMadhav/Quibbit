/**
 * Finds several requests inside one sentence, such as "remind me at 5 to call mum and add milk to my list".
 * Only splits when at least two parts are clearly requests by themselves. Otherwise the sentence stays whole.
 */
import { parseRequest, spokenTimes, type ParsedRequest } from '../reminders/parse.ts';

const START = "(?:remind me|set (?:me )?(?:up )?(?:an?|the|another) (?:reminder|alarm)|wake me|(?:add|put) (?!me\\b)|(?:take|make|write|save|create) (?:me )?an?(?:other)? (?:quick )?(?:note|reminder|to-?do|task)|note (?:down|that)|write (?:this |that )?down)";
const CUT = new RegExp(`(?:\\s*[,.;!?]+\\s*|\\s+)(?:(?:and|then|also|plus|please|after that|oh)\\b[\\s,]*)*(?=${START})`, 'gi');

const MOST = 30;
export function severalRequests(text: string, now: number): ParsedRequest[] {
  // A long text is mostly not a request. Only sentences that begin like one count, so a pasted mail sets nothing by accident.
  if (text.length > 700) return text.split(/(?<=[.!?])\s+|\n+/).filter((s) => new RegExp(`^(?:(?:and|then|also|please|oh)[\\s,]+)*${START}`, 'i').test(s.trim())).map((s) => parseRequest(s.trim(), now)).filter((r): r is ParsedRequest => r !== null).flatMap(items).slice(0, MOST);
  const whole = parseRequest(text, now), parts = text.split(CUT).map((p) => p?.trim()).filter(Boolean), found = parts.length > 1 ? sameDay(parts).map((p) => parseRequest(p, now)) : [];
  const real = found.filter((r): r is ParsedRequest => r !== null); if (real.length > 1) return real.flatMap(items).slice(0, MOST);
  if (whole && (whole.kind === 'reminder' || whole.kind === 'ask')) { const many = timed(text, now); if (many.length > 1) return many.slice(0, MOST); }
  return whole ? items(whole) : [];
}
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day', MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)', DATE = `(?:${DAY}s?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|today|tomorrow)`, DAYS = new RegExp(`\\b(every |each |on |next |(?=today|tomorrow))(${DATE}(?:(?:,? and |, )(?:on )?${DATE})+)`, 'i');
const WHEN = new RegExp(`\\b(?:every ?day|daily|(?:every|each) (?:week ?day|month|morning|evening|${DAY})|(?:on |next |this )?${DAY}|the day after tomorrow|tomorrow|today|tonight)\\b`, 'i');
const OWN = /^(?:to\b|at\b|by\b|in \d|on\b|\d|tomorrow|tonight|today|next\b)/i, SPEAKS = /\b(?:i|he|she|they|we|it|who|which|that|is|are|starts?|begins?|until|till|before|after|from|between)\b/i;
/** "Wake me tomorrow at 6 and remind me to pack at 7" means tomorrow for both. */
function sameDay(parts: string[]): string[] { let day = ''; return parts.map((p) => { const own = WHEN.exec(p)?.[0]; if (own) { day = /every|daily|each/i.test(own) ? '' : own; return p; } return day && /\b(?:remind|wake) me\b/i.test(p) && !/\bin (?:\d|an?\b|half)/i.test(p) ? p.replace(/\b((?:remind|wake) me(?: up)?)\b/i, `$1 ${day}`) : p; }); }
/** One reminder with several times or days: "at 5 to call mum and at 6 to cook", "every Monday and Wednesday at 7". Each gets its own, so none is lost. */
function timed(text: string, now: number): ParsedRequest[] {
  const days = DAYS.exec(text) ?? (/\bevery weekend\b/i.test(text) ? Object.assign(['every weekend', 'every ', 'saturday and sunday'], { index: text.search(/\bevery weekend\b/i) }) : null);
  if (days) return days[2]!.split(/,? and |, /i).map((d) => parseRequest(`${text.slice(0, days.index)}${/^to/i.test(d) ? '' : days[1] || 'on '}${d.replace(/^on /i, '').replace(/days$/i, 'day')}${text.slice(days.index + days[0]!.length)}`, now)).filter((r): r is ParsedRequest => r !== null);
  const t = spokenTimes(text).replace(/\b(at \d{1,2}(?::\d{2})?(?: ?[ap]m)?)(,| and|, and) (?=\d{1,2}(?::\d{2})?(?: ?[ap]m\b| (?:to|about|for|every|today|tomorrow)\b|[.!]?$))/gi, '$1$2 at ');
  const has = (s: string) => { if (!/\d|noon|midnight/i.test(s)) return false; const r = parseRequest(`remind me ${s}`, now); return r?.kind === 'reminder' || (r?.kind === 'ask' && /passed/.test(r.question)); };
  const cut = t.replace(/^.*?\b(?:remind me|alert me|nudge me|ping me|wake me(?: up)?)\b/i, '').split(/\s*,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+|also\s+)?/i).map((s) => s.trim()).filter(Boolean), groups: string[] = []; let held = '';
  for (const s of cut) {
    const own = has(s) && (!groups.length || OWN.test(s) || (!SPEAKS.test(s) && s.split(/\b(?:at|by|in|on)\b/i)[0]!.trim().split(/\s+/).length <= 3));
    if (own) { groups.push(held ? `${held} and ${s}` : s); held = ''; } else if (groups.length) groups[groups.length - 1] += ` and ${s}`; else held = held ? `${held} and ${s}` : s;
  }
  if (groups.length < 2) return []; const day = WHEN.exec(groups[0]!)?.[0] ?? '';
  const all = groups.map((g, i) => parseRequest(`remind me ${i && day && !WHEN.test(g) ? `${day} ` : ''}${g}`, now)); if (all.some((r) => !r || (r.kind !== 'reminder' && r.kind !== 'ask'))) return [];
  // "At 8 and at 20:00 to take pills": the words belong to both. "Call mum at 5 and dad at 6" means calling both.
  const list = all as Extract<ParsedRequest, { message: string }>[], words = list.find((r) => r.message !== 'Reminder')?.message ?? 'Reminder', verb = /^(?:Call|Text|Email|Phone|Message|Meet|Pay|Visit|Ask) /.exec(list[0]!.message)?.[0];
  return list.map((r, i) => (r.message === 'Reminder' ? { ...r, message: words } : i && verb && !OWN.test(groups[i]!) && /^(?:mum|mom|dad|mother|father|grandma|grandpa|[A-Z][a-z]+)\s+(?:at|by|in|on)\b/.test(groups[i]!) ? { ...r, message: verb + (/^[a-z]/.test(groups[i]!) ? r.message[0]!.toLowerCase() + r.message.slice(1) : r.message) } : r));
}
/** "Add milk, eggs and bread" is three things. Without a comma it stays one, because "fish and chips" is one thing. */
function items(r: ParsedRequest): ParsedRequest[] {
  if (r.kind !== 'todo' || !r.text.includes(',')) return [r]; const list = r.text.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((t) => t.trim()).filter(Boolean);
  return list.length > 1 && list.every((t) => t.split(/\s+/).length <= 5) ? list.map((t) => ({ kind: 'todo', text: t[0]!.toUpperCase() + t.slice(1) })) : [r];
}
