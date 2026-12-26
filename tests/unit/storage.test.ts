import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, listBackups, openDatabase, replaceDatabase, type Db } from '../../src/storage/database.ts';
import { ReminderService } from '../../src/features/reminders/service.ts';
import { NoteService } from '../../src/features/notes/service.ts';
import type { Reminder } from '../../src/shared/types.ts';

let folder: string, db: Db;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'quibbit-test-')); db = openDatabase(folder).db; vi.useFakeTimers({ now: new Date(2026, 11, 26, 10) }); });
afterEach(() => { vi.useRealTimers(); try { db.close(); } catch { /* already closed by the test */ } rmSync(folder, { recursive: true, force: true }); });

describe('reminder engine', () => {
  const setup = () => { const seen: { due: Reminder[]; missed: boolean }[] = []; return { seen, service: new ReminderService(db, (due, missed) => seen.push({ due, missed })) }; };
  it('announces at the due time, once', () => {
    const { seen, service } = setup(); service.start();
    service.save({ message: 'Meeting', dueAt: Date.now() + 60_000, repeat: 'none' });
    vi.advanceTimersByTime(59_000); expect(seen).toHaveLength(0);
    vi.advanceTimersByTime(1_100); expect(seen).toHaveLength(1); expect(seen[0]).toMatchObject({ missed: false });
    vi.advanceTimersByTime(600_000); expect(seen).toHaveLength(1);
  });
  it('reports reminders missed while closed, and ones shown but never answered', () => {
    const first = setup(); first.service.save({ message: 'A', dueAt: Date.now() + 1000, repeat: 'none' }); first.service.stop();
    vi.setSystemTime(Date.now() + 5 * 3_600_000);
    const second = setup(); second.service.start(); expect(second.seen[0]).toMatchObject({ missed: true }); second.service.stop();
    const third = setup(); third.service.start(); expect(third.seen[0]?.due[0]?.message).toBe('A');
  });
  it('catches up after the clock jumps, as it does after sleep', () => {
    const { seen, service } = setup(); service.save({ message: 'Wake', dueAt: Date.now() + 3 * 3_600_000, repeat: 'none' });
    vi.setSystemTime(Date.now() + 4 * 3_600_000); vi.advanceTimersByTime(16_000); expect(seen).toHaveLength(1);
  });
  it('snoozes, repeats and refuses the past', () => {
    const { service } = setup();
    const daily = service.save({ message: 'Practise', dueAt: Date.now() + 1000, repeat: 'daily' });
    vi.advanceTimersByTime(2000); service.act(daily.id, 'snooze');
    expect(service.list().map((r) => [r.message, r.repeat])).toEqual([['Practise', 'none'], ['Practise', 'daily']]);
    expect(() => service.save({ message: 'x', dueAt: Date.now() - 1, repeat: 'none' })).toThrow(/future/);
  });
});

describe('notes', () => {
  it('undoes a deleted note and keeps its reminder link', () => {
    const notes = new NoteService(db), reminders = new ReminderService(db, () => {});
    const note = notes.saveNote({ title: '100% done_', text: 'body' });
    const r = reminders.save({ message: 'm', dueAt: Date.now() + 1e6, repeat: 'none', noteId: note.id });
    notes.deleteNote(note.id); expect(notes.notes()).toHaveLength(0); expect(reminders.get(r.id).noteId).toBeNull();
    expect(notes.undo()).toBe('Note restored'); expect(reminders.get(r.id).noteId).toBe(note.id); expect(notes.undo()).toBeNull();
    expect(notes.notes('%')).toHaveLength(1); expect(notes.notes('zzz')).toHaveLength(0); reminders.stop();
  });
  it('reorders to-dos', () => { const n = new NoteService(db); n.addTodo('a'); const b = n.addTodo('b'); n.moveTodo(b.id, 'up'); expect(n.todos().map((t) => t.text)).toEqual(['b', 'a']); });
});

describe('database safety', () => {
  it('sets a damaged file aside and restores the last good backup', () => {
    new NoteService(db).saveNote({ title: 'kept', text: '' }); backup(db, folder); db.close();
    writeFileSync(join(folder, 'quibbit.db'), 'this is not a database, it is damaged '.repeat(200));
    for (const x of ['-wal', '-shm']) rmSync(join(folder, `quibbit.db${x}`), { force: true });
    const again = openDatabase(folder); db = again.db;
    expect(again.damaged && existsSync(again.damaged)).toBe(true); expect(new NoteService(db).notes()[0]?.title).toBe('kept');
  });
  it('restores a chosen backup and rejects a wrong file', () => {
    const n = new NoteService(db); n.saveNote({ title: 'one', text: '' }); backup(db, folder); n.saveNote({ title: 'two', text: '' }); db.close();
    replaceDatabase(folder, join(folder, 'backups', listBackups(folder)[0]!.name)); db = openDatabase(folder).db;
    expect(new NoteService(db).notes()).toHaveLength(1);
    const bad = join(folder, 'x.db'); writeFileSync(bad, 'nope'); expect(() => replaceDatabase(folder, bad)).toThrow(/healthy/);
  });
});
