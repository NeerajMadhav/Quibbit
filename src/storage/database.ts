/**
 * Opens the single local SQLite file, upgrades it, and keeps backups.
 * Does not own: what the tables mean. Each feature reads and writes its own tables.
 */
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Append only: released migrations must never change, or existing users' files would break. */
const migrations = [`
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE TABLE todos (id INTEGER PRIMARY KEY, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE reminders (id INTEGER PRIMARY KEY, message TEXT NOT NULL, due_at INTEGER NOT NULL, time_zone TEXT NOT NULL, repeat TEXT NOT NULL, state TEXT NOT NULL,
    note_id INTEGER REFERENCES notes(id) ON DELETE SET NULL, asked_after INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX reminders_due ON reminders(state, due_at);
  CREATE TABLE messages (id INTEGER PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, card TEXT, via TEXT);
  CREATE TABLE corrections (id INTEGER PRIMARY KEY, said TEXT NOT NULL, better TEXT NOT NULL, why TEXT NOT NULL, origin TEXT NOT NULL, at INTEGER NOT NULL, context TEXT NOT NULL);
  CREATE TABLE sessions (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, style TEXT NOT NULL, level INTEGER NOT NULL, brief TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER, scores TEXT);
  CREATE TABLE attempts (id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, at INTEGER NOT NULL, seconds REAL NOT NULL DEFAULT 0, feedback TEXT NOT NULL);
  CREATE TABLE skills (skill TEXT PRIMARY KEY, level INTEGER NOT NULL, recent TEXT NOT NULL);
  CREATE TABLE lessons (id INTEGER PRIMARY KEY, skill TEXT NOT NULL, passed INTEGER NOT NULL, at INTEGER NOT NULL);
  CREATE TABLE memories (id INTEGER PRIMARY KEY, fact TEXT NOT NULL UNIQUE, source TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE documents (id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE document_chunks (id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE, place TEXT NOT NULL, text TEXT NOT NULL);
  CREATE TABLE usage (day TEXT PRIMARY KEY, requests INTEGER NOT NULL);
`, `
  -- What happened and when. Triggers fill it, so every path that changes something is covered. Deleting an item also removes its words from here.
  CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, ref INTEGER, title TEXT NOT NULL, detail TEXT NOT NULL);
  CREATE INDEX activity_at ON activity(at); CREATE INDEX activity_ref ON activity(kind, ref); CREATE INDEX messages_at ON messages(at);
  INSERT INTO activity (at, kind, ref, title, detail) SELECT created_at, 'note', id, 'Wrote a note', title FROM notes;
  INSERT INTO activity (at, kind, ref, title, detail) SELECT created_at, 'todo', id, 'Added a to-do', text FROM todos;
  INSERT INTO activity (at, kind, ref, title, detail) SELECT created_at, 'memory', id, 'Remembered', fact FROM memories;
  INSERT INTO activity (at, kind, ref, title, detail) SELECT created_at, 'document', id, 'Added a document', name FROM documents;
  INSERT INTO activity (at, kind, ref, title, detail) SELECT due_at, 'reminder', id, 'Finished a reminder', message FROM reminders WHERE state='done';
  INSERT INTO activity (at, kind, ref, title, detail) SELECT a.at, 'practice', s.id, 'Practised', s.topic FROM attempts a JOIN sessions s ON s.id=a.session_id;
  INSERT INTO activity (at, kind, ref, title, detail) SELECT at, 'lesson', id, CASE passed WHEN 1 THEN 'Passed a lesson' ELSE 'Tried a lesson' END, skill FROM lessons;
  CREATE TRIGGER notes_new AFTER INSERT ON notes BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'note', new.id, 'Wrote a note', new.title); END;
  CREATE TRIGGER notes_edit AFTER UPDATE OF title, text ON notes BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'note', new.id, 'Changed a note', new.title); END;
  CREATE TRIGGER notes_gone AFTER DELETE ON notes BEGIN DELETE FROM activity WHERE kind='note' AND ref=old.id; INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'note', NULL, 'Deleted a note', ''); END;
  CREATE TRIGGER todos_new AFTER INSERT ON todos BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'todo', new.id, 'Added a to-do', new.text); END;
  CREATE TRIGGER todos_done AFTER UPDATE OF done ON todos WHEN new.done=1 AND old.done=0 BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'todo', new.id, 'Finished a to-do', new.text); END;
  CREATE TRIGGER todos_gone AFTER DELETE ON todos BEGIN DELETE FROM activity WHERE kind='todo' AND ref=old.id; INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'todo', NULL, 'Deleted a to-do', ''); END;
  CREATE TRIGGER reminders_new AFTER INSERT ON reminders BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'reminder', new.id, 'Set a reminder', new.message); END;
  CREATE TRIGGER reminders_state AFTER UPDATE OF state, due_at ON reminders WHEN new.state<>old.state OR new.due_at<>old.due_at BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'reminder', new.id, CASE WHEN new.state='due' THEN 'Reminded you' WHEN new.state='done' THEN 'Finished a reminder' WHEN new.state='cancelled' THEN 'Cancelled a reminder' ELSE 'Moved a reminder' END, new.message); END;
  CREATE TRIGGER reminders_gone AFTER DELETE ON reminders BEGIN DELETE FROM activity WHERE kind='reminder' AND ref=old.id; INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'reminder', NULL, 'Deleted a reminder', ''); END;
  CREATE TRIGGER memories_new AFTER INSERT ON memories BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'memory', new.id, 'Remembered', new.fact); END;
  CREATE TRIGGER memories_edit AFTER UPDATE OF fact ON memories BEGIN UPDATE activity SET detail=new.fact WHERE kind='memory' AND ref=new.id; END;
  CREATE TRIGGER memories_gone AFTER DELETE ON memories BEGIN DELETE FROM activity WHERE kind='memory' AND ref=old.id; INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'memory', NULL, 'Forgot something', ''); END;
  CREATE TRIGGER documents_new AFTER INSERT ON documents BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'document', new.id, 'Added a document', new.name); END;
  CREATE TRIGGER documents_gone AFTER DELETE ON documents BEGIN DELETE FROM activity WHERE kind='document' AND ref=old.id; INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'document', NULL, 'Deleted a document', ''); END;
  CREATE TRIGGER attempts_new AFTER INSERT ON attempts BEGIN INSERT INTO activity (at, kind, ref, title, detail) SELECT CAST(unixepoch('subsec') * 1000 AS INTEGER), 'practice', id, 'Practised', topic FROM sessions WHERE id=new.session_id; END;
  CREATE TRIGGER sessions_gone AFTER DELETE ON sessions BEGIN DELETE FROM activity WHERE kind='practice' AND ref=old.id; END;
  CREATE TRIGGER lessons_new AFTER INSERT ON lessons BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (CAST(unixepoch('subsec') * 1000 AS INTEGER), 'lesson', new.id, CASE new.passed WHEN 1 THEN 'Passed a lesson' ELSE 'Tried a lesson' END, new.skill); END;
`, `
  -- Learning, recall and growth. Digests are short records of a day's chat, kept after the chat itself is shortened away.
  ALTER TABLE memories ADD COLUMN kind TEXT NOT NULL DEFAULT 'fact';
  CREATE TABLE digests (id INTEGER PRIMARY KEY, period TEXT NOT NULL, start INTEGER NOT NULL, until INTEGER NOT NULL, said INTEGER NOT NULL, topics TEXT NOT NULL, lines TEXT NOT NULL, UNIQUE(period, start));
  CREATE TABLE interests (word TEXT PRIMARY KEY, days INTEGER NOT NULL, last TEXT NOT NULL);
  CREATE TABLE checkins (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, mood INTEGER NOT NULL, good TEXT NOT NULL, next TEXT NOT NULL);
  CREATE TABLE reviews (id INTEGER PRIMARY KEY, front TEXT NOT NULL UNIQUE, back TEXT NOT NULL, due_at INTEGER NOT NULL, step INTEGER NOT NULL);
  CREATE TRIGGER checkins_new AFTER INSERT ON checkins BEGIN INSERT INTO activity (at, kind, ref, title, detail) VALUES (new.at, 'reflect', new.id, 'Looked back on the day', new.good); END;
`, `
  -- What is learned from behaviour: suggestions offered and accepted, and from when a removed routine counts again.
  CREATE TABLE habits (key TEXT PRIMARY KEY, seen INTEGER NOT NULL, taken INTEGER NOT NULL, since INTEGER NOT NULL);
`, `
  -- The day a monthly reminder belongs to. The 31st becomes the 28th in February, and must return to the 31st in March.
  ALTER TABLE reminders ADD COLUMN day INTEGER;
`, `
  -- The otter's own diary, and practice topics that the person added.
  CREATE TABLE deeds (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, until INTEGER NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL);
  CREATE INDEX deeds_at ON deeds(at);
  CREATE TABLE topics (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, style TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(topic, style));
`, `
  -- When a reminder was set, and for which time its heads-up was already given.
  ALTER TABLE reminders ADD COLUMN set_at INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE reminders ADD COLUMN told_for INTEGER NOT NULL DEFAULT 0;
`, `
  -- How the otter grows with this person, and what they taught it.
  CREATE TABLE growth (key TEXT PRIMARY KEY, n REAL NOT NULL, at INTEGER NOT NULL);
  CREATE TABLE phrases (id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, say TEXT NOT NULL, kind TEXT NOT NULL, does TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
`, `
  -- Good AI answers to general questions, to be used again. See ai/cache.ts.
  CREATE TABLE answers (kind TEXT NOT NULL, mark TEXT NOT NULL, model TEXT NOT NULL, via TEXT NOT NULL, text TEXT NOT NULL, used INTEGER NOT NULL, times INTEGER NOT NULL, UNIQUE(kind, mark, model));
`, `
  -- Which part of the chat a message belongs to: general, practice or talk. Talks are kept apart from everything else.
  ALTER TABLE messages ADD COLUMN room TEXT NOT NULL DEFAULT 'general';
  CREATE INDEX messages_by_room ON messages (room, id);
  CREATE TABLE paths (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, style TEXT NOT NULL, steps TEXT NOT NULL, created_at INTEGER NOT NULL);
`];

