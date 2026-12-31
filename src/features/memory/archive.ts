/**
 * Remembers past conversations, and keeps the data small.
 * Each finished day gets a digest: its topics and a few of the person's own sentences. When chats take too much room, the oldest are
 * replaced by their digests, so the otter can still say what they were about. All rules, no model, nothing leaves the laptop.
 */
import { parsed, transaction, type Db, type Row } from '../../storage/database.ts';
import type { Settings, StorageInfo } from '../../shared/types.ts';
import { content, keySentences, stem, topicsOf } from './digest.ts';

const DAY = 86_400_000, midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0), back = (at: number, days: number) => { const d = new Date(at); d.setDate(d.getDate() - days); return d.getTime(); };
/** Words said in a very dark moment are never quoted back. */
const TENDER = /\b(?:suicid\w*|kill(?:ing)? myself|want to die|self[- ]harm|hurt(?:ing)? myself|password|otp|pin code)\b/i;
/** Questions and orders for the otter are not something the person told about. */
const ASKED = /^(?:(?:hey|hi|ok|okay|please|so|and|actually|can you|could you)[ ,]+)*(?:what|who|where|when|why|how|which|do|does|did|is|are|can|could|will|would|should|add|delete|remove|cancel|set|stop|start|change|move|mark|find|show|open|play|tell me|give me|ask me|quiz me|teach me|remind|undo|bring|repeat|correct|translate|speak|wear|thanks?|yes|no|bye)\b/i;
export interface Digest { start: number; until: number; said: number; topics: string[]; lines: string[] }
export interface Asked { topic: string; from: number; until: number; when: string }

export class ArchiveService {
  private db: Db; constructor(db: Db) { this.db = db; }
  /** Which chats may be searched now. Talks are private: only a talk itself sees them, unless Settings connects them with the rest. Digests never hold any of them. */
  sees: 'rest' | 'talk' | 'all' = 'rest';
  private get where(): string { return { rest: "room<>'talk'", talk: "room='talk'", all: '1' }[this.sees]; }

