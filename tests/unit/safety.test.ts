/** Limits, checks and failures: what happens when something is asked too often, sent wrongly, or breaks. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Limits } from '../../src/main/limits.ts';
import { log, openLog } from '../../src/main/log.ts';
import { readable } from '../../src/shared/errors.ts';
import { calls, defaultSettings } from '../../src/shared/contract.ts';
import { Pace, waitFrom } from '../../src/ai/providers/pace.ts';
import { ollamaModels, online, onlineModels } from '../../src/ai/providers/http.ts';
import { Downloader } from '../../src/ai/local-models.ts';
import { ModelError } from '../../src/ai/provider.ts';
import { ModelRouter } from '../../src/ai/router.ts';
import { backup, checkBackup, openDatabase, replaceDatabase, take, transaction, type Db } from '../../src/storage/database.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { MemoryService } from '../../src/features/memory/service.ts';
import { DocumentService } from '../../src/features/documents/service.ts';
import { CoachService } from '../../src/features/coach/service.ts';
import { ConversationService } from '../../src/features/conversation/service.ts';
import type { ChatMessage } from '../../src/shared/types.ts';

let folder: string, db: Db;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'quibbit-safe-')); db = openDatabase(folder).db; });
afterEach(() => { vi.useRealTimers(); try { db.close(); } catch { /* closed by the test */ } rmSync(folder, { recursive: true, force: true }); });

describe('limits on calls', () => {
  it('stops a flood, says how long to wait, and lets it through again later', () => {
    let now = 1000; const l = new Limits(() => now); for (let i = 0; i < 40; i++) { expect(l.start('panel', 'chat.send')).toBeNull(); now += 100; }
    expect(l.start('panel', 'chat.send')).toBe('That was a lot at once. Try again in 56 seconds.'); expect(l.start('pet', 'chat.send')).toBeNull(); expect(l.start('panel', 'notes.save')).toBeNull(); now += 57_000; expect(l.start('panel', 'chat.send')).toBeNull();
  });
  it('never limits stopping, and leaves room for a live microphone', () => { const l = new Limits(() => 5); for (let i = 0; i < 20_000; i++) for (const n of ['chat.stop', 'voice.stop', 'pet.drag'] as const) if (l.start('pet', n)) throw new Error(n); for (let i = 0; i < 16 * 60; i++) expect(l.start('pet', 'audio.chunk')).toBeNull(); });
  it('runs a dialog or a score only once at a time', () => { const l = new Limits(); expect(l.start('panel', 'data.export')).toBeNull(); expect(l.start('panel', 'data.export')).toMatch(/still busy/); l.done('data.export'); expect(l.start('panel', 'data.export')).toBeNull(); });
  it('is not stuck when the clock is set back', () => { let now = 1e9; const l = new Limits(() => now); for (let i = 0; i < 40; i++) l.start('panel', 'chat.send'); now -= 5e8; expect(l.start('panel', 'chat.send')).toBeNull(); });
});

describe('checks on input', () => {
  it('drops invisible characters and refuses empty or impossible values', () => {
    expect(calls['notes.save'].parse({ title: ' A\u0000b\u0007 ', text: 'x\ny\u0000' })).toEqual({ title: 'Ab', text: 'x\ny' }); expect(calls['todos.add'].safeParse({ text: '\u0000\u0001 ' }).success).toBe(false);
    expect(calls['reminders.save'].safeParse({ message: 'a', dueAt: 9e15, repeat: 'none' }).error?.issues[0]?.message).toBe('Use a date before the year 2100.'); expect(calls['reminders.save'].safeParse({ message: 'a', dueAt: Number.NaN, repeat: 'none' }).success).toBe(false);
    for (const key of ['short', 'has a space in it', 'line\nbreak-key', 'ключ-ключ-ключ']) expect(calls['engine.setKey'].safeParse({ key }).success, key).toBe(false); expect(calls['engine.setKey'].safeParse({ key: ' sk-or-v1-0123456789 ' }).data).toEqual({ key: 'sk-or-v1-0123456789' });
    expect(calls['history.download'].safeParse({ search: '', kind: 'everything', format: 'csv' }).success).toBe(false);
  });
});

