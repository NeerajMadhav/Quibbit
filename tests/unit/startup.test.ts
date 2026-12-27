/** The start-up entry once had doubled quotes, so the otter would never have come back after a restart. */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
const { set, link, desk, flags } = vi.hoisted(() => ({ set: vi.fn(), link: vi.fn((..._a: any[]) => true), desk: { path: '' }, flags: { test: false, packaged: false } }));
vi.mock('electron', () => ({ app: { get isPackaged() { return flags.packaged; }, getAppPath: () => 'C:\\My Apps\\otter', getPath: () => desk.path, commandLine: { hasSwitch: () => flags.test, appendSwitch() {} }, setLoginItemSettings: set }, shell: { writeShortcutLink: link }, systemPreferences: {}, BrowserWindow: class {}, screen: {} }));
describe.runIf(process.platform === 'win32')('starting with the computer', () => {
  it('registers a plain, unquoted path, removes the same entry, and never touches it in tests', async () => {
    const { startAtLogin } = await import('../../src/main/platform.ts');
    startAtLogin(true); expect(set.mock.lastCall![0]).toMatchObject({ openAtLogin: true, path: process.execPath, args: ['C:\\My Apps\\otter', '--at-login'], name: 'Quibbit' });
    const on = set.mock.lastCall![0]; startAtLogin(false); expect(set.mock.lastCall![0]).toEqual({ ...on, openAtLogin: false }); flags.packaged = true; startAtLogin(true); expect(set.mock.lastCall![0].args).toEqual(['--at-login']);
    flags.test = true; set.mockClear(); startAtLogin(true); expect(set).not.toHaveBeenCalled();
  });
  it('puts one shortcut on the desktop, leaves the one that is there, and takes it away when switched off', async () => {
    const { desktopShortcut } = await import('../../src/main/platform.ts'); desk.path = mkdtempSync(join(tmpdir(), 'quibbit-desk-')); const file = join(desk.path, 'Quibbit.lnk'); flags.test = false; flags.packaged = false;
    desktopShortcut(true); expect(link).toHaveBeenCalledTimes(1); expect(link.mock.lastCall![0]).toBe(file); expect(link.mock.lastCall![2]).toMatchObject({ target: process.execPath, args: '"C:\\My Apps\\otter" --open' });
    writeFileSync(file, 'x'); desktopShortcut(true); expect(link).toHaveBeenCalledTimes(1); flags.test = true; desktopShortcut(false); expect(existsSync(file)).toBe(true); flags.test = false; desktopShortcut(false); expect(existsSync(file)).toBe(false); rmSync(desk.path, { recursive: true });
  });
});