  /** Writes a digest for every finished day that has none yet. */
  digest(now = Date.now()): number {
    const today = midnight(now), days = this.db.prepare("SELECT DISTINCT date(at / 1000, 'unixepoch', 'localtime') AS d FROM messages WHERE room<>'talk' AND at < ? AND role='user'").all(today) as Row[]; let made = 0;
    for (const { d } of days) {
      const start = new Date(`${d}T00:00:00`).getTime(), until = midnight(start + 36 * 3_600_000); if (this.db.prepare("SELECT 1 FROM digests WHERE period='day' AND start=?").get(start)) continue;
      const said = this.told(start, until, "room<>'talk'"); this.save('day', { start, until, said: (this.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE room<>'talk' AND role='user' AND at>=? AND at<?").get(start, until) as Row).n, topics: topicsOf(said, 6), lines: keySentences(said, 6) }); made++;
    } return made;
  }
  private save(period: string, d: Digest): void { this.db.prepare('INSERT OR REPLACE INTO digests (period, start, until, said, topics, lines) VALUES (?,?,?,?,?,?)').run(period, d.start, d.until, d.said, JSON.stringify(d.topics), JSON.stringify(d.lines)); }
  /** What the person told the otter, without requests such as reminders, which are kept in their own place. */
  told(from: number, until: number, where = this.where): string[] {
    const rows = this.db.prepare(`SELECT role, text, card FROM messages WHERE ${where} AND at>=? AND at<? ORDER BY id`).all(from, until) as Row[];
    return rows.filter((m, i) => m.role === 'user' && !/"type":"(?:reminder|todo|note)"/.test(rows[i + 1]?.card ?? '') && !/^(?:Well done! I ticked|Which one did you finish|Changed:|Removed “)/.test(rows[i + 1]?.text ?? '') && !TENDER.test(m.text) && !ASKED.test(m.text.trim()) && !recallRequest(m.text, until)).map((m) => m.text);
  }
  digests(from: number, until: number): Digest[] { return this.sees === 'talk' ? [] : (this.db.prepare('SELECT * FROM digests WHERE until>? AND start<? ORDER BY start').all(from, until) as Row[]).map((r) => ({ start: r.start, until: r.until, said: r.said, topics: parsed<string[]>(r.topics, []), lines: parsed<string[]>(r.lines, []) })); }

  /** Replaces chats older than this with their digests, and joins old daily digests into weekly ones. */
  shorten(before: number, now = Date.now()): number {
    this.sees = 'rest'; this.digest(now); const cut = Math.min(midnight(before), midnight(now)); let gone = 0;
    transaction(this.db, () => {
      gone = Number(this.db.prepare("DELETE FROM messages WHERE room<>'talk' AND at < ?").run(cut).changes); const weeks = new Map<number, Digest[]>(), old = Math.min(cut, back(midnight(now), 60));
      for (const r of this.db.prepare("SELECT * FROM digests WHERE period='day' AND until<=?").all(old) as Row[]) { const d = new Date(r.start); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const w = midnight(d.getTime()); weeks.set(w, [...(weeks.get(w) ?? []), { start: r.start, until: r.until, said: r.said, topics: parsed<string[]>(r.topics, []), lines: parsed<string[]>(r.lines, []) }]); this.db.prepare('DELETE FROM digests WHERE id=?').run(r.id); }
      for (const [start, list] of weeks) { const had = this.digests(start, start + 1).filter((d) => d.start === start); const all = [...had, ...list]; this.save('week', { start, until: midnight(start + 7 * DAY + DAY / 2), said: all.reduce((n, d) => n + d.said, 0), topics: topicsOf(all.map((d) => d.topics.join(' ')), 8), lines: keySentences(all.flatMap((d) => d.lines), 10) }); }
    });
    if (gone) this.db.exec('VACUUM'); return gone;
  }
  /** Decides by itself, from the setting and the size, whether anything should be shortened. */
  tidy(s: Pick<Settings, 'compact' | 'storageLimit'>, now = Date.now()): number {
    this.digest(now); if (s.compact === 'week' || s.compact === 'month') return this.old(back(now, s.compact === 'week' ? 7 : 30)) ? this.shorten(back(now, s.compact === 'week' ? 7 : 30), now) : 0;
    let gone = 0; if (s.compact === 'big' && this.bytes() > s.storageLimit * 1e6) for (const days of [180, 90, 30, 14, 7]) { if (this.old(back(now, days))) gone += this.shorten(back(now, days), now); if (this.bytes() < s.storageLimit * 0.7e6) break; }
    return gone;
  }
  private old(before: number): boolean { return Boolean(this.db.prepare("SELECT 1 FROM messages WHERE room<>'talk' AND at < ? LIMIT 1").get(midnight(before))); }
  bytes(): number { return (this.db.prepare('PRAGMA page_count').get() as Row).page_count * (this.db.prepare('PRAGMA page_size').get() as Row).page_size; }
  info(): StorageInfo { const n = (sql: string) => (this.db.prepare(sql).get() as Row).n as number; return { bytes: this.bytes(), messages: n('SELECT COUNT(*) AS n FROM messages'), digests: n('SELECT COUNT(*) AS n FROM digests') }; }
  /** A digest comes from chats, so clearing the chats clears it too. */
  clear(): void { this.db.exec('DELETE FROM digests; DELETE FROM interests'); }
  prune(before: number): void { this.db.prepare('DELETE FROM digests WHERE start < ?').run(before); }

  /** The person's own earlier sentences that fit these words best. */
  find(topic: string, from: number, until: number, most = 2, needed = 0.5): { text: string; at: number }[] {
    const words = [...new Set(topicWords(topic))]; if (!words.length) return []; const like = words.map(() => "text LIKE ? ESCAPE '\\'").join(' OR ');
    const rows = this.db.prepare(`SELECT text, at FROM messages WHERE ${this.where} AND role='user' AND at>=? AND at<? AND (${like}) ORDER BY id DESC LIMIT 400`).all(from, until, ...words.map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`)) as { text: string; at: number }[];
    const kept = this.digests(from, until).flatMap((d) => d.lines.map((text) => ({ text, at: d.start }))), seen = new Set<string>(), hits: { text: string; at: number; n: number }[] = [];
    for (const r of [...rows, ...kept]) { if (TENDER.test(r.text) || recallRequest(r.text, until)) continue; const has = new Set(topicWords(r.text)), n = words.filter((w) => has.has(w)).length; if (n / words.length < needed || seen.has(r.text)) continue; seen.add(r.text); hits.push({ text: r.text.length > 220 ? keySentences([r.text], 1)[0] ?? r.text.slice(0, 200) : r.text, at: r.at, n }); }
    return hits.sort((a, b) => b.n - a.n || b.at - a.at).slice(0, most).map(({ text, at }) => ({ text, at }));
  }
  /** One earlier remark that clearly belongs to this message, for the model to build on. */
  related(message: string, now: number): string | null { if (new Set(content(message)).size < 2) return null; const hit = this.find(content(message).join(' '), 0, now - 6 * 3_600_000, 1, 0.5)[0]; return hit ? `${named(hit.at, now)} they said: ${hit.text}` : null; }

  /** Answers a question about earlier conversations, using only what was really said. */
  answer(a: Asked, now: number): string {
    if (a.topic) { const hits = this.find(a.topic, a.from, a.until); return hits.length ? `Yes! ${hits.map((h, i) => `${i ? 'And ' : ''}${i ? low(named(h.at, now)) : named(h.at, now)} you said: “${h.text.replace(/[.\s]+$/, '')}.”`).join(' ')}` : `I can’t find anything about ${a.topic}${a.when ? ` from ${a.when}` : ''} in our chats. Tell me about it?`; }
    const told = this.told(a.from, a.until), old = this.digests(a.from, a.until).filter((d) => !told.length || d.start < a.from), topics = topicsOf([...told, ...old.map((d) => d.topics.join(' '))], 4), lines = keySentences([...told, ...old.flatMap((d) => d.lines)], 2);
    if (!topics.length && !lines.length) return `We didn’t talk ${a.when || 'before today'}, or I no longer have it. What’s on your mind now?`;
    return `${a.when ? a.when[0]!.toUpperCase() + a.when.slice(1) : 'Last time'} we talked about ${join(topics)}.${lines.length ? ` You told me: “${lines.join(' ')}”` : ''}`;
  }
  /** The newest day before today on which there was a chat. */
  lastDay(now: number): number | null { const m = (this.db.prepare(`SELECT MAX(at) AS at FROM messages WHERE ${this.where} AND role='user' AND at<?`).get(midnight(now)) as Row).at, d = this.sees === 'talk' ? 0 : (this.db.prepare('SELECT MAX(start) AS at FROM digests').get() as Row).at; const at = Math.max(m ?? 0, d ?? 0); return at ? midnight(at) : null; }
}
const topicWords = (t: string): string[] => { const c = content(t); return c.length ? c : (t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).map(stem); };
const low = (t: string) => (/^(?:On|Last|Yester|Earl|To)/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t), join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? 'a few things');
export function named(at: number, now: number): string { const days = Math.round((midnight(now) - midnight(at)) / DAY), d = new Date(at); return days <= 0 ? 'Earlier today' : days === 1 ? 'Yesterday' : days < 7 ? `On ${d.toLocaleDateString('en-US', { weekday: 'long' })}` : `On ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`; }

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** "What did we talk about yesterday?", "do you remember my interview?", "what did I say about the budget last week?" */
export function recallRequest(text: string, now: number): Asked | 'last' | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.split(' ').length > 22) return null;
  const m = /\bwhat (?:did|have|were|was) (?:we|i|you and i) (?:just )?(?:talk(?:ed|ing)?|sa(?:y|id|ying)|speak(?:ing)?|spoken|discuss(?:ed|ing)?|t(?:ell|old) you|chat(?:ting|ted)?|mention(?:ed)?)\b(.*)$|\b(?:do|did|can) you (?:still )?(?:remember|recall) (?!to\b)(.*)$|\bwhen did (?:i|we) (?:say|talk|mention|tell you|speak|discuss)\b(.*)$|\b(?:our|the) (?:last|previous) (?:chat|conversation|talk)\b(.*)$|\blast time we (?:talked|spoke|chatted)\b(.*)$/.exec(t); if (!m) return null;
  let rest = ` ${(m.slice(1).find((x) => x !== undefined) ?? '').trim()}`, from = 0, until = now, when = ''; const today = midnight(now), set = (a: number, b: number, w: string, r: RegExp) => { from = a; until = b; when = w; rest = rest.replace(r, ' '); }; let k;
  if (/\byesterday\b/.test(rest)) set(back(today, 1), today, 'yesterday', /\byesterday\b/); else if (/\b(?:earlier )?today\b/.test(rest)) set(today, now, 'today', /\b(?:earlier )?today\b/); else if (/\blast week\b/.test(rest)) set(back(today, 13), back(today, 6), 'last week', /\blast week\b/); else if (/\bthis week\b/.test(rest)) set(back(today, 6), now, 'this week', /\bthis week\b/); else if (/\b(?:last|this) month\b/.test(rest)) set(back(today, 31), now, 'in the last month', /\b(?:last|this) month\b/);
  else if ((k = /\b(\d{1,2}) days? ago\b/.exec(rest))) set(back(today, +k[1]!), back(today, +k[1]! - 1), `${k[1]} days ago`, /\b\d+ days? ago\b/); else if ((k = new RegExp(`\\b(?:on |last )?(${WEEKDAYS.join('|')})\\b`).exec(rest))) { const ago = (new Date(now).getDay() - WEEKDAYS.indexOf(k[1]!) + 7) % 7 || 7; set(back(today, ago), back(today, ago - 1), `on ${k[1]![0]!.toUpperCase()}${k[1]!.slice(1)}`, new RegExp(k[0])); }
  const topic = rest.replace(/^(?: (?:about|me|that|when|what|i|we|said|told|you|talked|my|the|our|to|with|on|of|time|last|had|have|a|an|saying|was|were))+\b/, '').replace(/\b(?:last time|before|to you|with you|again|please|in our (?:chat|conversation)s?|i (?:said|told you|mentioned))\b/g, '').replace(/\s+/g, ' ').trim();
  if (/^(?:me|it|this|us|name|my name)?$/.test(topic) && !when) return /\bremember|recall/.test(t) ? null : 'last'; return { topic, from, until, when };
}
