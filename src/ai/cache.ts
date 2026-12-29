/**
 * Keeps good AI answers on this computer, so the same question is answered at once, without the model and without the internet.
 * What is used again stays longer, the rest leaves by itself. Nothing personal belongs here: callers only keep answers to general questions and topics.
 */
import { createHash } from 'node:crypto';
import type { Db, Row } from '../storage/database.ts';

export type Kept = 'answer' | 'brief' | 'ideas';
const DAY = 86_400_000, /** Used once, or more often. */ ONCE = 14 * DAY, OFTEN = 60 * DAY, MOST = 300;
/** "What is gravity?" and "what is gravity" are the same question. It is stored as a fingerprint, not as words. */
const mark = (what: string): string => createHash('sha256').update(what.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}'+#%.\s|-]/gu, ' ').replace(/\.+(?=\s|\||$)/g, '').replace(/\s+/g, ' ').trim()).digest('hex');
/** Whether an answer will still be right next week, and for anyone. */
export const steady = (q: string): boolean => q.trim().split(/\s+/).length > 2 && q.length < 200 && !/\b(?:i|i'm|me|my|mine|we|us|our|you|your|it|its|that|this|they|them|those|these|he|she|his|her|today|tonight|tomorrow|yesterday|now|currently|current|latest|recent|recently|news|weather|price|score|this (?:week|month|year)|random|another|more|again|else)\b/i.test(q.replace(/[’‘]/g, "'"));

export class AnswerCache {
  private db: Db; private now: () => number;
  constructor(db: Db, now: () => number = Date.now) { this.db = db; this.now = now; }
  /** Without `model`, an answer from any model will do. That is for when none can answer. */
  get(kind: Kept, what: string, model?: string): { text: string; via: string } | null {
    const r = this.db.prepare(`SELECT rowid AS id, text, via FROM answers WHERE kind=? AND mark=? ${model === undefined ? '' : 'AND model=?'} ORDER BY used DESC LIMIT 1`).get(...[kind, mark(what), ...(model === undefined ? [] : [model])]) as Row | undefined; if (!r) return null;
    this.db.prepare('UPDATE answers SET used=?, times=times+1 WHERE rowid=?').run(this.now(), r.id); return { text: r.text, via: r.via };
  }
  put(kind: Kept, what: string, model: string, via: string, text: string): void {
    if (!text.trim() || text.length > 20_000) return;
    this.db.prepare('INSERT INTO answers (kind, mark, model, via, text, used, times) VALUES (?,?,?,?,?,?,1) ON CONFLICT(kind, mark, model) DO UPDATE SET text=excluded.text, via=excluded.via, used=excluded.used').run(kind, mark(what), model, via, text, this.now());
    if ((this.db.prepare('SELECT COUNT(*) AS n FROM answers').get() as Row).n > MOST + 20) this.tidy();
  }
  /** It was wrong, or it is used up. */
  drop(kind: Kept, what: string): void { this.db.prepare('DELETE FROM answers WHERE kind=? AND mark=?').run(kind, mark(what)); }
  /** Removes what nobody asked for again, and then the least used ones above the limit. `keepFor` is how long the person wants anything kept, in days. */
  tidy(keepFor = 0): void {
    const now = this.now(), most = keepFor ? keepFor * DAY : Infinity;
    this.db.prepare('DELETE FROM answers WHERE used < CASE WHEN times > 1 THEN ? ELSE ? END').run(now - Math.min(OFTEN, most), now - Math.min(ONCE, most));
    this.db.prepare('DELETE FROM answers WHERE rowid IN (SELECT rowid FROM answers ORDER BY MIN(times, 5) * 7 * 86400000 + used DESC LIMIT -1 OFFSET ?)').run(MOST);
  }
  clear(): void { this.db.exec('DELETE FROM answers'); }
}
