/**
 * The otter's own diary: what it did, when and for how long. Moods change every few seconds, so near ones become one entry,
 * and entries are written together once a minute. That keeps the disk quiet. Old entries are removed by themselves.
 */
import { transaction, type Db, type Row } from '../../storage/database.ts';
import type { Deed, Diary, PetMood, Range, Side } from '../../shared/types.ts';
import { lasted, table } from '../../shared/files.ts';
import { thing } from '../../shared/looks.ts';

/** What a person would call it. A mood that is missing here is only a passing look on its face. */
const NAMES: Partial<Record<PetMood, string>> = {
  idle: 'Looked around', sit: 'Sat with you', curious: 'Looked around', bored: 'Sat with you', sleep: 'Slept', groom: 'Washed its fur', walk: 'Went for a walk', crawl: 'Went for a walk', run: 'Ran around', jump: 'Jumped', slide: 'Slid on its tummy', climb: 'Climbed the screen', hang: 'Climbed the screen', swing: 'Swung on a vine', peek: 'Played hide and seek',
  drag: 'Was carried by you', fall: 'Was carried by you', roll: 'Rolled around', juggle: 'Juggled', eat: 'Ate a fish', dance: 'Danced', swim: 'Went swimming', love: 'Got cuddles', giggle: 'Got tickled', grumpy: 'Was grumpy', listen: 'Talked with you', think: 'Talked with you', talk: 'Talked with you', drink: 'Drank water', stretch: 'Stretched', breathe: 'Breathed with you', work: 'Worked beside you', sing: 'Sang', read: 'Read a book', watch: 'Watched a film', music: 'Listened to music', phone: 'Looked at its phone', write: 'Wrote in its notebook', game: 'Played a video game', cool: 'Showed off its shades',
  ball: 'Kicked its ball', ready: 'Played ball with you', reach: 'Played ball with you', hold: 'Played ball with you', snow: 'Built a snowman', play: 'Played with a toy', alert: 'Reminded you', celebrate: 'Celebrated with you',
};
export const PAGE = 25;
/** Shorter than this is a passing moment. After a gap this long, the same thing is a new entry. */
const BRIEF = 1500, GAP = 30_000, KEEP = 30 * 86_400_000;
/** Standing around for a few seconds happens thousands of times a day, and says nothing. */
const QUIET = new Set(['Looked around', 'Sat with you']), /** A few steps are only the way to something else, such as its ball or the wall. */ WAY = new Set(['Went for a walk', 'Ran around']), worth = (n: Open): boolean => n.until - n.at >= (QUIET.has(n.what) ? 45_000 : WAY.has(n.what) ? 8000 : BRIEF) || n.what === 'Reminded you';
interface Open { at: number; until: number; what: string; detail: string; id: number }

export class DiaryService {
  private db: Db; private now: Open | null = null; private waiting: Open[] = []; /** The last thing worth writing down, also after it was saved. */ private last: Open | null = null; constructor(db: Db) { this.db = db; }
  /** Told whenever its mood changes, and again now and then while it stays the same. */
  saw(mood: PetMood, side: Side, toy: string | null, at = Date.now()): void {
    const what = NAMES[mood], n = this.now; if (!what) { if (n) n.until = at; return; }
    const detail = toy && mood === 'play' ? thing(toy)?.name ?? '' : what === 'Climbed the screen' ? (side === 'top' ? 'Along the top' : side === 'floor' ? '' : `On the ${side} side`) : '';
    if (n && n.what === what && at - n.until < GAP) { n.until = Math.max(n.until, at); if (detail) n.detail = detail; return; }
    if (n) { /* After a longer silence, such as a closed laptop, nobody knows what it did, so that time is not counted. */ if (at - n.until < GAP) n.until = Math.max(n.until, at); this.close(n); }
    // It looks up, or goes a few steps after its ball, and then does the same again. That is still one time of the same thing.
    const l = this.last; if (l && l.what === what && at - l.until < GAP) { this.waiting = this.waiting.filter((w) => w !== l); l.until = at; if (detail) l.detail = detail; this.now = l; return; }
    this.now = { at, until: at, what, detail, id: 0 };
  }
  private close(n: Open): void {
    if (!worth(n) && !n.id) return; this.last = n; this.waiting.push(n);
  }
  /** Writes what is finished. What it does now is written too, and continued later, so the list is never behind. */
  save(): void {
    const all = [...this.waiting, ...(this.now && (this.now.id || worth(this.now)) ? [this.now] : [])]; if (!all.length) return;
    const add = this.db.prepare('INSERT INTO deeds (at, until, what, detail) VALUES (?,?,?,?)'), more = this.db.prepare('UPDATE deeds SET until=?, detail=? WHERE id=?');
    transaction(this.db, () => { for (const d of all) if (d.id) more.run(d.until, d.detail, d.id); else d.id = Number(add.run(d.at, d.until, d.what, d.detail).lastInsertRowid); }); this.waiting = [];
  }
  list(offset: number, r: Range = {}): Diary {
    this.save(); const from = r.from ?? 0, until = r.until ?? Number.MAX_SAFE_INTEGER;
    return { items: this.db.prepare('SELECT * FROM deeds WHERE until>=? AND at<? ORDER BY at DESC, id DESC LIMIT ? OFFSET ?').all(from, until, PAGE, offset) as unknown as Deed[], total: (this.db.prepare('SELECT COUNT(*) AS n FROM deeds WHERE until>=? AND at<?').get(from, until) as Row).n,
      // Only the part inside the chosen time counts, so a night of sleep does not make a day longer than it is.
      sums: this.db.prepare('SELECT what, CAST(SUM(MIN(until, ?) - MAX(at, ?)) / 1000 AS INTEGER) AS seconds, COUNT(*) AS times FROM deeds WHERE until>=? AND at<? GROUP BY what ORDER BY seconds DESC').all(until, from, from, until) as unknown as Diary['sums'] };
  }
  download(r: Range, format: 'csv' | 'txt'): string {
    this.save(); const rows = this.db.prepare('SELECT * FROM deeds WHERE until>=? AND at<? ORDER BY at, id').all(r.from ?? 0, r.until ?? Number.MAX_SAFE_INTEGER) as unknown as Deed[];
    return table(rows.map((d) => ({ at: d.at, kind: lasted((d.until - d.at) / 1000), title: d.what, detail: d.detail })), format, ['Date', 'Time', 'How long', 'What it did', 'Details']);
  }
  clear(): void { this.waiting = []; this.now = null; this.last = null; this.db.exec('DELETE FROM deeds'); }
  prune(now = Date.now()): void { this.db.prepare('DELETE FROM deeds WHERE until < ?').run(now - KEEP); }
}
