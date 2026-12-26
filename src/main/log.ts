/** Local rotating log. Never pass it anything the user said, typed or imported, nor any key. */
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BIG = 1_000_000, MOST_PER_MINUTE = 30;
let file = '', size = 0;
const recent: string[] = [], seen = new Map<string, { since: number; count: number }>();
export const logFolder = () => join(file, '..');
/** The otter can run for months, so the log also starts a new page while it runs. */
function turnPage(): void { if (existsSync(file)) renameSync(file, `${file}.old`); size = 0; }
export function openLog(folder: string): void { mkdirSync(folder, { recursive: true }); file = join(folder, 'quibbit.log'); size = existsSync(file) ? statSync(file).size : 0; if (size > BIG) turnPage(); }
/** The same trouble over and over is written down only so often, and then counted. */
function tooOften(event: string, now: number): number | null { const s = seen.get(event); if (!s || now - s.since >= 60_000) { const missed = s ? Math.max(0, s.count - MOST_PER_MINUTE) : 0; seen.set(event, { since: now, count: 1 }); return missed; } return ++s.count > MOST_PER_MINUTE ? null : 0; }
export const redact = (s: string) => s.replace(/sk-[\w-]{6,}/g, '[key]').replace(/Bearer \S+/gi, 'Bearer [key]').replace(/([A-Za-z]:\\Users\\|\/(?:home|Users)\/)[^\\/\s]+/g, '$1[user]');
export function log(level: 'info' | 'warn' | 'error', event: string, detail: Record<string, unknown> = {}): void {
  const missed = tooOften(event, Date.now()); if (missed === null) return;
  const line = redact(JSON.stringify({ at: new Date().toISOString(), level, event, ...detail, ...(missed ? { alsoHappened: missed } : {}) }));
  recent.push(line); if (recent.length > 200) recent.shift();
  if (file) try { if (size > BIG) turnPage(); appendFileSync(file, `${line}\n`); size += line.length + 1; } catch { /* A full disk must not stop the app. */ }
}
export const recentProblems = () => recent.filter((l) => /"level":"(?:error|warn)"/.test(l)).slice(-8);
