/**
 * Asks Windows where the windows on the screen are, so the otter can climb them and keep off the one you work in.
 * Only places are read: no titles, no text, no pictures and no names of programs, and nothing is stored or sent.
 * The same helper says yes or no to one more question: does another program use the microphone now? Windows keeps that for its own privacy page. Which program it is never leaves the helper.
 * It uses the PowerShell that every Windows has, so nothing extra is installed. Elsewhere, or when it is not allowed, there are simply no panes.
 */
import { app, screen, type BrowserWindow } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { join } from 'node:path';
import type { Pane } from '../features/pet/edges.ts';
import { log } from './log.ts';

/** Answers each line it gets with one line: `front` or `-`, whether that one fills the whole screen, whether any screen is filled by what is on top there, whether the microphone is in use, and every window as id,left,top,right,bottom. It ends when Quibbit ends, because its input closes. */
const SCRIPT = `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Text; using System.Runtime.InteropServices; using Microsoft.Win32;
public static class QuibbitPanes {
  delegate bool Each(IntPtr w, IntPtr l); [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; } [StructLayout(LayoutKind.Sequential)] struct M { public int size; public R all, work; public int flags; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l); [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w); [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w); [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int i); [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n); [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr w, int f); [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref M i);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int a, out R r, int n); [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int a, out int v, int n); [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c); [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
  static bool InUse(RegistryKey all, bool programs) {
    foreach (var n in all.GetSubKeyNames()) using (var k = all.OpenSubKey(n)) {
      if (k == null) continue; if (n == "NonPackaged") { if (InUse(k, true)) return true; continue; }
      var from = k.GetValue("LastUsedTimeStart"); var to = k.GetValue("LastUsedTimeStop"); if (!(from is long) || !(to is long) || (long)from == 0 || (long)to != 0) continue;
      if (DateTime.FromFileTimeUtc((long)from) < DateTime.UtcNow.AddMilliseconds(-(double)GetTickCount64())) continue;
      if (programs) { if (string.Equals(n.Replace('#', '\\\\'), Environment.GetEnvironmentVariable("QUIBBIT_SELF"), StringComparison.OrdinalIgnoreCase)) continue; var name = n.Substring(n.LastIndexOf('#') + 1); if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name.Substring(0, name.Length - 4); if (Process.GetProcessesByName(name).Length == 0) continue; }
      return true;
    }
    return false;
  }
  static bool Microphone() { try { using (var k = Registry.CurrentUser.OpenSubKey(@"Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone")) return k != null && InUse(k, false); } catch (Exception) { return false; } }
  public static string Look() {
    try { SetThreadDpiAwarenessContext((IntPtr)(-4)); } catch (EntryPointNotFoundException) { }
    var o = new StringBuilder(); var front = GetForegroundWindow(); bool full = false, seen = false, filled = false; var screens = new List<IntPtr>();
    EnumWindows((w, l) => {
      if (!IsWindowVisible(w) || IsIconic(w)) return true; int hidden; if (DwmGetWindowAttribute(w, 14, out hidden, 4) == 0 && hidden != 0) return true;
      int more = GetWindowLong(w, -20); if ((more & 0x80) != 0 || (more & 0x20) != 0) return true; var c = new StringBuilder(64); GetClassName(w, c, 64); var n = c.ToString(); if (n == "Progman" || n == "WorkerW" || n == "Shell_TrayWnd" || n == "Shell_SecondaryTrayWnd") return true;
      R r; if (DwmGetWindowAttribute(w, 9, out r, 16) != 0 || r.r - r.l < 160 || r.b - r.t < 120) return true;
      var m = new M(); m.size = 40; var on = MonitorFromWindow(w, 2); bool fills = false;
      if (GetMonitorInfo(on, ref m)) { fills = r.l <= m.all.l && r.t <= m.all.t && r.r >= m.all.r && r.b >= m.all.b && (GetWindowLong(w, -16) & 0xC00000) != 0xC00000; if (!screens.Contains(on) && 2L * (r.r - r.l) * (r.b - r.t) > (long)(m.all.r - m.all.l) * (m.all.b - m.all.t)) { screens.Add(on); if (fills && (more & 0x08000000) == 0) filled = true; } }
      if (w == front) { seen = true; full = fills; }
      o.Append(' ').Append(w.ToInt64()).Append(',').Append(r.l).Append(',').Append(r.t).Append(',').Append(r.r).Append(',').Append(r.b); return true;
    }, IntPtr.Zero);
    return (seen ? front.ToInt64().ToString() : "-") + " " + (full ? "1" : "0") + (filled ? "1" : "0") + (Microphone() ? "1" : "0") + o;
  }
}
'@
while ($null -ne [Console]::In.ReadLine()) { [Console]::Out.WriteLine([QuibbitPanes]::Look()) }
`;
/** What one answer says. Anything unexpected is no answer at all. */
export function readPanes(line: string): { front: string | null; full: boolean; filled: boolean; call: boolean; panes: Pane[] } | null {
  const [front, full, ...list] = line.trim().split(' '); if (!front || !/^(?:-|\d+)$/.test(front) || !/^[01]{3}$/.test(full ?? '')) return null; const panes: Pane[] = [];
  for (const p of list.slice(0, 60)) { if (!/^\d+(?:,-?\d+){4}$/.test(p)) return null; const [id, left, top, right, bottom] = p.split(','); panes.push({ id: id!, left: Number(left), top: Number(top), right: Number(right), bottom: Number(bottom) }); } return { front: front === '-' ? null : front, full: full![0] === '1', filled: full![1] === '1', call: full![2] === '1', panes };
}
const handle = (w: BrowserWindow | null): string => (w && !w.isDestroyed() ? String(w.getNativeWindowHandle().readUInt32LE(0)) : '');

