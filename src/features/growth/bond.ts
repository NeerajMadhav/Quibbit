/**
 * How the otter grows with one person: a friendship that gets closer, games it likes more because you like them, and words you taught it.
 * Counted from what really happened, never from a model. It only ever grows: clearing the history or a quiet month takes nothing away.
 */
import { transaction, type Db, type Row } from '../../storage/database.ts';
import type { Growth, SkillId, Taught } from '../../shared/types.ts';
import { thing } from '../../shared/looks.ts';
import { skillName } from '../coach/levels.ts';

const DAY = 86_400_000, HALF_LIFE = 30 * DAY;
/** What brings you closer, by its title in the history. Something new needs one line here. */
const WORTH: Record<string, number> = { Practised: 5, 'Passed a lesson': 6, 'Tried a lesson': 3, 'Finished a to-do': 3, 'Finished a reminder': 2, 'Looked back on the day': 4, 'Took a calm moment': 3, 'Focus session': 4, 'Drank water': 1, 'Moved around': 1, 'Had lunch': 1, 'Played together': 2, 'Wrote a note': 1, Remembered: 1, 'Added a document': 2 };
/** One busy day cannot jump over many quiet ones. Friendship takes time. */
const DAILY_MOST = 40;
/** `gives` must describe something the code really does at that level, see behaviour.ts and core.ts. */
export const LEVELS = [
  { at: 0, name: 'New friends', gives: 'We are getting to know each other' },
  { at: 40, name: 'Friends', gives: 'I greet you in warmer words' },
  { at: 150, name: 'Good friends', gives: 'I run to you when you come back from a break' },
  { at: 400, name: 'Close friends', gives: 'I come to play with you and show love more often' },
  { at: 900, name: 'Best friends', gives: 'Your favourite games count twice for me' },
  { at: 2000, name: 'Family', gives: 'All of it, and I am not going anywhere' },
] as const;
const levelOf = (points: number) => LEVELS.findLastIndex((l) => points >= l.at);
/** What it can come to like, in words that fit after "I like". */
const GAMES: Record<string, string> = { dance: 'dancing', jump: 'jumping', run: 'running around', climb: 'climbing', swing: 'swinging', roll: 'rolling', juggle: 'juggling', slide: 'sliding', ball: 'playing with the ball', hold: 'playing catch with you', sing: 'singing', cool: 'looking cool', snow: 'building snowmen', swim: 'swimming', wave: 'waving', groom: 'having my fur stroked', read: 'reading', watch: 'watching films', music: 'listening to music', game: 'playing video games', write: 'writing', sit: 'sitting with you', walk: 'going for walks' };
const label = (key: string) => GAMES[key] ?? (thing(key) ? `playing with my ${thing(key)!.name.toLowerCase()}` : null);

export const plain = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** Words that must always keep their own meaning, so nobody can lock themselves out of stopping or answering. */
const RESERVED = /^(?:stop|wait|cancel|yes|no|ok|okay|undo|help|quit|exit|never ?mind|be quiet|shut up|sure|yeah|yep|nope|settings)$/;
export interface Teach { do: 'teach'; say: string; kind: 'say' | 'do'; does: string } export type Lesson = Teach | { do: 'correct'; does: string } | { do: 'list' } | { do: 'forget'; say: string } | { do: 'how' };

