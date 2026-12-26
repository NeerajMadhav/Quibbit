/** Notes and to-dos, with one-step undo for anything deleted. */
import { transaction, vacant, type Db, type Row } from '../../storage/database.ts';
import type { Note, Todo } from '../../shared/types.ts';

const toNote = (r: Row): Note => ({ id: r.id, title: r.title, text: r.text, createdAt: r.created_at, updatedAt: r.updated_at });
const toTodo = (r: Row): Todo => ({ id: r.id, text: r.text, done: Boolean(r.done), position: r.position, createdAt: r.created_at });

export class NoteService {
  private undoLast: { label: string; run: () => void } | null = null;
  private db: Db;
  constructor(db: Db) { this.db = db; }

  notes(search = ''): Note[] {
    const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    return this.db.prepare("SELECT * FROM notes WHERE title LIKE ? ESCAPE '\\' OR text LIKE ? ESCAPE '\\' ORDER BY updated_at DESC").all(like, like).map(toNote);
  }
  saveNote(n: { id?: number | undefined; title: string; text: string }, now = Date.now()): Note {
    if (n.id) { if (!this.db.prepare('UPDATE notes SET title=?, text=?, updated_at=? WHERE id=?').run(n.title, n.text, now, n.id).changes) throw new Error('That note no longer exists.'); }
    const id = n.id ?? Number(this.db.prepare('INSERT INTO notes (title, text, created_at, updated_at) VALUES (?,?,?,?)').run(n.title, n.text, now, now).lastInsertRowid);
    return toNote(this.db.prepare('SELECT * FROM notes WHERE id=?').get(id) as Row);
  }
  deleteNote(id: number): void {
    const r = this.db.prepare('SELECT * FROM notes WHERE id=?').get(id) as Row | undefined; if (!r) return;
    const linked = this.db.prepare('SELECT id FROM reminders WHERE note_id=?').all(id) as Row[];
    this.db.prepare('DELETE FROM notes WHERE id=?').run(id);
    this.remember('Note restored', () => transaction(this.db, () => {
      const back = this.db.prepare('INSERT INTO notes (id, title, text, created_at, updated_at) VALUES (?,?,?,?,?)').run(vacant(this.db, 'notes', id) ? id : null, r.title, r.text, r.created_at, r.updated_at).lastInsertRowid;
      for (const l of linked) this.db.prepare('UPDATE reminders SET note_id=? WHERE id=?').run(back, l.id);
    }));
  }

  todos(): Todo[] { return this.db.prepare('SELECT * FROM todos ORDER BY done, position').all().map(toTodo); }
  addTodo(text: string): Todo {
    const top = (this.db.prepare('SELECT COALESCE(MAX(position),0)+1 AS p FROM todos').get() as Row).p;
    const id = this.db.prepare('INSERT INTO todos (text, position, created_at) VALUES (?,?,?)').run(text, top, Date.now()).lastInsertRowid;
    return toTodo(this.db.prepare('SELECT * FROM todos WHERE id=?').get(id) as Row);
  }
  editTodo(id: number, text: string): void { if (!this.db.prepare('UPDATE todos SET text=? WHERE id=?').run(text, id).changes) throw new Error('That to-do no longer exists.'); this.db.prepare("UPDATE activity SET detail=? WHERE kind='todo' AND ref=?").run(text, id); }
  toggleTodo(id: number): void { if (!this.db.prepare('UPDATE todos SET done = 1 - done WHERE id=?').run(id).changes) throw new Error('That to-do no longer exists.'); }
  moveTodo(id: number, direction: 'up' | 'down'): void {
    const list = this.todos().filter((t) => !t.done), at = list.findIndex((t) => t.id === id), other = list[at + (direction === 'up' ? -1 : 1)], me = list[at];
    if (!me || !other) return;
    transaction(this.db, () => { const set = this.db.prepare('UPDATE todos SET position=? WHERE id=?'); set.run(other.position, me.id); set.run(me.position, other.id); });
  }
  deleteTodo(id: number): void {
    const r = this.db.prepare('SELECT * FROM todos WHERE id=?').get(id) as Row | undefined; if (!r) return;
    this.db.prepare('DELETE FROM todos WHERE id=?').run(id);
    this.remember('To-do restored', () => { this.db.prepare('INSERT INTO todos (id, text, done, position, created_at) VALUES (?,?,?,?,?)').run(vacant(this.db, 'todos', id) ? id : null, r.text, r.done, r.position, r.created_at); });
  }

  remember(label: string, run: () => void): void { if (this.group) this.group.push(run); else this.undoLast = { label, run }; }
  private group: (() => void)[] | null = null;
  /** Several changes that one undo reverses. */
  together(label: string, work: () => void): void { const all: (() => void)[] = (this.group = []); try { transaction(this.db, work); } finally { this.group = null; } this.remember(label, () => all.reverse().forEach((run) => run())); }
  undo(): string | null { const u = this.undoLast; this.undoLast = null; if (!u) return null; u.run(); return u.label; }
}
