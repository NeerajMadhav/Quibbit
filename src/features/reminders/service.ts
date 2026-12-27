/**
 * Stores reminders and announces them on time, including any missed while the app was closed.
 * Depends only on the database and the clock, never on AI or speech.
 */
import type { Db, Row } from '../../storage/database.ts';
import type { Reminder, Repeat } from '../../shared/types.ts';
import { nextRepeat, noteText } from './parse.ts';

const toReminder = (r: Row): Reminder => ({ id: r.id, message: r.message, dueAt: r.due_at, repeat: r.repeat, state: r.state, noteId: r.note_id });
/** Re-checking at least this often catches sleep, clock changes and time-zone travel. */
const RECHECK = 15_000;

export class ReminderService {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private db: Db; private announce: (due: Reminder[], missed: boolean) => void; private now: () => number;
  constructor(db: Db, announce: (due: Reminder[], missed: boolean) => void, now: () => number = Date.now) { this.db = db; this.announce = announce; this.now = now; }

  list(): Reminder[] { return this.db.prepare("SELECT * FROM reminders WHERE state IN ('scheduled','due') ORDER BY due_at").all().map(toReminder); }
  get(id: number): Reminder { const r = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id); if (!r) throw new Error('That reminder no longer exists.'); return toReminder(r as Row); }

  save(input: { id?: number | undefined; message: string; dueAt: number; repeat: Repeat; noteId?: number | null; monthDay?: number | undefined }): Reminder {
    if (input.dueAt <= this.now()) throw new Error('Pick a time in the future.');
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let id = input.id, day: number | null = input.repeat === 'monthly' ? input.monthDay ?? new Date(input.dueAt).getDate() : null;
    // Changing only the words of a monthly reminder keeps the day it really belongs to.
    if (id) { const was = this.get(id); if (day && was.repeat === 'monthly' && was.dueAt === input.dueAt) day = this.day(id) ?? day; this.db.prepare("UPDATE reminders SET message=?, due_at=?, repeat=?, time_zone=?, day=?, state='scheduled' WHERE id=?").run(input.message, input.dueAt, input.repeat, zone, day, id); }
    else id = Number(this.db.prepare("INSERT INTO reminders (message, due_at, time_zone, repeat, state, note_id, day) VALUES (?,?,?,?,'scheduled',?,?)").run(input.message, input.dueAt, zone, input.repeat, input.noteId ?? null, day).lastInsertRowid);
    const saved = this.get(id); this.keepNote(saved, false); this.schedule(); return saved;
  }
  /** The note made together with a reminder tells its time, so it changes with it. A note someone has written in is left alone. */
  private keepNote(r: Reminder, cancelled: boolean): void { if (r.noteId) this.db.prepare("UPDATE notes SET title=?, text=? WHERE id=? AND (text LIKE 'Reminder for %' OR text LIKE 'Cancelled reminder for %')").run(r.message, cancelled ? noteText(r.dueAt, r.repeat).replace('Reminder', 'Cancelled reminder') : noteText(r.dueAt, r.repeat), r.noteId); }
  /** The nudge ten minutes before something belongs to it, so both move and go together. */
  nudgeOf(r: Reminder): Reminder | undefined { return this.list().find((x) => x.id !== r.id && x.message.startsWith(`${r.message} (in `)); }

  private day(id: number): number | undefined { return ((this.db.prepare('SELECT day FROM reminders WHERE id=?').get(id) as Row | undefined)?.day as number | null) ?? undefined; }

  act(id: number, action: 'done' | 'snooze' | 'later' | 'cancel'): void {
    const r = this.get(id), now = this.now();
    if (action === 'cancel') { this.db.prepare("UPDATE reminders SET state='cancelled' WHERE id=?").run(id); this.keepNote(r, true); }
    else if (action === 'done') {
      if (r.repeat === 'none') this.db.prepare("UPDATE reminders SET state='done' WHERE id=?").run(id);
      else this.db.prepare("UPDATE reminders SET state='scheduled', due_at=? WHERE id=?").run(nextRepeat(r.dueAt, r.repeat, now, this.day(id)), id);
    } else {
      const wait = action === 'snooze' ? 10 * 60_000 : 2 * 3_600_000;
      if (r.repeat === 'none') this.db.prepare("UPDATE reminders SET state='scheduled', due_at=? WHERE id=?").run(now + wait, id);
      else { // Keep the repeating time unchanged; the snooze becomes a one-off copy.
        this.db.prepare("UPDATE reminders SET state='scheduled', due_at=? WHERE id=?").run(nextRepeat(r.dueAt, r.repeat, now, this.day(id)), id);
        this.save({ message: r.message, dueAt: now + wait, repeat: 'none' });
      }
    }
    this.schedule();
  }

  /** Brings a cancelled or changed one back. If its time has passed meanwhile, it is shown at once. */
  restore(r: Reminder): void { this.db.prepare("UPDATE reminders SET state='scheduled', message=?, due_at=? WHERE id=?").run(r.message, r.dueAt, r.id); this.keepNote(r, false); this.schedule(); }

  start(): void { this.check(true); }
  stop(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; }

  /** Marks reminders due before showing them, so a crash between the two cannot lose one. */
  check(starting = false): void {
    const now = this.now(); let all: Reminder[] = [];
    // Even if the data cannot be read right now, the clock keeps running and it is tried again soon.
    let read = false; try {
    const waiting = starting ? (this.db.prepare("SELECT * FROM reminders WHERE state='due' ORDER BY due_at").all() as Row[]).map(toReminder) : [];
    const due = (this.db.prepare("SELECT * FROM reminders WHERE state='scheduled' AND due_at <= ? ORDER BY due_at").all(now) as Row[]).map(toReminder);
    if (due.length) this.db.prepare("UPDATE reminders SET state='due' WHERE state='scheduled' AND due_at <= ?").run(now);
    all = [...waiting, ...due].map((r) => ({ ...r, state: 'due' as const })); read = true;
    } finally { this.schedule(!read); }
    if (all.length) this.announce(all, starting || all.some((r) => now - r.dueAt > 120_000));
  }

  private schedule(failed = false): void {
    this.stop();
    let wait = RECHECK; try { const next = this.db.prepare("SELECT MIN(due_at) AS at FROM reminders WHERE state='scheduled'").get() as Row; if (next.at === null) return; wait = Math.max(0, Math.min(next.at - this.now(), RECHECK)); if (failed) wait = RECHECK; } catch { /* Tried again after the usual pause. */ }
    this.timer = setTimeout(() => this.check(), wait);
  }

  /** One finished event to ask about later ("How did the meeting go?"), offered once. */
  followUp(): Reminder | null {
    const now = this.now();
    const r = this.db.prepare("SELECT * FROM reminders WHERE state='done' AND repeat='none' AND asked_after=0 AND due_at BETWEEN ? AND ? AND (message LIKE '%meeting%' OR message LIKE '%interview%' OR message LIKE '%presentation%' OR message LIKE '%exam%' OR message LIKE '%appointment%') ORDER BY due_at DESC").get(now - 2 * 86_400_000, now - 3_600_000);
    if (!r) return null;
    this.db.prepare('UPDATE reminders SET asked_after=1 WHERE id=?').run((r as Row).id);
    return toReminder(r as Row);
  }
}
