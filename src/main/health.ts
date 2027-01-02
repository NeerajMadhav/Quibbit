/** Notices that memory or the disk is nearly full, or the battery nearly empty, before a long job breaks. Says each thing seldom, because a warning that comes often is not read. */
import { freemem, homedir, totalmem } from 'node:os';
import { statfsSync } from 'node:fs';

export interface Room { memory: number; total: number; disk: number }
const HOUR = 3_600_000, /** Checks in a row, 30 seconds apart. A program that starts needs a lot for a moment. */ TIMES = 3;
/**
 * Memory that programs can still get, in bytes. A Mac fills its memory with files it may need again, and gives that up at once when a program asks.
 * So nearly nothing is "free" there; its own Activity Monitor counts those files as available too.
 */
export function freeMemory(): number {
  if (process.platform !== 'darwin') return freemem();
  const m = process.getSystemMemoryInfo(); return (m.free + m.fileBacked + m.purgeable) * 1024;
}
export function roomNow(): Room {
  let disk = Infinity; try { const s = statfsSync(homedir()); disk = s.bavail * s.bsize; } catch { /* Not known, so nothing to say. */ }
  // A Mac also squeezes and swaps memory by itself, so a low number is no reason to warn there.
  return { memory: process.platform === 'darwin' ? Infinity : freemem(), total: totalmem(), disk };
}
export class Health {
  private low = 0; private said = { memory: -Infinity, disk: -Infinity }; private battery = 100;
  /** What to warn about now. Call `told` once it was really shown. */
  look(r: Room, now: number): 'memory' | 'disk' | null {
    this.low = r.memory < Math.min(1.5e9, Math.max(700e6, r.total * 0.05)) ? this.low + 1 : 0; if (this.low >= TIMES && now - this.said.memory > 3 * HOUR) return 'memory';
    return r.disk < 5e9 && now - this.said.disk > 24 * HOUR ? 'disk' : null;
  }
  told(what: 'memory' | 'disk', now: number): void { this.said[what] = now; if (what === 'memory') this.low = 0; }
  /** The level to warn about: at 20, 10 and 5 percent, once each until it is charged again. */
  drained(level: number, charging: boolean): number | null { if (charging) { this.battery = 100; return null; } const step = [5, 10, 20].find((s) => level <= s); if (!step || step >= this.battery) return null; return step; }
  warned(step: number): void { this.battery = step; }
}
