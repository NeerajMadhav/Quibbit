/** Brings back words and corrected mistakes just before they would be forgotten: after 1, 3, 7, 16 and 35 days. */
import { take, type Db, type Row } from '../../storage/database.ts';
import type { ReviewItem } from '../../shared/types.ts';

const DAY = 86_400_000, STEPS = [1, 3, 7, 16, 35];
export interface Review { id: number; front: string; back: string }
export class ReviewService {
  private db: Db; constructor(db: Db) { this.db = db; }
  add(front: string, back: string, now: number): void { this.db.prepare('INSERT OR IGNORE INTO reviews (front, back, due_at, step) VALUES (?,?,?,0)').run(front, back, now + DAY); }
  list(): ReviewItem[] { return (this.db.prepare('SELECT * FROM reviews ORDER BY due_at, id').all() as Row[]).map((r) => ({ id: r.id, front: r.front, back: r.back, dueAt: r.due_at, step: r.step, steps: STEPS.length })); }
  /** A word or sentence the person adds or corrects themselves. */
  save(id: number | undefined, front: string, back: string, now: number): void {
    const same = this.db.prepare('SELECT id FROM reviews WHERE front=? COLLATE NOCASE').get(front) as Row | undefined; if (same && same.id !== id) throw new Error('That one is already on the list.');
    if (!id) this.add(front, back, now); else if (!this.db.prepare('UPDATE reviews SET front=?, back=? WHERE id=?').run(front, back, id).changes) throw new Error('That one is no longer on the list.');
  }
  delete(id: number): (() => void) | null { return take(this.db, 'reviews', id); }
  due(now: number): Review | null { const r = this.db.prepare('SELECT id, front, back FROM reviews WHERE due_at<=? ORDER BY due_at LIMIT 1').get(now) as Row | undefined; return r ? { id: r.id, front: r.front, back: r.back } : null; }
  waiting(now: number): number { return (this.db.prepare('SELECT COUNT(*) AS n FROM reviews WHERE due_at<=?').get(now) as Row).n; }
  /** Right moves it further away, wrong brings it back tomorrow. After the last step it is learned. */
  grade(id: number, right: boolean, now: number): void {
    const r = this.db.prepare('SELECT step FROM reviews WHERE id=?').get(id) as Row | undefined; if (!r) return; const step = right ? r.step + 1 : 0;
    if (step >= STEPS.length) this.db.prepare('DELETE FROM reviews WHERE id=?').run(id); else this.db.prepare('UPDATE reviews SET step=?, due_at=? WHERE id=?').run(step, now + STEPS[step]! * DAY, id);
  }
}