export class Panes {
  /** Front to back, in the same points as the otter. */ all: Pane[] = []; front: Pane | null = null; /** The window in front fills its whole screen: a film, a game or a presentation. */ full = false;
  /** Some screen is filled like that, whichever window is in front, so other people may be looking. */ shown = false; private cleared = 0; /** Another program uses the microphone. */ call = false; onCall: (() => void) | null = null;
  private child: ChildProcessWithoutNullStreams | null = null; private asked = 0; private waiting = false; private failed = 0; private text = '';
  /** `skip` are the windows of the otter itself. */ private skip: () => (BrowserWindow | null)[];
  constructor(skip: () => (BrowserWindow | null)[]) { this.skip = skip; }
  /** A copy with its own data folder is a test. Other people's windows would make it act by chance, so it looks only when it is told to. */
  private get may(): boolean { return process.platform === 'win32' && this.failed < 3 && (!app.commandLine.hasSwitch('user-data-dir') || app.commandLine.hasSwitch('see-windows')); }
  /** Asks again when the last answer is older than this many milliseconds. Costs nothing in between. */
  look(every: number): void { const now = Date.now(); if (!this.may || now - this.asked < every || (this.waiting && now - this.asked < 15_000)) return; if (this.waiting) { this.fail('silent'); return; } this.asked = now; this.waiting = true; try { this.start().stdin.write('\n'); } catch (error) { this.fail((error as Error).message); } }
  private start(): ChildProcessWithoutNullStreams {
    if (this.child) return this.child; const child = (this.child = spawn(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, env: { ...process.env, QUIBBIT_SELF: process.execPath } })); this.text = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => { if (this.child !== child) return; this.text += d; const lines = this.text.split('\n'); this.text = lines.pop()!.slice(-8000); const last = lines.at(-1); if (last) this.take(last); });
    child.on('error', (e) => this.fail(e.message, child)); child.on('exit', (code) => this.fail(`ended ${code}`, child)); child.stdin.on('error', () => { /* It ended. The line above handles that. */ }); child.stderr.resume(); return child;
  }
  private take(line: string): void {
    const r = readPanes(line); this.waiting = false; if (!r) return; this.failed = 0;
    // Switching to another window for a moment does not end a presentation.
    if (r.filled) { this.shown = true; this.cleared = 0; } else if (this.shown) { this.cleared ||= Date.now(); if (Date.now() - this.cleared >= 5000) this.shown = false; } const began = r.call && !this.call; this.call = r.call; if (began) this.onCall?.();
    const mine = new Set(this.skip().map(handle)), panes = r.panes.filter((p) => !mine.has(p.id)).map((p): Pane => { const d = screen.screenToDipRect(null, { x: p.left, y: p.top, width: p.right - p.left, height: p.bottom - p.top }); return { id: p.id, left: d.x, top: d.y, right: d.x + d.width, bottom: d.y + d.height }; });
    this.all = panes; const front = panes.find((p) => p.id === r.front) ?? null; /* Tapping the otter puts nothing else in front. */ if (r.front === null || !mine.has(r.front)) { this.front = front; this.full = r.full && front !== null; }
  }
  private fail(why: string, child = this.child): void { if (child !== this.child || !child) return; this.child = null; child.kill(); this.waiting = false; this.failed++; this.all = []; this.front = null; this.full = this.shown = this.call = false; log('warn', 'panes', { why, failed: this.failed }); }
  stop(): void { const c = this.child; this.child = null; c?.kill(); this.waiting = false; this.all = []; this.front = null; this.full = this.shown = this.call = false; }
}