export type Db = DatabaseSync;
export type Row = Record<string, any>;

export interface OpenResult { db: Db; damaged: string | null }

const KEEP = 7;
const stamp = (at = new Date()) => at.toISOString().replace(/[:.]/g, '-').slice(0, 19);

function healthy(file: string): boolean {
  try {
    const db = new DatabaseSync(file, { readOnly: true });
    try { return (db.prepare('PRAGMA quick_check').get() as Row).quick_check === 'ok' && (db.prepare('PRAGMA user_version').get() as Row).user_version <= migrations.length; } finally { db.close(); }
  } catch { return false; }
}

/** What is inside a backup, so people see what they are about to bring in. */
export interface Inside { address: string | null; counts: Record<'messages' | 'notes' | 'todos' | 'reminders' | 'memories' | 'documents' | 'attempts', number>; petName: string | null; mode: string | null }
function newer(file: string): boolean { try { const db = new DatabaseSync(file, { readOnly: true }); try { return (db.prepare('PRAGMA user_version').get() as Row).user_version > migrations.length && Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='reminders'").get()); } finally { db.close(); } } catch { return false; } }
/** Makes sure a file really is a Quibbit backup, before it replaces anything. */
export function checkBackup(file: string): Inside {
  if (newer(file)) throw new Error('That file comes from a newer Quibbit. Update Quibbit on this computer first, then import it again. Nothing was changed.');
  const wrong = new Error('That file is not a healthy Quibbit backup. Nothing was changed.'); if (!healthy(file)) throw wrong;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const has = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Row[]).map((r) => r.name)), version = (db.prepare('PRAGMA user_version').get() as Row).user_version as number;
    if (version < 1 || !['settings', 'notes', 'todos', 'reminders', 'messages', 'memories'].every((t) => has.has(t))) throw wrong;
    const setting = (key: string) => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(key) as Row | undefined, v = r ? parsed<unknown>(r.value, null) : null; return typeof v === 'string' ? v : null; }, n = (t: string) => (has.has(t) ? ((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as Row).n as number) : 0);
    return { address: setting('onlineBaseUrl'), petName: setting('petName'), mode: setting('mode'), counts: { messages: n('messages'), notes: n('notes'), todos: n('todos'), reminders: n('reminders'), memories: n('memories'), documents: n('documents'), attempts: n('attempts') } };
  } finally { db.close(); }
}
/** Reads stored JSON. One unreadable row must not hide all the others. */
export function parsed<T>(text: unknown, otherwise: T): T { try { return (JSON.parse(String(text)) as T) ?? otherwise; } catch { return otherwise; } }

