/**
 * Keeps a copy that runs from the project folder up to date with its own code.
 * The desktop shortcut opens what was built last, so without this, changed code would not show until someone ran `npm start`.
 * An installed app has no code beside it and never comes here.
 */
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PARTS = ['main', 'preload', 'renderer'], kept = (root: string) => join(root, 'out', '.before');
/** The newest change in a file, or anywhere in a folder. A folder itself changes when a file in it is deleted. */
function newest(path: string): number {
  const s = statSync(path, { throwIfNoEntry: false }); if (!s) return 0; if (!s.isDirectory()) return s.mtimeMs;
  return Math.max(s.mtimeMs, ...readdirSync(path).map((n) => newest(join(path, n))));
}
/** When the code was last built, 0 when it never was. */
export const builtAt = (root: string): number => statSync(join(root, 'out', 'main', 'index.js'), { throwIfNoEntry: false })?.mtimeMs ?? 0;
/** Whether the code changed after it was last built. Also when the last build was interrupted half-way. */
export function outdated(root: string): boolean {
  if (!existsSync(join(root, 'src'))) return false; if (existsSync(kept(root))) return true;
  const built = builtAt(root);
  return ['src', 'electron.vite.config.mts', 'package.json'].some((p) => newest(join(root, p)) > built);
}
/** The same build as `npm start`. Electron runs it, so it also works when Node is not found, for example at sign-in. */
const build = (root: string) => new Promise<void>((ok, bad) => {
  execFile(process.execPath, [join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js'), 'build'], { cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 120_000, windowsHide: true, maxBuffer: 20e6 }, (error, _out, problems) => (error ? bad(new Error((problems || error.message).trim().slice(0, 600))) : ok()));
});
/** Builds the new code. When that fails, the version that worked is put back, and the reason is returned. */
export async function refresh(root: string, work = build): Promise<string | null> {
  const safe = kept(root), out = join(root, 'out'), copy = (from: string, to: string) => { for (const p of PARTS) if (existsSync(join(from, p))) { rmSync(join(to, p), { recursive: true, force: true }); cpSync(join(from, p), join(to, p), { recursive: true, preserveTimestamps: true }); } };
  // What is kept from an interrupted build is the last version that worked, so it is not replaced.
  try { if (!existsSync(safe)) { mkdirSync(safe, { recursive: true }); copy(out, safe); } await work(root); rmSync(safe, { recursive: true, force: true }); return null; } catch (error) {
    try { copy(safe, out); rmSync(safe, { recursive: true, force: true }); } catch { /* Tried again at the next start. */ } return (error as Error).message || 'The build failed.';
  }
}
