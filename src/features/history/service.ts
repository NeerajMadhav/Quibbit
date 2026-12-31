/**
 * Everything that happened, newest first. The database fills the activity table itself (see storage/database.ts),
 * so no feature can forget to. Chat messages are read from their own table, never copied, so deleting a chat really deletes it.
 */
import { take, type Db, type Row } from '../../storage/database.ts';
import type { HistoryItem, HistoryKind, Range } from '../../shared/types.ts';
import { table } from '../../shared/files.ts';

export const PAGE = 25;
const ALL = `(SELECT 'a' || id AS key, at, kind, title, detail, id FROM activity UNION ALL SELECT 'm' || id, at, 'chat', CASE role WHEN 'user' THEN 'You' ELSE 'Otter' END, text, id FROM messages WHERE room<>'talk') WHERE (?1 = 'all' OR kind = ?1) AND (title LIKE ?2 ESCAPE '\\' OR detail LIKE ?2 ESCAPE '\\') AND at >= ?3 AND at < ?4`;
const like = (search: string) => `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`, item = (r: Row): HistoryItem => ({ key: r.key, at: r.at, kind: r.kind, title: r.title, detail: r.detail });

export class HistoryService {
  private db: Db; constructor(db: Db) { this.db = db; }
  list(search: string, kind: HistoryKind | 'all', offset: number, r: Range = {}): { items: HistoryItem[]; total: number } {
    const text = like(search), from = r.from ?? 0, until = r.until ?? Number.MAX_SAFE_INTEGER; return { items: (this.db.prepare(`SELECT * FROM ${ALL} ORDER BY at DESC, key DESC LIMIT ?5 OFFSET ?6`).all(kind, text, from, until, PAGE, offset) as Row[]).map(item), total: (this.db.prepare(`SELECT COUNT(*) AS n FROM ${ALL}`).get(kind, text, from, until) as Row).n };
  }
  /** Oldest first, the way people read a file. */
  download(search: string, kind: string, format: 'csv' | 'txt', petName: string, r: Range = {}): string {
    const rows = (this.db.prepare(`SELECT * FROM ${ALL} ORDER BY at, key`).all(kind, like(search), r.from ?? 0, r.until ?? Number.MAX_SAFE_INTEGER) as Row[]).map(item);
    return table(rows.map((x) => ({ ...x, title: x.kind === 'chat' && x.title === 'Otter' ? petName : x.title })), format, ['Date', 'Time', 'Kind', 'What', 'Details']);
  }
  count(kind: HistoryKind, title: string, since: number): number { return (this.db.prepare('SELECT COUNT(*) AS n FROM activity WHERE kind=? AND title=? AND at>=?').get(kind, title, since) as Row).n; }
  /** Minutes of focus since a moment. The number stands first in the detail. */
  focused(since: number): number { return (this.db.prepare("SELECT detail FROM activity WHERE kind='focus' AND at>=?").all(since) as Row[]).reduce((n, r) => n + (parseInt(String(r.detail), 10) || 0), 0); }
  add(kind: HistoryKind, title: string, detail = '', at = Date.now()): void { this.db.prepare('INSERT INTO activity (at, kind, ref, title, detail) VALUES (?,?,NULL,?,?)').run(at, kind, title, detail); }
  /** Removes one entry, and returns what puts it back. A look back on the day is removed completely, not only from this list. */
  delete(key: string): (() => void) | null {
    const id = +key.slice(1); if (key[0] === 'm') return take(this.db, 'messages', id);
    const r = this.db.prepare('SELECT kind, ref FROM activity WHERE id=?').get(id) as Row | undefined, own = r?.kind === 'reflect' && r.ref ? take(this.db, 'checkins', r.ref) : null, entry = take(this.db, 'activity', id);
    // Restoring a look back writes its own new entry, so that one is replaced by the original.
    return entry && (() => { if (own) { own(); this.db.prepare("DELETE FROM activity WHERE kind='reflect' AND ref=?").run(r!.ref); } entry(); });
  }
  clear(): void { this.db.exec('DELETE FROM activity; DELETE FROM messages'); }
  prune(before: number): void { this.db.prepare('DELETE FROM activity WHERE at < ?').run(before); }
}
