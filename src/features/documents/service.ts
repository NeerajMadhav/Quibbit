/** Stores imported documents and their sections. Deleting one removes everything derived from it. */
import { parsed, transaction, type Db, type Row } from '../../storage/database.ts';
import type { DocumentInfo } from '../../shared/types.ts';
import { takeover } from '../../ai/guard.ts';
import { split, type Section } from './sections.ts';

export class DocumentService {
  private db: Db; constructor(db: Db) { this.db = db; }
  list(): DocumentInfo[] { return (this.db.prepare('SELECT d.id, d.name, d.kind, d.created_at, COUNT(c.id) AS sections FROM documents d LEFT JOIN document_chunks c ON c.document_id=d.id GROUP BY d.id ORDER BY d.created_at DESC').all() as Row[]).map((r) => ({ id: r.id, name: r.name, kind: r.kind, sections: r.sections, createdAt: r.created_at })); }
  text(id: number): string { const r = this.db.prepare('SELECT text FROM documents WHERE id=?').get(id) as Row | undefined; if (!r) throw new Error('That document no longer exists.'); return r.text; }
  sections(id: number): Section[] { return (this.db.prepare('SELECT place, text FROM document_chunks WHERE document_id=? ORDER BY id').all(id) as Row[]).map((r) => ({ place: r.place, text: r.text })); }
  add(name: string, kind: DocumentInfo['kind'], text: string): DocumentInfo {
    const id = transaction(this.db, () => { const n = Number(this.db.prepare('INSERT INTO documents (name, kind, text, created_at) VALUES (?,?,?,?)').run(name, kind, text, Date.now()).lastInsertRowid); this.store(n, text); return n; });
    return this.list().find((d) => d.id === id)!;
  }
  update(id: number, text: string): void { this.text(id); transaction(this.db, () => { this.db.prepare('UPDATE documents SET text=? WHERE id=?').run(text, id); this.db.prepare('DELETE FROM document_chunks WHERE document_id=?').run(id); this.store(id, text); }); }
  /** Practice built from a document quotes it, so those sessions go too. */
  delete(id: number): void { transaction(this.db, () => { const name = (this.db.prepare('SELECT name FROM documents WHERE id=?').get(id) as Row | undefined)?.name; if (!name) return; for (const s of this.db.prepare('SELECT id, brief FROM sessions').all() as Row[]) { const b = parsed<{ origin?: string; documentId?: number }>(s.brief, {}); if (b.origin === 'document' && b.documentId === id) this.db.prepare('DELETE FROM sessions WHERE id=?').run(s.id); } this.db.prepare('DELETE FROM documents WHERE id=?').run(id); }); }
  private store(id: number, text: string): void { const add = this.db.prepare('INSERT INTO document_chunks (document_id, place, text) VALUES (?,?,?)'); for (const s of split(text)) if (!takeover(s.text)) add.run(id, s.place, s.text); }
}
