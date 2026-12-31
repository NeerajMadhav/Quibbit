/**
 * Lists running programs when someone wants to choose one, and watches the chosen ones until they end.
 * Watching only asks the system whether that program is still there. Nothing about it is sent, and its command line is never stored.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { readPs, type Running } from '../features/jobs/programs.ts';
import type { Job } from '../shared/types.ts';
import type { Db } from '../storage/database.ts';

const SCRIPT = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $s=(Get-Process -Id $PID).SessionId; ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter \"SessionId=$s\" | ForEach-Object { ,@($_.ProcessId,$_.ParentProcessId,$_.Name,[string]$_.CommandLine,$(if($_.CreationDate){([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()}else{0}),(($_.KernelModeTime+$_.UserModeTime)/1e7),$_.WorkingSetSize) })";
const row = z.tuple([z.number(), z.number(), z.string(), z.string(), z.number(), z.number(), z.number()]);
export const readRows = (text: string): Running[] => (JSON.parse(text) as unknown[]).flatMap((x) => { const r = row.safeParse(x).data; return r ? [{ pid: r[0], parent: r[1], name: r[2], command: r[3], started: r[4], busy: r[5], memory: r[6] }] : []; });
export function running(): Promise<Running[]> {
  const win = process.platform === 'win32', [file, args] = win ? [join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', SCRIPT]] : ['/bin/ps', ['-axww', '-o', 'pid=,ppid=,etime=,time=,rss=,args=']];
  return new Promise((ok, bad) => execFile(file, args, { timeout: 20_000, windowsHide: true, maxBuffer: 30e6 }, (error, out) => { try { if (error) throw error; ok(win ? readRows(out) : readPs(out, Date.now())); } catch { bad(new Error('I could not see the running programs. Please try again.')); } }));
}
/** Asks without touching it. "Not allowed" also means that it is there. */
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; } };
const kept = z.object({ here: z.string(), jobs: z.array(z.object({ pid: z.number(), name: z.string(), script: z.string(), started: z.number(), busy: z.number() })) }), /** Numbers of programs mean nothing on another computer. */ here = () => createHash('sha256').update(hostname()).digest('hex').slice(0, 12);

export class Jobs {
  watched: Job[] = []; private timer: ReturnType<typeof setInterval> | null = null; private db: Db; private over: (job: Job, seen: boolean) => void;
  /** `seen` is false when it ended while Quibbit was closed, so nobody knows when. */
  constructor(db: Db, over: (job: Job, seen: boolean) => void) { this.db = db; this.over = over; }
  watch(job: Job): void { if (!alive(job.pid)) throw new Error('That program has already ended.'); if (this.watched.length >= 10) throw new Error('I can watch ten programs at once. Remove one first.'); if (!this.watched.some((j) => j.pid === job.pid)) this.watched.push(job); this.keep(); }
  unwatch(pid: number): void { this.watched = this.watched.filter((j) => j.pid !== pid); this.keep(); }
  /** After a restart, such as an update of its own. A number can belong to another program by then, so the time it began must fit too. */
  async resume(list = running): Promise<void> {
    const r = this.db.prepare("SELECT value FROM settings WHERE key='jobs'").get() as { value: string } | undefined; if (!r) return; let was: Job[] = []; try { const k = kept.safeParse(JSON.parse(r.value)).data; if (k?.here === here()) was = k.jobs; } catch { /* Not readable: nothing to watch. */ }
    if (!was.length) { this.keep(); return; } const now = await list(), still = was.filter((j) => now.some((p) => p.pid === j.pid && Math.abs(p.started - j.started) < 3000)), gone = was.filter((j) => !still.includes(j)); this.watched = [...still, ...this.watched.filter((j) => !was.some((w) => w.pid === j.pid))]; this.keep(); for (const j of gone) this.over(j, false);
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
  private check = (): void => { const gone = this.watched.filter((j) => !alive(j.pid)); if (!gone.length) return; this.watched = this.watched.filter((j) => !gone.includes(j)); this.keep(); for (const j of gone) this.over(j, true); };
  private keep(): void {
    if (this.watched.length) this.db.prepare("INSERT INTO settings (key, value) VALUES ('jobs',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify({ here: here(), jobs: this.watched })); else this.db.prepare("DELETE FROM settings WHERE key='jobs'").run();
    if (!this.watched.length) this.stop(); else this.timer ??= setInterval(this.check, 3000);
  }
}