/** Understands being taught: "when I say good night, say sleep well", "next time say …", "what have I taught you". */
export function lessonRequest(text: string): Lesson | null {
  const t = text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim(), low = plain(t), trim = (s: string) => s.trim().replace(/^["']+|["'.]+$/g, '').trim();
  if (/^(?:(?:so|hey|and|tell me) )*(?:how (?:have|are|did) you (?:been )?(?:grow(?:n|ing)?|chang(?:ed|ing)|improv(?:ed|ing)|learning)|are you (?:growing|learning|improving|getting (?:better|smarter))|(?:what|which) level (?:are we|are you|is our friendship)|how close are we|are we (?:good |best |close )?friends(?: now| yet)?|what have you learn(?:ed|t)(?: so far| lately)?)$/.test(low)) return { do: 'how' };
  if (/^(?:what (?:have|did) i (?:taught|teach)(?: to)? you|what (?:words|phrases|shortcuts) (?:do you know|have i taught you|did i teach you)|(?:show|list)(?: me)? (?:my |the )?(?:phrases|shortcuts))$/.test(low)) return { do: 'list' };
  const gone = /^(?:please )?(?:forget|remove|delete) (?:the |my )?(?:phrase|shortcut) (.+)$/i.exec(t)?.[1]; if (gone) return { do: 'forget', say: trim(gone) };
  // The words need a clear end, a quote, a comma, "then" or "you should". Otherwise it is a guess where they stop.
  const m = /^(?:(?:please|hey|ok|okay|and) )*(?:when(?:ever)?|every time|each time) i (?:say|type|write|ask(?: you)?):? (?:"([^"]{1,80})"[, ]*|(.{1,80}?)(?:, ?| (?=then )| (?=you (?:should|must|can|have to) )))(?:then )?(?:(?:you (?:should|must|can|have to)|i want you to|please) )?(.{2,500})$/i.exec(t);
  if (m) { const say = trim(m[1] ?? m[2]!), rest = m[3]!, reply = /^(?:say|reply|answer|respond)(?: with| back)?:? (.+)$/i.exec(rest); if (/^(?:something|anything|that|this|it|a|things?|stuff)\b/i.test(say)) return null; return { do: 'teach', say, kind: reply ? 'say' : 'do', does: trim(reply?.[1] ?? rest) }; }
  const better = /^(?:(?:no|wrong|not quite|that's wrong|that is wrong)[,. ]+)*(?:next time,? (?:please )?(?:say|answer|reply)(?: with)?|the (?:right|correct) answer is):? (.{2,500})$/i.exec(t)?.[1]; return better ? { do: 'correct', does: trim(better) } : null;
}

export class GrowthService {
  private db: Db; constructor(db: Db) { this.db = db; }
  private get(key: string): { n: number; at: number } { const r = this.db.prepare('SELECT n, at FROM growth WHERE key=?').get(key) as Row | undefined; return { n: r?.n ?? 0, at: r?.at ?? 0 }; }
  private set(key: string, n: number, at: number): void { this.db.prepare('INSERT INTO growth (key, n, at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET n=excluded.n, at=excluded.at').run(key, n, at); }

  /** Counts what is new since last time. Returns the new level when they have just become closer. */
  count(now = Date.now()): (typeof LEVELS)[number] | null {
    return transaction(this.db, () => {
      const seen = this.get('seen').n, rows = (this.db.prepare("SELECT at, title FROM activity WHERE at>? AND at<=? UNION ALL SELECT at, '' FROM messages WHERE role='user' AND at>? AND at<=? ORDER BY at").all(seen, now, seen, now) as Row[]).map((r) => ({ at: r.at as number, worth: r.title === '' ? 1 : WORTH[r.title] ?? 0 })).filter((r) => r.worth);
      if (!rows.length) return null;
      let points = this.get('points').n, days = this.get('days').n, today = this.get('today');
      for (const r of rows) { const day = new Date(r.at).setHours(0, 0, 0, 0); if (day !== today.at) { today = { n: 0, at: day }; days++; } const add = Math.min(r.worth, DAILY_MOST - today.n); if (add > 0) { points += add; today.n += add; } }
      this.set('seen', rows.at(-1)!.at, now); this.set('points', points, now); this.set('days', days, now); this.set('today', today.n, today.at);
      const was = this.get('level').n, is = levelOf(points); if (is <= was) return null; this.set('level', is, now); return LEVELS[is]!;
    });
  }
  get level(): number { return this.get('level').n; }

  /** You asked for it, or stroked it while it did this. What you liked long ago fades, so it follows your taste. */
  enjoyed(what: string, now = Date.now()): boolean { if (!label(what)) return false; const t = this.get(`likes:${what}`); this.set(`likes:${what}`, Math.min(12, t.n * 0.5 ** ((now - t.at) / HALF_LIFE) + 1), now); return true; }
  /** How much more often it does each thing: 0 is as usual, 2 is three times as often. */
  favour(now = Date.now()): Record<string, number> {
    const double = this.level >= 4 ? 2 : 1, out: Record<string, number> = {}; for (const r of this.db.prepare("SELECT key, n, at FROM growth WHERE key LIKE 'likes:%'").all() as Row[]) { const n = r.n * 0.5 ** ((now - r.at) / HALF_LIFE); if (n >= 0.3) out[(r.key as string).slice(6)] = Math.min(2, n * 0.25 * double); } return out;
  }

  /** How much longer than set it waits with a reminder that you usually put off. Never more than half as long again, because you chose the time. */
  pace(what: 'water' | 'move'): number { return 1 + this.get(`care:${what}`).n; }
  answered(what: 'water' | 'move', yes: boolean, now = Date.now()): void { const n = this.get(`care:${what}`).n; this.set(`care:${what}`, Math.round(Math.max(0, Math.min(0.5, n + (yes ? -0.1 : 0.1))) * 10) / 10, now); }

  phrases(): Taught[] { return (this.db.prepare('SELECT id, say, kind, does, used FROM phrases ORDER BY id DESC').all() as Row[]).map((r) => ({ id: r.id, say: r.say, kind: r.kind, does: r.does, used: r.used })); }
  teach(say: string, kind: 'say' | 'do', does: string, now = Date.now()): number {
    const key = plain(say); if (!key) throw new Error('Use at least one word for what you will say.'); if (RESERVED.test(key)) throw new Error('Use another phrase. I need that one for myself.'); if (!does.trim()) throw new Error('Use a few words for what I should do.');
    if (kind === 'do' && plain(does) === key) throw new Error('Use something different for what I should do.');
    if (!this.db.prepare('SELECT 1 FROM phrases WHERE key=?').get(key) && (this.db.prepare('SELECT COUNT(*) AS n FROM phrases').get() as Row).n >= 300) throw new Error('Use fewer phrases. 300 is the most I can keep, so remove an old one first.');
    return (this.db.prepare('INSERT INTO phrases (key, say, kind, does, used, at) VALUES (?,?,?,?,0,?) ON CONFLICT(key) DO UPDATE SET say=excluded.say, kind=excluded.kind, does=excluded.does, at=excluded.at RETURNING id').get(key, say.trim(), kind, does.trim(), now) as Row).id;
  }
  unteach(id: number): boolean { return Number(this.db.prepare('DELETE FROM phrases WHERE id=?').run(id).changes) > 0; }
  known(text: string): Taught | null { const key = plain(text); if (!key || key.length > 200) return null; const r = this.db.prepare('SELECT id, say, kind, does, used FROM phrases WHERE key=?').get(key) as Row | undefined; if (!r) return null; this.db.prepare('UPDATE phrases SET used=used+1 WHERE id=?').run(r.id); return { id: r.id, say: r.say, kind: r.kind, does: r.does, used: r.used + 1 }; }

  info(now = Date.now()): Growth {
    const points = Math.floor(this.get('points').n), i = levelOf(points), next = LEVELS[i + 1], f = Object.entries(this.favour(now)).sort((a, b) => b[1] - a[1]);
    return { level: i + 1, levels: LEVELS.length, name: LEVELS[i]!.name, points, from: LEVELS[i]!.at, next: next ? { at: next.at, name: next.name, gives: next.gives } : null, days: this.get('days').n, can: LEVELS.slice(1, i + 1).map((l) => l.gives), likes: f.slice(0, 5).map(([k]) => label(k)!).filter(Boolean), phrases: this.phrases(), understands: this.understands() };
  }
  /** What it understands about this person by now, each with what it does with it. Only what is really used somewhere. */
  understands(): string[] {
    const n = (sql: string) => (this.db.prepare(sql).get() as Row).n as number, facts = n('SELECT COUNT(*) AS n FROM memories'), slips = n('SELECT COUNT(DISTINCT lower(better)) AS n FROM corrections'), subjects = (this.db.prepare('SELECT word FROM interests WHERE days>=2 ORDER BY days DESC, last DESC LIMIT 3').all() as Row[]).map((r) => r.word as string), weak = this.db.prepare("SELECT skill FROM skills WHERE recent<>'[]' ORDER BY level LIMIT 1").get() as Row | undefined;
    const usual = (this.db.prepare("SELECT message, strftime('%H:%M', due_at/1000, 'unixepoch', 'localtime') AS t, COUNT(*) AS n FROM reminders WHERE message NOT LIKE '%(in % minutes)' AND message<>'Reminder' GROUP BY lower(message), t HAVING n>=2 ORDER BY n DESC LIMIT 2").all() as Row[]).map((r) => `${r.message} at ${new Date(`2000-01-01T${r.t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`), own = n("SELECT COUNT(*) AS n FROM phrases");
    return [facts ? `I know ${facts} ${facts === 1 ? 'thing' : 'things'} about you, and use them in my answers` : '', own ? `I understand ${own === 1 ? 'one phrase' : `${own} phrases`} of your own` : '', usual.length ? `Your usual times, so I can suggest them: ${usual.join(', ')}` : '', slips ? `I remember ${slips} English ${slips === 1 ? 'slip' : 'slips'} of yours, and quiz you on them` : '', weak ? `I choose practice for what helps you most now: ${skillName[weak.skill as SkillId].toLowerCase()}` : '', subjects.length ? `You often talk about ${subjects.join(', ')}, so I ask about that` : ''].filter(Boolean);
  }
  /** The same in the chat, in two or three sentences. */
  told(now = Date.now()): string {
    const g = this.info(now), and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
    return [g.understands.length ? `Yes! ${g.understands.slice(0, 3).join('. ')}.` : 'I am just getting to know you. The more we talk, the better I can help.', `We are ${g.name.toLowerCase()} now, after ${g.days} ${g.days === 1 ? 'day' : 'days'} together.`, g.likes.length ? `Because of you I like ${and(g.likes.slice(0, 3))}.` : '', g.phrases.length ? '' : 'You can teach me: say “when I say good night, say sleep well”.'].filter(Boolean).join(' ');
  }
  /** Part of "forget everything about me". The friendship itself stays. */
  clear(): void { this.db.exec("DELETE FROM growth WHERE key LIKE 'likes:%' OR key LIKE 'care:%'; DELETE FROM phrases"); }
}
