/**
 * Learns from what the person does, not from what they say: when they usually focus or practise, and which suggestions they like.
 * Nothing has to be set up. Everything is counted from their own history, can be seen in Settings, and starts from zero when removed.
 */
import type { Db, Row } from '../../storage/database.ts';
import type { Habit } from '../../shared/types.ts';

const DAY = 86_400_000;
/** Look back this far, and speak of a habit only after this many different days. `SHARE` of the times must fall into `SPAN` hours. */
const WINDOW = 28, DAYS = 4, SHARE = 0.6, SPAN = 3, SURE = 4;
/** What each entry in the history says about a person. A new kind of activity needs one line here. */
const ROUTINES: Record<string, string> = { 'Focus session': 'focus', Practised: 'practise English', 'Finished a to-do': 'finish your to-dos', 'Looked back on the day': 'look back on your day', 'Took a calm moment': 'take a calm moment', 'Wrote a note': 'write notes' };
const DAILY: Record<string, (n: number) => string> = { 'Drank water': (n) => `You usually drink ${n} ${n === 1 ? 'glass' : 'glasses'} of water a day`, 'Moved around': (n) => `You usually take ${n} ${n === 1 ? 'break' : 'breaks'} a day` };
/** Suggestions it can make, in words for the list in Settings. */
export const OFFERS = { reminders: 'hearing what is coming up', todos: 'hearing what is on your list', review: 'a quick check of what you learned', repeat: 'making something you set often repeat by itself', routine: 'doing things at your usual time', reflect: 'looking back on your day', chat: 'a short chat', quiz: 'a quick game', word: 'a new word' } as const;
export type Offer = keyof typeof OFFERS;
/** Something they set again and again by hand, with the words that would make it come by itself. */
export interface Again { key: string; text: string; say: string; what: string }
/** What starts a routine at its usual time. */
export interface Routine { text: string; label: string; say: string }
const START: Record<string, { label: string; say: string; ask: string }> = { 'Focus session': { label: 'Focus', say: 'focus', ask: 'You usually focus around now. Shall we start?' }, Practised: { label: 'Practise', say: 'practice', ask: 'This is your usual time to practise English. Shall we?' }, 'Took a calm moment': { label: 'Breathe', say: 'Breathe with me', ask: 'You often take a calm moment around now. Shall we breathe together?' } };
/** Three times on different days, within half an hour of the same time. Less than that is chance. */
const TIMES = 3, NEAR = 30, BACK = 45, SAME = 0.75;
const theDay = (d: number) => new Date(2023, 0, 1 + d).toLocaleDateString('en-US', { weekday: 'long' });
const clock = (hour: number) => new Date(2000, 0, 1, hour).toLocaleTimeString([], { hour: 'numeric' });

export class HabitService {
  private db: Db; constructor(db: Db) { this.db = db; }
  /** It suggested something. `took` counts when the person said yes. */
  offered(what: Offer): void { this.db.prepare('INSERT INTO habits (key, seen, taken, since) VALUES (?,1,0,0) ON CONFLICT(key) DO UPDATE SET seen=seen+1').run(`offer:${what}`); }
  took(what: Offer): void { this.db.prepare('UPDATE habits SET taken=MIN(seen, taken+1) WHERE key=?').run(`offer:${what}`); }
  /** How likely a yes is, from 0 to 1. Something never tried starts in the middle, so it gets its chance. */
  liking(what: Offer): number { const r = this.row(`offer:${what}`); return ((r?.taken ?? 0) + 1) / ((r?.seen ?? 0) + 2); }
  /** Picks what they like more often, but still tries the others now and then, because people change. */
  choose<T extends { key: Offer }>(list: T[], last: Offer | null, random: () => number = Math.random): T | null {
    const weighed = list.map((x) => ({ x, w: (0.08 + this.liking(x.key) ** 2) * (x.key === last ? 0.15 : 1) })); let n = random() * weighed.reduce((s, { w }) => s + w, 0); for (const { x, w } of weighed) if ((n -= w) < 0) return x; return weighed.at(-1)?.x ?? null;
  }

