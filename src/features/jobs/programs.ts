/**
 * Turns the list of running programs into one a person can choose from, and gives each a plain name.
 * A command line can hold passwords, so only the name of the program and of its script are ever taken from it.
 */
import type { Job } from '../../shared/types.ts';

export interface Running { pid: number; parent: number; name: string; command: string; /** When it began. */ started: number; /** Seconds of processor time. */ busy: number; memory: number }
/** Parts of the system, and helpers of other programs. Nobody waits for these. */
const SYSTEM = /^(?:system|registry|idle|svchost|conhost|openconsole|csrss|dwm|winlogon|fontdrvhost|explorer|sihost|ctfmon|taskhostw|taskmgr|runtimebroker|searchhost|searchapp|searchindexer|shellhost|shellexperiencehost|startmenuexperiencehost|textinputhost|applicationframehost|systemsettings|backgroundtaskhost|smartscreen|securityhealth\w*|crashpad\w*|msedgewebview2|widgets\w*|dllhost|wmiprvse|lockapp|useroobebroker|gameinput\w*|audiodg|rundll32|crossdeviceservice|phoneexperiencehost|onedrive\S*|launchd|kernel_task|systemd\S*|dbus\S*|kworker\S*|xdg-\S*|gvfs\S*)$/i;
/** What long jobs usually run in, so these come first. */
const WORKERS = /^(?:python[\d.w]*|py|node|bun|deno|java|javaw|cargo|rustc|go|dotnet|msbuild|cl|gcc|g\+\+|clang|make|cmake|ninja|gradle|mvn|npm|npx|pnpm|yarn|pip|uv|conda|git|docker|terraform|ffmpeg|blender|matlab|rscript|r|julia|ollama|llama\S*|torchrun|accelerate|claude|codex|gemini|aider|cursor-agent|robocopy|rsync|curl|wget|aria2c|7z\w*|tar|handbrake\w*|pwsh|powershell|cmd|bash|zsh|sh|wsl|ssh)$/i;
const SCRIPT = /\.(?:py|pyw|ipynb|m?[jt]s|c[jt]s|tsx|jar|r|jl|sh|bash|ps1|bat|cmd|rb|php|pl|lua|m|sql)$/i, /** These names say nothing without their folder. */ PLAIN = /^(?:index|main|cli|bin|run|app|server|start)\./i, FOLDER = /^(?:dist|bin|build|lib|src|esm|cjs|out|\.\.|\.bin|versions?|current|latest|node_modules|v?\d[\w.-]*)$/i;
const NAMES: Record<string, string> = { chrome: 'Chrome', msedge: 'Edge', code: 'VS Code', cursor: 'Cursor', claude: 'Claude', firefox: 'Firefox', 'ms-teams': 'Teams', vmmem: 'WSL', vmmemwsl: 'WSL', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', olk: 'Outlook', slack: 'Slack', ollama: 'Ollama', memcompression: '' };
const base = (path: string): string => path.split(/[\\/]/).at(-1) ?? '', plain = (name: string): string => name.replace(/\.exe$/i, '');
export const programName = (name: string): string => NAMES[plain(name).toLowerCase()] ?? plain(name);

/** The script it runs, such as "train.py" or "npm run build". Empty when there is none. */
export function scriptOf(command: string): string {
  const all = (command.match(/"[^"]*"|\S+/g) ?? []).map((w) => w.replace(/^"|"$/g, '')).slice(1, 12), at = all.findIndex((w) => !w.startsWith('-') && SCRIPT.test(w)), module = all.indexOf('-m');
  if (module >= 0 && (at < 0 || module < at) && /^[\w.]{1,60}$/.test(all[module + 1] ?? '')) return all[module + 1]!; if (at < 0) return '';
  const path = all[at]!, file = base(path), tool = /^(npm|npx|pnpm|yarn)(?:-cli)?\.c?js$/i.exec(file)?.[1];
  if (tool) { const rest = all.slice(at + 1).filter((w) => /^[@\w][\w@/:.-]{0,50}$/.test(w)); return [tool, ...(rest[0] === 'run' ? rest.slice(0, 2) : rest.slice(0, 1))].join(' '); }
  if (!PLAIN.test(file)) return file.slice(0, 60); const folder = path.split(/[\\/]/).slice(0, -1).reverse().find((f) => f && !FOLDER.test(f) && !/:$/.test(f)); return `${folder ? `${folder}/` : ''}${file}`.slice(0, 60);
}
const jobOf = (r: Running): Job => ({ pid: r.pid, name: programName(r.name), script: scriptOf(r.command), started: r.started, busy: Math.round(r.busy) });
/** Programs worth waiting for, the likeliest first. `own` is Quibbit itself with everything it started. */
export function choices(all: Running[], own: number): Job[] {
  const by = new Map(all.map((r) => [r.pid, r])), mine = (r: Running): boolean => { let at: Running | undefined = r; for (let i = 0; at && i < 12; i++) { if (at.pid === own) return true; at = at.parent === at.pid ? undefined : by.get(at.parent); } return false; };
  // A program often starts itself once more, as Python does. The first one lasts as long as the job.
  const same = (r: Running) => { const p = by.get(r.parent); return p !== undefined && p.pid !== r.pid && p.started <= r.started && plain(p.name) === plain(r.name) && scriptOf(p.command) === scriptOf(r.command); };
  return all.filter((r) => r.pid > 4 && !SYSTEM.test(plain(r.name)) && !/ --type=/.test(r.command) && !mine(r) && !same(r)).sort((a, b) => Number(WORKERS.test(plain(b.name))) - Number(WORKERS.test(plain(a.name))) || b.busy - a.busy).slice(0, 80).map(jobOf);
}
/** Which program holds the most memory, all its parts together, without Quibbit. */
export function hungriest(all: Running[], own: number): { name: string; memory: number } | null {
  const sums = new Map<string, number>(), skip = all.find((r) => r.pid === own)?.name; for (const r of all) { const n = programName(r.name); if (n && r.name !== skip && !SYSTEM.test(plain(r.name))) sums.set(n, (sums.get(n) ?? 0) + r.memory); }
  const top = [...sums].sort((a, b) => b[1] - a[1])[0]; return top ? { name: top[0], memory: top[1] } : null;
}
export const jobTitle = (j: Pick<Job, 'name' | 'script'>): string => (j.script ? (j.script.startsWith('npm') ? j.script : `${j.name} ${j.script}`) : j.name);
/** "2 hours 10 minutes". */
export function ran(ms: number): string { const m = Math.max(0, Math.round(ms / 60_000)), h = Math.floor(m / 60), part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`; return m < 1 ? 'less than a minute' : [...(h ? [part(h, 'hour')] : []), ...(m % 60 ? [part(m % 60, 'minute')] : [])].join(' '); }

/** Parts of a Mac or Linux that run by themselves. Nobody started them, and nobody waits for them. */
const DAEMON = /^\/(?:System\/(?!Applications\/|Volumes\/)|usr\/(?:libexec|sbin)\/|sbin\/|Library\/Apple\/)/;
/** A Mac program is a folder such as "Google Chrome.app", and its name may have spaces. The first one counts, because its helpers lie inside it. */
const APP = /^\/(?:(?! \/).)*?([^/]+)\.app\/Contents\//;
const called = (command: string): string => APP.exec(command)?.[1] ?? base(command.replace('/Application Support/', '/').split(' ')[0]!).replace(/^-/, '');

/** What `ps` prints on a Mac or Linux: number, parent, time since the start, processor time, memory in KB, command. */
export function readPs(text: string, now: number): Running[] {
  const seconds = (t: string) => { const [rest, days] = t.includes('-') ? [t.split('-')[1]!, +t.split('-')[0]!] : [t, 0]; return days * 86_400 + rest.replace(',', '.').split(':').reduce((n, x) => n * 60 + Number(x), 0); };
  return text.split('\n').flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+([\d:-]+)\s+([\d:.,-]+)\s+(\d+)\s+(.+)$/.exec(l); return m && !DAEMON.test(m[6]!) ? [{ pid: +m[1]!, parent: +m[2]!, name: called(m[6]!), command: m[6]!, started: now - seconds(m[3]!) * 1000, busy: seconds(m[4]!), memory: +m[5]! * 1024 }] : []; });
}
