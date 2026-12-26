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
export const OFFERS = { reminders: 'hearing what is coming up', todos: 'hearing what is on your list', review: 'a quick check of what you learned', reflect: 'looking back on your day', chat: 'a short chat', quiz: 'a quick game', word: 'a new word' } as const;
export type Offer = keyof typeof OFFERS;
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
    const out: Habit[] = [], rows = this.db.prepare('SELECT title, at FROM activity WHERE at>=? AND kind<>?').all(now - WINDOW * DAY, 'chat') as Row[];
    for (const title of [...Object.keys(ROUTINES), ...Object.keys(DAILY)]) {
      const key = `does:${title}`, since = this.row(key)?.since ?? 0, times = rows.filter((r) => r.title === title && r.at > since).map((r) => new Date(r.at)), days = new Set(times.map((d) => d.toDateString())).size; if (days < DAYS) continue;
      const daily = DAILY[title]; if (daily) { out.push({ key, text: daily(Math.max(1, Math.round(times.length / days))) }); continue; }
      let best = 0, start = 0; for (let h = 0; h < 24; h++) { const n = times.filter((d) => (d.getHours() - h + 24) % 24 < SPAN).length; if (n > best) { best = n; start = h; } }
      if (best / times.length < SHARE) continue;
      // The window only shows that there is a pattern. The average inside it is the time the person would name.
      const inside = times.map((d) => (d.getHours() + d.getMinutes() / 60 - start + 24) % 24).filter((x) => x < SPAN); out.push({ key, text: `You usually ${ROUTINES[title]} around ${clock(Math.round(start + inside.reduce((n, x) => n + x, 0) / inside.length) % 24)}` });
    }
    for (const what of Object.keys(OFFERS) as Offer[]) { const r = this.row(`offer:${what}`); if (!r || r.seen < SURE) continue; const rate = r.taken / r.seen; if (rate >= 0.5) out.push({ key: `offer:${what}`, text: `You often say yes to ${OFFERS[what]}, so I suggest it more` }); else if (rate <= 0.2) out.push({ key: `offer:${what}`, text: `You rarely want ${OFFERS[what]}, so I suggest it less` }); }
    return out;
  }
  /** Forgets one habit. For a routine, only what happens from now on counts again. */
  forget(key: string, now = Date.now()): void { if (key.startsWith('offer:')) this.db.prepare('DELETE FROM habits WHERE key=?').run(key); else if (key.startsWith('does:')) this.db.prepare('INSERT INTO habits (key, seen, taken, since) VALUES (?,0,0,?) ON CONFLICT(key) DO UPDATE SET since=excluded.since').run(key.slice(0, 80), now); }
  clear(now = Date.now()): void { this.db.exec("DELETE FROM habits WHERE key LIKE 'offer:%'"); for (const h of this.list(now)) this.forget(h.key, now); }
  private row(key: string): Row | undefined { return this.db.prepare('SELECT seen, taken, since FROM habits WHERE key=?').get(key) as Row | undefined; }
}
