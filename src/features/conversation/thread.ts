/**
 * What a conversation was in the middle of: a question it waits on, a list or a day being planned, a quiz, more to tell.
 * It is kept in the database, so closing the app or the laptop does not break the thread, and "continue" picks it up again.
 */
import type { Db } from '../../storage/database.ts';

/** After this long, the next message is about something new. The thread is put aside, and comes back when they ask for it. */
export const FRESH = 3 * 3_600_000, KEPT = 7 * 86_400_000;
export interface Thread { at: number; /** Its last open question, as it was said. */ question: string; options: string[]; /** Something is waiting for an answer. */ open: boolean; state: Record<string, unknown> }
const isThread = (v: unknown): v is Thread => { const t = v as Thread; return typeof t === 'object' && t !== null && typeof t.at === 'number' && typeof t.question === 'string' && Array.isArray(t.options) && t.options.every((o) => typeof o === 'string') && typeof t.open === 'boolean' && typeof t.state === 'object' && t.state !== null; };

export function loadThread(db: Db, now: number): Thread | null { const r = db.prepare("SELECT value FROM settings WHERE key='thread'").get() as { value: string } | undefined; if (!r) return null; try { const v: unknown = JSON.parse(r.value, (_k, x) => (x && typeof x === 'object' && typeof x.regexp === 'string' ? new RegExp(x.regexp, x.flags) : x)); return isThread(v) && now - v.at < KEPT ? v : null; } catch { return null; } }
export function saveThread(db: Db, t: Thread | null): void {
  if (!t) { db.prepare("DELETE FROM settings WHERE key='thread'").run(); return; }
  db.prepare("INSERT INTO settings (key, value) VALUES ('thread',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(t, (_k, x) => (x instanceof RegExp ? { regexp: x.source, flags: x.flags } : x)));
}

const START = '(?:(?:ok|okay|so|hey|hi|hello|yes|yeah|please|now|well|and|sorry|i am back|i\'m back|back|let\'s|let us|can we|shall we|could we|can you|could you|i want to|we can) )*';
const ON = '(?:continue|carry on|go on|keep going|resume|proceed|pick (?:it |this )?up)', WHERE = '(?:with |from |at )?(?:where (?:we|you|i) (?:left(?: it)?(?: off)?|stopped|were)|there|(?:the |our |this |that |my |your )?(?:last |previous |earlier |old )?(?:chat|conversation|talk|discussion|topic|thing|one)|it|that|this|what we (?:were|did)(?: \\w+)?)';
/** `sure` when it can only mean this conversation. A bare "go on" may also just ask for more. */
export function wantsBack(text: string): { sure: boolean } | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (?:please|now|again|then|from before|from yesterday|from last time)$/, '');
  if (new RegExp(`^${START}(?:where (?:were|was) (?:we|i)|where did we (?:leave(?: it)?(?: off)?|left(?: off)?|stop))$`).test(t) || new RegExp(`^${START}${ON} ${WHERE}$`).test(t)) return { sure: true };
  return new RegExp(`^${START}${ON}$`).test(t) ? { sure: false } : null;
}
