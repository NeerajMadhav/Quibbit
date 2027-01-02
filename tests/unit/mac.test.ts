/** The parts that differ on a Mac, run with the system set to macOS. The real windows are tried by the Mac in .github/workflows/ci.yml. */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
const { app, fs, asked, image, real } = vi.hoisted(() => {
  const real = process.platform;
  Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
  const fs = { links: [] as string[][], there: false, dead: false, gone: 0 }, asked = { focus: 0, login: false, installed: true, packaged: true };
  const image = (size: number): any => ({ size, resize: ({ width }: { width: number }) => image(width), toDataURL: () => `data:${size}` });
  return { real, fs, asked, image, app: { get isPackaged() { return asked.packaged; }, dock: { hide: vi.fn() }, focus: vi.fn(() => { asked.focus++; }), getAppPath: () => '/Applications/Quibbit.app/Contents/Resources/app.asar', getPath: () => '/Users/me/Desktop', isInApplicationsFolder: () => asked.installed, commandLine: { hasSwitch: () => false }, setLoginItemSettings: vi.fn(), getLoginItemSettings: () => ({ wasOpenedAtLogin: asked.login }) } };
});
vi.mock('electron', () => ({ app, shell: {}, nativeImage: { createEmpty: () => { const parts: unknown[] = []; return { parts, addRepresentation: (p: unknown) => parts.push(p) }; } }, systemPreferences: { askForMediaAccess: async () => false }, BrowserWindow: class {} }));
vi.mock('node:fs', async (load) => ({ ...(await load<typeof import('node:fs')>()), existsSync: () => fs.there && !fs.dead, lstatSync: () => (fs.there ? { isSymbolicLink: () => true } : undefined), rmSync: () => { fs.gone++; fs.there = false; }, symlinkSync: (...a: string[]) => { fs.links.push(a); fs.there = true; } }));
vi.mock('../../src/main/log.ts', () => ({ log: () => {} }));
import { freeMemory } from '../../src/main/health.ts';
import { aside, askMicrophone, desktopShortcut, float, front, openedByHand, trayIcon, typing } from '../../src/main/platform.ts';
import { choices, hungriest, readPs } from '../../src/features/jobs/programs.ts';
import { keysOf, shown } from '../../src/shared/keys.ts';

const win = () => { const did: unknown[][] = [], w: any = new Proxy({ webContents: { focus() {} }, isFocused: () => true }, { get: (t: any, k: string) => t[k] ?? ((...a: unknown[]) => { did.push([k, ...a]); }) }); return { w, did, names: () => did.map(([n]) => n) }; };
beforeEach(() => { Object.assign(fs, { links: [], there: false, dead: false, gone: 0 }); Object.assign(asked, { focus: 0, login: false, installed: true, packaged: true }); });
afterAll(() => { Object.defineProperty(process, 'platform', { value: real, configurable: true }); });

describe('windows', () => {
  it('floats without its Dock icon coming back, and a click on it takes nothing away from other programs', () => { const { w, did } = win(); float(w); expect(aside).toEqual({ type: 'panel' }); expect(did).toContainEqual(['setVisibleOnAllWorkspaces', true, { visibleOnFullScreen: false, skipTransformProcessType: true }]); expect(did).toContainEqual(['setAlwaysOnTop', true, 'floating']); });
  it('asks to come to the front, and gives the keyboard back after typing', () => { const a = win(); front(a.w); expect([a.names(), asked.focus]).toEqual([['show', 'focus'], 1]); const b = win(); typing(b.w, false); expect(b.names().slice(0, 3)).toEqual(['setFocusable', 'blur', 'showInactive']); const c = win(); typing(c.w, true); expect(c.names()).not.toContain('blur'); });
  it('draws a small, sharp picture for the menu bar', () => { expect((trayIcon(image(520)) as any).parts).toEqual([{ scaleFactor: 1, dataURL: 'data:18' }, { scaleFactor: 2, dataURL: 'data:36' }]); });
  it('opens its window when opened by hand, not when it comes back after signing in', () => { expect(openedByHand()).toBe(true); asked.login = true; expect(openedByHand()).toBe(false); asked.login = false; asked.packaged = false; expect(openedByHand()).toBe(false); });
});
it('asks for the microphone', async () => { expect(await askMicrophone!()).toBe(false); });
describe('the shortcut on the desktop', () => {
  it('is made once, repaired when it leads nowhere, and not made from the download', () => {
    desktopShortcut(true); desktopShortcut(true); expect(fs.links).toHaveLength(1); fs.dead = true; desktopShortcut(true); expect([fs.links.length, fs.gone]).toEqual([2, 1]);
    fs.there = fs.dead = false; asked.installed = false; desktopShortcut(true); expect(fs.links).toHaveLength(2);
  });
});
it('counts memory the way Activity Monitor does', () => { const had = process.getSystemMemoryInfo; process.getSystemMemoryInfo = () => ({ free: 100_000, fileBacked: 3_000_000, purgeable: 500_000, total: 16_000_000 }) as never; expect(freeMemory()).toBe(3_600_000 * 1024); process.getSystemMemoryInfo = had; });
describe('running programs', () => {
  const list = readPs(['    1     0 10-00:00:00   5:00.10  20000 /sbin/launchd', '  300     1    02:03:04   1:10.55 900000 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder', '  400     1    02:03:04  10:10.55 400000 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '  401   400    02:03:04  20:10.55 800000 /Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer) --type=renderer', '  500   450       10:00   0:30,25 100000 /opt/homebrew/Cellar/python@3.13/3.13.1/Frameworks/Python.framework/Versions/3.13/Resources/Python.app/Contents/MacOS/Python train.py', '  501   450       09:00   0:20.25 100000 /usr/local/bin/node /Applications/Tool.app/Contents/x/build.js', '  502   450       09:00   0:00.25   1000 -zsh', '  503   450       09:00   0:10.25   1000 /Users/me/Library/Application Support/Claude/claude-code/2.1/claude --resume', '  600     1       09:00   9:00.00   1000 /usr/libexec/trustd'].join('\n'), 1e12);
  it('have their full names, without parts of the system', () => { expect(list.map((r) => r.name)).toEqual(['Google Chrome', 'Google Chrome', 'Python', 'node', 'zsh', 'claude']); expect(list.find((r) => r.name === 'Python')!.busy).toBe(30.25); });
  it('offers long jobs first, and adds up all parts of one program', () => { const c = choices(list, 9999); expect(c.slice(0, 2).map((j) => `${j.name} ${j.script}`)).toEqual(['Python train.py', 'node build.js']); expect(c.filter((j) => j.name === 'Google Chrome')).toHaveLength(1); expect(hungriest(list, 9999)).toEqual({ name: 'Google Chrome', memory: 1_200_000 * 1024 }); });
});
it('understands Cmd and Option, also when Option types another sign', () => { const k = keysOf({ key: 'Dead', code: 'KeyN', ctrlKey: false, metaKey: true, altKey: true, shiftKey: false }, true)!; expect([k, shown(k, true)]).toEqual(['CommandOrControl+Alt+N', 'Cmd + Option + N']); });
