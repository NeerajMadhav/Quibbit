/** The start-up entry once had doubled quotes, so the otter would never have come back after a restart. */
import { describe, expect, it, vi } from 'vitest';
const { set, flags } = vi.hoisted(() => ({ set: vi.fn(), flags: { test: false, packaged: false } }));
vi.mock('electron', () => ({ app: { get isPackaged() { return flags.packaged; }, getAppPath: () => 'C:\\My Apps\\otter', getPath: () => '', commandLine: { hasSwitch: () => flags.test, appendSwitch() {} }, setLoginItemSettings: set }, systemPreferences: {}, BrowserWindow: class {}, screen: {} }));
describe.runIf(process.platform === 'win32')('starting with the computer', () => {
  it('registers a plain, unquoted path, removes the same entry, and never touches it in tests', async () => {
    const { startAtLogin } = await import('../../src/main/platform.ts');
    startAtLogin(true); expect(set.mock.lastCall![0]).toMatchObject({ openAtLogin: true, path: process.execPath, args: ['C:\\My Apps\\otter', '--at-login'], name: 'Quibbit' });
    const on = set.mock.lastCall![0]; startAtLogin(false); expect(set.mock.lastCall![0]).toEqual({ ...on, openAtLogin: false }); flags.packaged = true; startAtLogin(true); expect(set.mock.lastCall![0].args).toEqual(['--at-login']);
    flags.test = true; set.mockClear(); startAtLogin(true); expect(set).not.toHaveBeenCalled();
  });
});
