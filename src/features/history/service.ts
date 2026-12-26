/**
 * Everything that happened, newest first. The database fills the activity table itself (see storage/database.ts),
 * so no feature can forget to. Chat messages are read from their own table, never copied, so deleting a chat really deletes it.
 */
import { take, type Db, type Row } from '../../storage/database.ts';
import type { HistoryItem, HistoryKind } from '../../shared/types.ts';

export const PAGE = 25;
const ALL = `(SELECT 'a' || id AS key, at, kind, title, detail, id FROM activity UNION ALL SELECT 'm' || id, at, 'chat', CASE role WHEN 'user' THEN 'You' ELSE 'Otter' END, text, id FROM messages) WHERE (?1 = 'all' OR kind = ?1) AND (title LIKE ?2 ESCAPE '\\' OR detail LIKE ?2 ESCAPE '\\')`;
const like = (search: string) => `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`, item = (r: Row): HistoryItem => ({ key: r.key, at: r.at, kind: r.kind, title: r.title, detail: r.detail });

export class HistoryService {
  private db: Db; constructor(db: Db) { this.db = db; }
  list(search: string, kind: HistoryKind | 'all', offset: number): { items: HistoryItem[]; total: number } {
    const text = like(search); return { items: (this.db.prepare(`SELECT * FROM ${ALL} ORDER BY at DESC, key DESC LIMIT ?3 OFFSET ?4`).all(kind, text, PAGE, offset) as Row[]).map(item), total: (this.db.prepare(`SELECT COUNT(*) AS n FROM ${ALL}`).get(kind, text) as Row).n };
  }
  /** Oldest first, the way people read a file. */
  download(search: string, kind: string, format: 'csv' | 'txt', petName: string): string {
    const rows = (this.db.prepare(`SELECT * FROM ${ALL} ORDER BY at, key`).all(kind, like(search)) as Row[]).map(item).map((r) => ({ ...r, title: r.kind === 'chat' && r.title === 'Otter' ? petName : r.title, when: new Date(r.at) })), two = (n: number) => String(n).padStart(2, '0');
    const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
    if (format === 'txt') { let last = ''; return rows.map((r) => { const d = day(r.when), head = d === last ? '' : `${last ? '\n' : ''}${d}\n`; last = d; return `${head}${time(r.when)}  ${r.title}${r.detail ? `: ${r.detail.replace(/\s*\n\s*/g, ' ')}` : ''}`; }).join('\n') + '\n'; }
    // Spreadsheets run cells that start with these signs, so they are made plain text. The first character tells Excel the file is UTF-8.
    const cell = (t: string) => `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
    return `\uFEFF${[['Date', 'Time', 'Kind', 'What', 'Details'], ...rows.map((r) => [day(r.when), time(r.when), r.kind, r.title, r.detail])].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
  }
  count(kind: HistoryKind, title: string, since: number): number { return (this.db.prepare('SELECT COUNT(*) AS n FROM activity WHERE kind=? AND title=? AND at>=?').get(kind, title, since) as Row).n; }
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