export function openDatabase(folder: string): OpenResult {
  mkdirSync(join(folder, 'backups'), { recursive: true });
  const file = join(folder, 'quibbit.db');
  let damaged: string | null = null;
  if (existsSync(file) && statSync(file).size > 0 && !healthy(file)) {
    // Keep the damaged file: it may still be recoverable by hand.
    damaged = join(folder, `damaged-${stamp()}.db`);
    renameSync(file, damaged);
    for (const extra of ['-wal', '-shm']) rmSync(file + extra, { force: true });
    const last = listBackups(folder).find((b) => healthy(join(folder, 'backups', b.name)));
    if (last) copyFileSync(join(folder, 'backups', last.name), file);
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA secure_delete = ON');
  const version = (db.prepare('PRAGMA user_version').get() as Row).user_version as number;
  if (version > 0 && version < migrations.length) backup(db, folder, `before-v${migrations.length}`);
  for (let v = version; v < migrations.length; v++) transaction(db, () => { db.exec(migrations[v]!); db.exec(`PRAGMA user_version = ${v + 1}`); });
  return { db, damaged };
}

export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; } catch (error) { try { db.exec('ROLLBACK'); } catch { /* A full disk already rolled it back. The first error is the one that matters. */ } throw error; }
}

/** SQLite gives the number of a deleted last row to the next new one. Then a restored row needs a new number, or it would be lost. */
export const vacant = (db: Db, table: string, id: number): boolean => !db.prepare(`SELECT 1 FROM ${table} WHERE rowid=?`).get(id);