  list(now = Date.now()): Habit[] {
    const out: Habit[] = this.again(now).map(({ key, text }) => ({ key, text })), rows = this.db.prepare('SELECT title, at FROM activity WHERE at>=? AND kind<>?').all(now - WINDOW * DAY, 'chat') as Row[];
    for (const title of [...Object.keys(ROUTINES), ...Object.keys(DAILY)]) {
      const key = `does:${title}`, since = this.row(key)?.since ?? 0, times = rows.filter((r) => r.title === title && r.at > since).map((r) => new Date(r.at)), days = new Set(times.map((d) => d.toDateString())).size; if (days < DAYS) continue;
      const daily = DAILY[title]; if (daily) { out.push({ key, text: daily(Math.max(1, Math.round(times.length / days))) }); continue; }
      const hour = this.hour(times); if (hour !== null) out.push({ key, text: `You usually ${ROUTINES[title]} around ${clock(Math.round(hour) % 24)}` });
    }
    for (const what of Object.keys(OFFERS) as Offer[]) { const r = this.row(`offer:${what}`); if (!r || r.seen < SURE) continue; const rate = r.taken / r.seen; if (rate >= 0.5) out.push({ key: `offer:${what}`, text: `You often say yes to ${OFFERS[what]}, so I suggest it more` }); else if (rate <= 0.2) out.push({ key: `offer:${what}`, text: `You rarely want ${OFFERS[what]}, so I suggest it less` }); }
    return out;
  }
  /** The usual hour of something, or null when it happens at any time. */
  private hour(times: Date[]): number | null {
    let best = 0, start = 0; for (let h = 0; h < 24; h++) { const n = times.filter((d) => (d.getHours() - h + 24) % 24 < SPAN).length; if (n > best) { best = n; start = h; } }
    // The window only shows that there is a pattern. The average inside it is the time the person would name.
    if (!times.length || best / times.length < SHARE) return null; const inside = times.map((d) => (d.getHours() + d.getMinutes() / 60 - start + 24) % 24).filter((x) => x < SPAN); return (start + inside.reduce((n, x) => n + x, 0) / inside.length) % 24;
  }
  /** What they usually do at this time and have not done today. */
  routine(now = Date.now()): Routine | null {
    const d = new Date(now), at = d.getHours() + d.getMinutes() / 60; for (const [title, s] of Object.entries(START)) {
      const times = (this.db.prepare('SELECT at FROM activity WHERE title=? AND at>=? AND at>? AND at<=?').all(title, now - WINDOW * DAY, this.row(`does:${title}`)?.since ?? 0, now) as Row[]).map((r) => new Date(r.at)); if (new Set(times.map((t) => t.toDateString())).size < DAYS || times.some((t) => t.toDateString() === d.toDateString())) continue;
      const usual = this.hour(times), gap = usual === null ? 24 : Math.abs(usual - at); if (Math.min(gap, 24 - gap) <= 0.75) return { text: s.ask, label: s.label, say: s.say };
    } return null;
  }
  /** Reminders they keep setting by hand at the same time: every day, on workdays, or on one day of the week. */
  again(now = Date.now()): Again[] {
    const all = this.db.prepare('SELECT message, due_at, repeat, state FROM reminders WHERE due_at>=?').all(now - BACK * DAY) as Row[], name = (m: string) => m.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(?:the|a|an|my)\b/g, '').replace(/\s+/g, ' ').trim(), groups = new Map<string, Row[]>(), covered = new Set(all.filter((r) => r.repeat !== 'none' && r.state !== 'cancelled').map((r) => name(r.message))), out: Again[] = [];
    for (const r of all) { const k = name(r.message); if (!k || r.repeat !== 'none' || r.state === 'cancelled' || covered.has(k) || /\(in \d+ minutes\)$|^(?:your time is up|reminder|alarm|wake up)$/i.test(r.message)) continue; groups.set(k, [...(groups.get(k) ?? []), r]); }
    for (const [k, rows] of groups) {
      // One that is still coming would ring next to the repeating one.
      const key = `sets:${k}`.slice(0, 80), since = this.row(key)?.since ?? 0; if (rows.some((r) => r.state === 'scheduled')) continue; const l = rows.filter((r) => r.due_at > since).sort((a, b) => a.due_at - b.due_at), minute = (r: Row) => { const d = new Date(r.due_at); return d.getHours() * 60 + d.getMinutes(); }, mid = l.map(minute).sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0, fit = l.filter((r) => Math.abs(minute(r) - mid) <= NEAR);
      const days = [...new Set(fit.map((r) => new Date(r.due_at).setHours(12, 0, 0, 0)))]; if (days.length < TIMES || fit.length / l.length < SAME) continue;
      const on = new Set(days.map((d) => new Date(d).getDay())), gap = (days.at(-1)! - days[0]!) / DAY / (days.length - 1), work = ![...on].some((d) => d === 0 || d === 6);
      // Something that stopped weeks ago is no habit any more.
      const weekly = on.size === 1 && gap <= 9; if (now - days.at(-1)! > (weekly ? 10 : 5) * DAY || (!weekly && gap > (work ? 2 : 1.6))) continue;
      const what = rows.at(-1)!.message as string, when = weekly ? `every ${theDay([...on][0]!)}` : work && days.length > 3 ? 'every weekday' : 'every day', time = `${Math.floor(mid / 60) % 12 || 12}:${String(mid % 60).padStart(2, '0')} ${mid < 720 ? 'AM' : 'PM'}`, low = /^[A-Z][a-z]/.test(what) ? what[0]!.toLowerCase() + what.slice(1) : what; out.push({ key, what: low, text: `You set “${low}” ${days.length} times, around ${time}`, say: `remind me to ${low} ${when} at ${time}` });
    } return out;
  }
  /** Forgets one habit. For a routine, only what happens from now on counts again. */
  forget(key: string, now = Date.now()): void { if (key.startsWith('offer:')) this.db.prepare('DELETE FROM habits WHERE key=?').run(key); else if (key.startsWith('does:') || key.startsWith('sets:')) this.db.prepare('INSERT INTO habits (key, seen, taken, since) VALUES (?,0,0,?) ON CONFLICT(key) DO UPDATE SET since=excluded.since').run(key.slice(0, 80), now); }
  clear(now = Date.now()): void { this.db.exec("DELETE FROM habits WHERE key LIKE 'offer:%'"); for (const h of this.list(now)) this.forget(h.key, now); }
  private row(key: string): Row | undefined { return this.db.prepare('SELECT seen, taken, since FROM habits WHERE key=?').get(key) as Row | undefined; }
}
