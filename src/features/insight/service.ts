/**
 * Tells people what their own data shows: what they are good at, what holds them back, and one next step.
 * Rules and counting only, no AI: a small model would invent praise, and an insight is only useful when it is true.
 * Each line names the number behind it, and is left out when there is too little to go on.
 */
import { parsed, type Db, type Row } from '../../storage/database.ts';
import type { Feedback, Insight, Insights, SkillId } from '../../shared/types.ts';
import { time } from '../report/service.ts';

const midnight = (at: number, back = 0) => { const d = new Date(new Date(at).setHours(0, 0, 0, 0)); d.setDate(d.getDate() - back); return d.getTime(); };
const SKILL: Record<SkillId, { good: string; poor: string; how: string }> = {
  pace: { good: 'You speak at a comfortable pace', poor: 'Your pace is hard to follow', how: 'Take one breath after every sentence.' }, fillers: { good: 'You use few filler words', poor: 'Filler words like “um” and “like” slip in', how: 'Pause silently instead. A pause sounds confident.' },
  sentences: { good: 'Your sentences are clear', poor: 'Your sentences get long or break off', how: 'One idea, one sentence. Then stop.' }, wording: { good: 'You choose precise words', poor: 'Vague words like “thing” hide what you mean', how: 'Name the exact thing, number or person.' },
  fluency: { good: 'You speak fluently', poor: 'Restarts and repeats break your flow', how: 'Say the same answer twice. The second time flows.' }, structure: { good: 'You explain things in a clear order', poor: 'Your answers miss a clear start or end', how: 'Start with your point, give one example, then close.' },
};
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`, avg = (l: number[]) => l.reduce((n, x) => n + x, 0) / Math.max(1, l.length);
type Scored = Insight & { weight: number };

export class InsightService {
  private db: Db; constructor(db: Db) { this.db = db; }
  build(days: number, goal: number, now = Date.now()): Insights {
    const from = midnight(now, days - 1), rows = <T = Row>(sql: string, ...a: (string | number)[]) => this.db.prepare(sql).all(...a) as T[], act = rows<{ at: number; kind: string; title: string; detail: string }>('SELECT at, kind, title, detail FROM activity WHERE at>=? AND at<=?', from, now), n = (title: string) => act.filter((x) => x.title === title).length;
    const said = rows<{ at: number; text: string }>("SELECT at, text FROM messages WHERE role='user' AND at>=? AND at<=?", from, now), words = said.reduce((s, m) => s + m.text.split(/\s+/).filter(Boolean).length, 0), fixes = rows<{ said: string; better: string; n: number }>('SELECT said, better, COUNT(*) AS n FROM corrections WHERE at>=? AND at<=? GROUP BY lower(better) ORDER BY n DESC, MAX(at) DESC', from, now), slips = fixes.reduce((s, f) => s + f.n, 0);
    const tries = rows<{ at: number; seconds: number; feedback: string }>('SELECT at, seconds, feedback FROM attempts WHERE at>=? AND at<=? ORDER BY id', from, now), scores = new Map<SkillId, number[]>(); for (const t of tries) for (const [k, v] of Object.entries(parsed<Partial<Feedback>>(t.feedback, {}).scores ?? {})) if (typeof v === 'number') scores.set(k as SkillId, [...(scores.get(k as SkillId) ?? []), v]);
    const daily = Array.from({ length: Math.min(days, 30) }, (_, i) => { const at = midnight(now, Math.min(days, 30) - 1 - i), end = midnight(now, Math.min(days, 30) - 2 - i), on = <T extends { at: number }>(l: T[]) => l.filter((x) => x.at >= at && x.at < end); const a = on(act); return { day: at, chat: on(said).length, practice: on(tries).length + a.filter((x) => x.kind === 'lesson').length, care: a.filter((x) => x.kind === 'care').length, done: a.filter((x) => x.title === 'Finished a to-do' || x.title === 'Finished a reminder' || x.kind === 'focus').length }; });
    const active = new Set([...said, ...tries, ...act.filter((x) => x.kind !== 'memory' && x.kind !== 'document')].map((x) => midnight(x.at))).size, good: Scored[] = [], poor: Scored[] = [], next: Scored[] = [], add = (l: Scored[], weight: number, title: string, detail: string) => l.push({ weight, title, detail });

    for (const [k, l] of scores) {
      const s = SKILL[k], mean = Math.round(avg(l)), half = Math.floor(l.length / 2), up = l.length >= 4 ? Math.round(avg(l.slice(half)) - avg(l.slice(0, half))) : 0, base = `${mean} of 100 over ${many(l.length, 'answer')}`;
      if (up >= 6) add(good, 60 + up, `${s.good.replace(/^You(?:r)? /, (w) => w)}, and it is getting better`, `Up ${up} points. Now ${base}.`); else if (mean >= 72) add(good, mean - 20, s.good, `${base}.`); if (mean < 62) { add(poor, 100 - mean, s.poor, `${base}.`); add(next, 100 - mean, s.how, `For ${k === 'fillers' ? 'fewer fillers' : k}`); }
    }
    if (words >= 80) { const rate = (slips / words) * 100; if (rate < 1.2) add(good, 50, 'Your written and spoken English is mostly correct', `${many(slips, 'mistake')} noticed in ${words.toLocaleString('en-US')} words.`); else add(poor, 40 + rate * 3, 'Small grammar slips come up often', `${rate.toFixed(1)} in every 100 words you say.`); }
    const top = fixes[0]; if (top && top.n >= 2) { add(poor, 45 + top.n, `“${top.said}” comes up again and again`, `${many(top.n, 'time')}. Better: “${top.better}”.`); add(next, 58, `Use “${top.better}” in your next three sentences`, 'It is your most common slip'); }
    if (said.length >= 8) { const long = words / said.length, asks = said.filter((m) => /\?\s*$/.test(m.text)).length; if (long >= 9) add(good, 34, 'You speak in full sentences', `${Math.round(long)} words in a message on average.`); else if (long < 4.5) { add(poor, 30, 'Your messages are very short', `${long.toFixed(1)} words on average. Longer ones are better practice.`); add(next, 26, 'Add “because …” to what you tell me', 'One more half sentence each time'); } if (asks >= 6 && asks / said.length > 0.25) add(good, 24, 'You ask good questions', `${asks} so far. Curious people learn faster.`); }
    const made = n('Added a to-do'), finished = n('Finished a to-do'), kept = n('Finished a reminder'); if (finished >= 3 && finished >= made * 0.6) add(good, 44, 'You finish what you plan', `${finished} of ${many(Math.max(made, finished), 'to-do')} done.`); else if (made >= 4 && finished < made * 0.35) { add(poor, 42, 'Your list grows faster than it shrinks', `${many(made, 'to-do')} added, ${finished} finished.`); add(next, 40, 'Pick one to-do and give it a time', 'Say “remind me at 4 to …”'); }
    if (kept >= 3) add(good, 26, 'You act on your reminders', `${many(kept, 'reminder')} done.`);
    const water = n('Drank water'), moves = n('Moved around') + n('Took a break'), wet = water / Math.max(1, active); if (goal && water >= 3 && wet >= goal * 0.7) add(good, 32, 'You drink enough water', `${wet.toFixed(1)} glasses on days you were here.`); else if (goal && active >= 3 && water > 0 && wet < goal * 0.4) { add(poor, 28, 'You drink less than you planned', `${wet.toFixed(1)} of ${goal} glasses a day.`); add(next, 22, 'Put a full glass beside the keyboard', 'You drink what you see'); }
    if (moves >= active * 2 && moves >= 4) add(good, 28, 'You take real breaks', `${many(moves, 'break')} in ${many(active, 'day')}.`); else if (active >= 3 && moves < active * 0.5) { add(poor, 30, 'You sit for long stretches', `${many(moves, 'break')} in ${many(active, 'day')}.`); add(next, 24, 'Stand up during your next call', 'It counts as moving'); }
    const focus = act.filter((x) => x.kind === 'focus').reduce((s, x) => s + (parseInt(x.detail, 10) || 0), 0); if (focus >= 50) add(good, 36, 'You can focus', `${time(focus)} of focused work.`);
    if (active >= Math.max(4, days * 0.6)) add(good, 38, 'You keep coming back', `Here on ${active} of ${days} days. Little and often works best.`); const play = act.filter((x) => x.kind === 'play').length; if (play >= 2) add(good, 12, 'You make time to play', `We played ${many(play, 'time')}.`);
    if (!tries.length && said.length + act.length > 5) { add(poor, 26, 'You have not practised speaking yet', `None in the last ${days} days, so I can’t judge your voice.`); add(next, 34, 'Do one two-minute practice', 'It shows me your pace, fillers and structure'); }
    if (!next.length) add(next, 1, tries.length ? 'Raise your level by one in Progress' : 'Tell me about your day in three sentences', 'You are ready for a little more');

    const pick = (l: Scored[]): Insight[] => l.sort((a, b) => b.weight - a.weight).slice(0, 4).map(({ title, detail }) => ({ title, detail })), strengths = pick(good), improve = pick(poor), steps = pick(next).slice(0, 3), enough = said.length + tries.length * 3 + act.length >= 8;
    const run = this.streak(now), learned = (this.db.prepare('SELECT COUNT(*) AS n FROM reviews').get() as Row).n as number, hour = this.best([...tries, ...act.filter((x) => x.kind === 'focus' || x.title === 'Finished a to-do')]);
    const tiles: Insights['tiles'] = [{ label: 'Days in a row', text: String(run), note: run > 1 ? 'Keep it going' : 'It starts today' }, { label: 'Words you said to me', text: words.toLocaleString('en-US') }, ...(tries.length ? [{ label: 'Speaking practice', text: many(tries.length, 'answer'), note: time(Math.max(1, Math.round(tries.reduce((s, t) => s + t.seconds, 0) / 60))) }] : []), { label: 'Words and fixes learned', text: String(learned) }, ...(hour ? [{ label: 'You get most done', text: hour }] : [])];
    const low = (s: string) => `${s[0]!.toLowerCase()}${s.slice(1)}`, say = !enough ? 'I don’t know you well enough for that yet. Chat with me, practise once and finish a to-do or two, and I can tell you what I see.' : [strengths[0] ? `${strengths[0].title}. ${strengths[0].detail}` : 'You are here and you keep trying. That is the hardest part.', strengths[1] ? `Also, ${low(strengths[1].title)}.` : '', improve[0] ? `What would help most: ${low(improve[0].title)}. ${improve[0].detail}` : 'I found nothing that holds you back.', `Next step: ${low(steps[0]!.title)}.`].filter(Boolean).join(' ');
    return { days, enough, say, tiles, strengths: enough ? strengths : [], improve: enough ? improve : [], next: steps, daily };
  }
  /** Days in a row with a chat, a practice or something done. Today still counts as open, so a streak is not lost in the morning. */
  private streak(now: number): number {
    const on = (back: number) => Boolean(this.db.prepare("SELECT 1 FROM messages WHERE role='user' AND at>=?1 AND at<?2 UNION ALL SELECT 1 FROM activity WHERE kind IN ('practice','lesson','todo','care','focus','note','reflect','play') AND at>=?1 AND at<?2 LIMIT 1").get(midnight(now, back), midnight(now, back - 1))); let n = on(0) ? 1 : 0; for (let i = 1; i < 400 && on(i); i++) n++; return n;
  }
  /** The three hours in which most gets done, once there is enough to see it. */
  private best(l: { at: number }[]): string | null { if (l.length < 8) return null; const h = l.map((x) => new Date(x.at).getHours()); let most = 0, start = 0; for (let i = 0; i < 24; i++) { const n = h.filter((x) => (x - i + 24) % 24 < 3).length; if (n > most) { most = n; start = i; } } const t = (x: number) => new Date(2000, 0, 1, x % 24).toLocaleTimeString([], { hour: 'numeric' }); return most / h.length < 0.4 ? null : `${t(start)} to ${t(start + 3)}`; }
}
/** "What patterns do you see?", "what are my habits?", "what do I usually do?" */
export function patternRequest(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|ok|okay|so|and|please|can you|could you|tell me|show me) )+/, ''); if (t.split(' ').length > 12) return false;
  return /^(?:what|which|any|do you (?:see|notice|know)|have you (?:seen|noticed|found|learned)|did you (?:see|notice|find)|(?:find|see|show|list|understand)) ?(?:are |is )?(?:any |the |some )?(?:my )?(?:daily |usual )?(?:patterns?|habits?|routines?)(?: (?:do|did|have|can) you (?:see|seen|notice|noticed|find|found|learn|learned|know))?(?: (?:in|about|of|from) (?:me|my (?:days?|life|week|work|routine|reminders)|what i do))?$|^my (?:daily |usual )?(?:patterns?|habits?|routines?)$|^what do i (?:usually|normally|always|often) do(?: (?:every day|in a day|each day|at this time))?$|^what (?:have|did) you notice(?:d)?(?: about me)?$/.test(t);
}
/** "What am I good at", "give me some insights", "what are my pros and cons", "where can I improve". */
export function insightRequest(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.split(' ').length > 16 || /\b(?:remind|write|for (?:a|an|the|my) (?:job|interview|resume|cv)|of (?:react|remote|working|living))\b/.test(t)) return false;
  return /\bwhat (?:am i|i am|i'm) (?:good|bad|best|great|weak|strong) (?:at|in)\b|\b(?:my|me) (?:pros|cons|strengths|weaknesses|strong points|weak points)\b|\b(?:any|some|my|give|show|share|tell me)\b.*\binsights?\b|^insights?$|\bwhere (?:can|should|do) i (?:need to )?improve\b|\bwhat (?:should|can|do) i (?:need to )?(?:improve|work on)\b|\bwhat do you think (?:about me|of me)\b|\bhow (?:good|bad) (?:am i|is my (?:english|speaking))\b|\banaly[sz]e me\b/.test(t);
}