/** Deletes one row and returns what puts it back exactly as it was. `table` is always a name from this code, never from a window. */
export function take(db: Db, table: 'reminders' | 'memories' | 'interests' | 'activity' | 'messages' | 'checkins' | 'reviews' | 'corrections', id: number): (() => void) | null {
  const row = db.prepare(`SELECT rowid AS rowid_, * FROM ${table} WHERE rowid=?`).get(id) as Row | undefined; if (!row) return null; const { rowid_: _r, ...rest } = row; db.prepare(`DELETE FROM ${table} WHERE rowid=?`).run(id);
  return () => { if ('id' in rest && !vacant(db, table, id)) delete rest.id; const names = Object.keys(rest); db.prepare(`INSERT OR IGNORE INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`).run(...(Object.values(rest) as string[])); };
}

export function backup(db: Db, folder: string, tag = stamp()): string {
  const target = join(folder, 'backups', `quibbit-${tag}.db`);
  rmSync(target, { force: true });
  db.prepare('VACUUM INTO ?').run(target);
  for (const old of listBackups(folder).slice(KEEP)) rmSync(join(folder, 'backups', old.name), { force: true });
  return target;
}

export function dailyBackup(db: Db, folder: string, now = Date.now()): void {
  const last = listBackups(folder)[0];
  if (!last || now - last.at > 20 * 3_600_000) backup(db, folder);
}

export function listBackups(folder: string): { name: string; at: number }[] {
  const dir = join(folder, 'backups');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => /^quibbit-[\w-]+\.db$/.test(n)).map((name) => ({ name, at: statSync(join(dir, name)).mtimeMs })).sort((a, b) => b.at - a.at);
}

/** Changes a copy before it is brought in: drops settings that only fit the old computer, and sets others. */
export function adapt(file: string, drop: string[], set: Record<string, unknown>): void {
  const db = new DatabaseSync(file); try { for (const k of drop) db.prepare('DELETE FROM settings WHERE key=?').run(k); for (const [k, v] of Object.entries(set)) db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v)); db.exec('PRAGMA journal_mode = DELETE'); } finally { db.close(); }
}

/** Replaces the live file. The caller must have closed the database and must reopen it. */
export function replaceDatabase(folder: string, source: string): void {
  checkBackup(source);
  // Copied beside the old file first, so a full disk cannot leave half a file.
  const file = join(folder, 'quibbit.db'), fresh = `${file}.new`; try { copyFileSync(source, fresh); } catch (error) { rmSync(fresh, { force: true }); throw error; }
  for (const extra of ['-wal', '-shm']) rmSync(file + extra, { force: true });
  renameSync(fresh, file);
}