describe('words for failures', () => {
  it('explains what a person can fix, and hides the rest', () => {
    const e = (code: string) => Object.assign(new Error('EFOO C:\\Users\\x'), { code }); expect(readable(e('ENOSPC'))).toMatch(/disk is full/); expect(readable(e('EBUSY'))).toMatch(/in use/); expect(readable(e('EWHAT'))).toBe('Something went wrong. Please try again.');
    expect(readable(Object.assign(new Error('database or disk is full'), { code: 'ERR_SQLITE_ERROR', errcode: 13 }))).toMatch(/disk is full/); expect(readable(new TypeError('x is undefined'))).toBe('Something went wrong. Please try again.'); expect(readable('odd')).toBe('Something went wrong. Please try again.');
    expect(readable(new Error('Pick a time in the future.'))).toBe('Pick a time in the future.'); expect(readable(new ModelError('slow', 'Too slow.'))).toBe('Too slow.');
  });
});

describe('online service', () => {
  let server: Server, base: string, asked: number, reply: (res: ServerResponse, req: IncomingMessage) => void, counted: number;
  beforeEach(async () => { asked = counted = 0; server = createServer((req, res) => { req.resume(); req.on('end', () => { asked++; reply(res, req); }); }); await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`; });
  afterEach(() => { server.closeAllConnections(); server.close(); });
  const say = (t: string) => `data: {"choices":[{"delta":{"content":"${t}"}}]}\n\n`, ask = (model = 'm', heard: string[] = []) => online({ base, model, key: 'k', noCollection: true, onRequest: () => counted++ }).chat({ messages: [], maxTokens: 5, temperature: 0, signal: new AbortController().signal }, (t) => heard.push(t));
  it('tries a short hiccup once more, and counts both requests', async () => { reply = (res) => { if (asked === 1) { res.statusCode = 503; res.end(); } else res.end(say('Hi')); }; expect(await ask()).toBe('Hi'); expect([asked, counted]).toEqual([2, 2]); });
  it('gives up after the second try', async () => { reply = (res) => { res.statusCode = 500; res.end(); }; await expect(ask()).rejects.toMatchObject({ kind: 'busy' }); expect(asked).toBe(2); });
  it('never starts again once words were shown', async () => { const heard: string[] = []; reply = (res) => { res.write(say('Half')); setTimeout(() => res.destroy(), 30); }; await expect(ask('m', heard)).rejects.toMatchObject({ kind: 'offline' }); expect(asked).toBe(1); expect(heard).toEqual(['Half']); });
  it('waits as long as the service asks, without sending anything', async () => {
    reply = (res) => { res.statusCode = 429; res.setHeader('x-ratelimit-reset', String(Date.now() + 300_000)); res.end(); };
    await expect(ask()).rejects.toMatchObject({ kind: 'limit', message: expect.stringContaining('5 minutes') }); await expect(ask()).rejects.toMatchObject({ kind: 'limit' }); expect([asked, counted]).toEqual([1, 1]); reply = (res) => res.end(say('Other')); expect(await ask('another')).toBe('Other');
  });
  it('calls a garbled reply garbled, not offline', async () => { reply = (res) => res.end('data: {"choices": oops\n\n'); await expect(ask()).rejects.toMatchObject({ kind: 'bad-reply' }); reply = (res) => res.end('data: {"choices":[{"delta":{"content":42}}]}\n\n'); await expect(ask()).rejects.toMatchObject({ kind: 'bad-reply' }); });
  it('keeps the sensible entries of a model list, asks once, and explains a broken one', async () => {
    reply = (res) => res.end(JSON.stringify({ data: [{ id: 'a:free', name: 'A' }, { id: 5 }, null, { id: 'b' }] })); expect((await onlineModels(base)).map((m) => m.id)).toEqual(['a:free', 'b']); await onlineModels(base); expect(asked).toBe(1);
    reply = (res) => res.end('<html>'); await expect(onlineModels(`${base}/other`)).rejects.toMatchObject({ kind: 'offline' }); reply = (res) => res.end('{"models":[{"name":"q"},{"x":1}]}'); expect(await ollamaModels(base)).toEqual(['q']); reply = (res) => res.end('null'); expect(await ollamaModels(base)).toEqual([]);
  });
  it('reads every way a service says when to come back', () => { const h = (o: Record<string, string>) => waitFrom(new Headers(o), 1_800_000_000_000); expect(h({ 'retry-after': '7' })).toBe(7000); expect(h({ 'x-ratelimit-reset': '1800000060000' })).toBe(60_000); expect(h({ 'x-ratelimit-reset': '1800000060' })).toBe(60_000); expect(h({})).toBe(20_000); expect(h({ 'retry-after': 'soon' })).toBe(20_000); expect(h({ 'retry-after': '99999999' })).toBe(86_400_000); });
  it('stays below twenty free requests a minute', () => { let now = 0; const p = new Pace(() => now); for (let i = 0; i < 18; i++) p.ask('m', true); expect(() => p.ask('m', true)).toThrow(/needs a rest/); expect(() => p.ask('paid', false)).not.toThrow(); now = 61_000; expect(() => p.ask('m', true)).not.toThrow(); });
  it('keeps what a cut-off download already has, and finishes it next time', async () => {
    const data = Buffer.from('bytes-'.repeat(20_000)), said: (string | undefined)[] = [], entry = { id: 't', label: 't', url: `${base}/t`, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), note: '', minMemoryGb: 1 }, d = new Downloader(join(folder, 'm'), (p) => said.push(p.error), [entry]);
    reply = (res) => { res.setHeader('content-length', data.length); res.write(data.subarray(0, 50_000)); setTimeout(() => res.destroy(), 60); }; expect(await d.fetch('t')).toBe(false); expect(said.at(-1)).toMatch(/press Continue/); expect(d.busy).toBe(false); expect(statSync(join(folder, 'm', 't.gguf.part')).size).toBeGreaterThan(0);
    reply = (res, req) => { res.statusCode = 206; res.end(data.subarray(Number(/bytes=(\d+)-/.exec(req.headers.range!)![1]))); }; expect(await d.fetch('t')).toBe(true); expect(existsSync(join(folder, 'm', 't.gguf'))).toBe(true);
  });
});

describe('data that is wrong or cannot be written', () => {
  it('accepts only real backups, and leaves the current data alone otherwise', () => {
    new NoteService(db).saveNote({ title: 'Keep', text: '' }); const good = backup(db, folder, 'good'); expect(checkBackup(good)).toMatchObject({ address: null, counts: { notes: 1 } });
    const text = join(folder, 'x.db'), other = join(folder, 'other.db'), empty = join(folder, 'empty.db'); writeFileSync(text, 'not a database at all'); writeFileSync(empty, ''); const o = new DatabaseSync(other); o.exec('CREATE TABLE music (id INTEGER); PRAGMA user_version = 3'); o.close();
    db.close(); for (const bad of [text, other, empty, join(folder, 'missing.db')]) expect(() => replaceDatabase(folder, bad), bad).toThrow(/not a healthy Quibbit backup/); db = openDatabase(folder).db; expect(new NoteService(db).notes()).toHaveLength(1);
  });
  it('tells which online address a backup brings along', () => { db.prepare('INSERT INTO settings VALUES (?,?)').run('onlineBaseUrl', '"https://other.example/v1"'); expect(checkBackup(backup(db, folder, 'moved')).address).toBe('https://other.example/v1'); });
  it('brings a deleted item back even when its number was used again', () => {
    const n = new NoteService(db), a = n.addTodo('first'); n.deleteTodo(a.id); expect(n.addTodo('second').id).toBe(a.id); expect(n.undo()).toBe('To-do restored'); expect(n.todos().map((t) => t.text).sort()).toEqual(['first', 'second']);
    const x = n.saveNote({ title: 'one', text: '' }); n.deleteNote(x.id); n.saveNote({ title: 'two', text: '' }); n.undo(); expect(n.notes()).toHaveLength(2);
    const m = new MemoryService(db); m.save(undefined, 'They like tea'); const back = take(db, 'memories', m.list()[0]!.id)!; m.save(undefined, 'They like rain'); back(); expect(m.list()).toHaveLength(2);
  });
  it('reports the first error when the undoing fails too', () => { expect(() => transaction(db, () => { db.exec('ROLLBACK'); throw new Error('disk is full'); })).toThrow('disk is full'); });
  it('shows the rest when one stored row is unreadable', () => {
    const router = new ModelRouter({ settings: () => defaultSettings, key: async () => null, builtin: () => { throw new Error(); }, ollama: () => { throw new Error(); }, server: () => { throw new Error(); }, online: () => { throw new Error(); }, modelPath: () => null }), coach = new CoachService(db, router, new DocumentService(db));
    db.exec("INSERT INTO sessions (id, topic, style, level, brief, started_at) VALUES (1,'Tea','casual',2,'{broken',9999999999999); INSERT INTO attempts (session_id, at, feedback) VALUES (1,1,'{}'),(1,2,'nope'); INSERT INTO skills VALUES ('pace',3,'[')");
    expect(coach.session()).toMatchObject({ topic: 'Tea', attempts: [] }); expect(coach.session()!.brief.points.length).toBeGreaterThan(0); expect(coach.progress().skills).toHaveLength(6);
  });
  it('keeps the reminder clock running after the data was unreadable for a while', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 10) }); const seen: string[] = []; let broken = false; const flaky = new Proxy(db, { get: (t, k) => k === 'prepare' ? (q: string) => { if (broken) throw new Error('disk I/O error'); return t.prepare(q); } : Reflect.get(t, k) }) as Db, r = new ReminderService(flaky, (due) => seen.push(...due.map((d) => d.message)));
    r.save({ message: 'Call home', dueAt: Date.now() + 20_000, repeat: 'none' }); broken = true; for (let i = 0; i < 4; i++) try { vi.advanceTimersByTime(15_000); } catch { /* The app writes this to its log. */ } expect(seen).toEqual([]); broken = false; vi.advanceTimersByTime(16_000); expect(seen).toEqual(['Call home']); r.stop();
  });
});

describe('a message that fails', () => {
  it('is explained in the chat, and the ones after it are still answered', async () => {
    const out: ChatMessage[] = [], failed: unknown[] = []; let gate!: () => void; const hold = new Promise<void>((r) => (gate = r)); let n = 0;
    const router = new ModelRouter({ settings: () => defaultSettings, key: async () => null, builtin: () => ({ id: 'builtin', local: true, chat: async (_r, on) => { n++; if (n === 1) await hold; on('Nice to hear that.'); return 'Nice to hear that.'; } }), ollama: () => { throw new Error(); }, server: () => { throw new Error(); }, online: () => { throw new Error(); }, modelPath: () => ({ path: 'x', basic: true, label: 'm' }) });
    const notes = new NoteService(db); notes.addTodo = () => { throw Object.assign(new Error('database or disk is full'), { code: 'ERR_SQLITE_ERROR', errcode: 13 }); };
    const chat = new ConversationService({ db, reminders: new ReminderService(db, () => {}), notes, memory: new MemoryService(db), router, settings: () => defaultSettings, out: { message: (m) => out.push(m), partial: () => {}, idle: () => {}, changed: () => {}, speak: () => {}, practice: () => {}, perform: () => {}, face: () => {}, feeling: () => 'playful', care: () => '', breathe: () => {}, focus: () => '', adjust: () => {}, mistake: () => null, rename: () => {}, failed: (e) => failed.push(e) } });
    const first = chat.handle('My cousin visited our old village last weekend'); await new Promise((r) => setTimeout(r, 20)); const second = chat.handle('add milk to my to-do list'), third = chat.handle('what time is it'); gate(); await Promise.all([first, second, third]);
    expect(failed).toHaveLength(1); const said = out.filter((m) => m.role === 'assistant'); expect(said).toHaveLength(3); expect(said[1]).toMatchObject({ text: 'The disk is full. Free some space, then try again.', card: { type: 'problem' } }); expect(said[2]!.text).not.toMatch(/disk/);
  });
});

describe('the log', () => {
  it('writes the same trouble only so often, and starts a new page when it is long', () => {
    const at = join(folder, 'logs'); openLog(at); for (let i = 0; i < 500; i++) log('warn', 'same-thing'); expect(readFileSync(join(at, 'quibbit.log'), 'utf8').trim().split('\n')).toHaveLength(30);
    for (let i = 0; i < 80; i++) log('info', `page-${i}`, { filler: 'x'.repeat(20_000) }); expect(existsSync(join(at, 'quibbit.log.old'))).toBe(true); expect(statSync(join(at, 'quibbit.log')).size).toBeLessThan(1_100_000);
  });
});
