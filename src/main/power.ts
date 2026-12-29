/**
 * What Quibbit itself costs: processor time, memory and disk space. Measured, not guessed.
 * Battery use in watts cannot be read per program, so it shows processor use, which is what drains a battery.
 */
import { app, powerMonitor, session } from 'electron';
import { readdirSync, statSync, statfsSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import type { Db } from '../storage/database.ts';
import type { Usage } from '../shared/types.ts';
import { logFolder } from './log.ts';
import { speechModels } from './platform.ts';

/** Bytes of a file or a whole folder. Something that is missing or locked counts as nothing. */
export function weigh(path: string): number {
  try { const s = statSync(path); if (!s.isDirectory()) return s.size; return readdirSync(path, { withFileTypes: true }).reduce((n, e) => (e.isSymbolicLink() ? n : n + weigh(join(path, e.name))), 0); } catch { return 0; }
}
/** Pictures and code that the browser part keeps to start faster. It makes them again when needed. */
const CACHES = ['Cache', 'Code Cache', 'GPUCache', 'GrShaderCache', 'ShaderCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GPUPersistentCache'];

export class Meter {
  private seen = new Map<number, number>(); private samples: { at: number; seconds: number }[] = []; private began = Date.now(); private total = 0; private awake = 0; private last = Date.now();
  /** Called twice a minute. Adds up the processor seconds of all its parts, also of the ones that ended since. */
  sample(now = Date.now()): void {
    let used = 0; const alive = new Map<number, number>(); for (const m of app.getAppMetrics()) { const c = m.cpu.cumulativeCPUUsage ?? 0; alive.set(m.pid, c); used += Math.max(0, c - (this.seen.get(m.pid) ?? 0)); }
    const gap = (now - this.last) / 1000, first = this.seen.size === 0; this.seen = alive; this.last = now; if (first) { this.began = now; return; }
    // A long gap means the computer slept. That time cost nothing, and would make the average look better than it is.
    if (gap > 0) { this.total += used; this.awake += Math.min(gap, 90); this.samples = [...this.samples, { at: now, seconds: gap ? used / Math.min(gap, 90) : 0 }].slice(-20); }
  }
  usage(folder: string, saving: boolean): Usage {
    const share = (perSecond: number) => (perSecond / Math.max(1, cpus().length)) * 100, recent = this.samples.slice(-4), parts = app.getAppMetrics();
    const data = ['quibbit.db', 'quibbit.db-wal', 'quibbit.db-shm'].reduce((n, f) => n + weigh(join(folder, f)), 0); let free = 0; try { const d = statfsSync(folder); free = d.bavail * d.bsize; } catch { /* Shown as unknown. */ }
    return {
      now: recent.length ? share(recent.reduce((n, s) => n + s.seconds, 0) / recent.length) : null, average: this.awake > 60 ? share(this.total / this.awake) : null, since: this.began,
      memory: parts.reduce((n, p) => n + (p.memory.privateBytes ?? p.memory.workingSetSize) * 1024, 0), battery: powerMonitor.isOnBatteryPower(), saving, free,
      storage: [{ name: 'Your data', bytes: data, note: 'Chats, notes, reminders, progress' }, { name: 'Automatic backups', bytes: weigh(join(folder, 'backups')), note: 'One a day, the newest seven' }, { name: 'AI models you downloaded', bytes: weigh(join(folder, 'models')), note: 'Remove them under AI' }, { name: 'Speech', bytes: weigh(speechModels()), note: 'Hearing and voice, needed to talk' }, { name: 'Temporary files', bytes: CACHES.reduce((n, c) => n + weigh(join(folder, c)), 0) + weigh(logFolder()), note: 'Clean up makes this small' }],
    };
  }
}

/** Gives space back without losing anything of the person's. Returns the bytes that were freed. */
export async function cleanUp(db: Db, folder: string): Promise<number> {
  const size = () => [...CACHES, 'quibbit.db', 'quibbit.db-wal'].reduce((n, f) => n + weigh(join(folder, f)), 0), before = size();
  db.exec('VACUUM'); db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const s = session.defaultSession; await s.clearCache(); await s.clearCodeCaches({ urls: [] }); await s.clearStorageData({ storages: ['shadercache'] }); return Math.max(0, before - size());
}
/** Small daily upkeep of the data file, so it does not keep the space of what was deleted. */
export function trim(db: Db): void {
  const n = (sql: string) => Number(Object.values(db.prepare(sql).get() as Record<string, number>)[0]), pages = n('PRAGMA page_count'); if (pages > 500 && n('PRAGMA freelist_count') > pages * 0.25) db.exec('VACUUM'); db.exec('PRAGMA optimize'); db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
}
