/** Keyboard shortcuts: which are safe to take from other programs, and that changing them never leaves you without. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Keys } from '../../src/main/keys.ts';
import { defaultSettings, settingsSchema } from '../../src/shared/contract.ts';
import { fits, keysOf, shown } from '../../src/shared/keys.ts';
vi.mock('../../src/main/log.ts', () => ({ log: () => {} }));

const N = 'CommandOrControl+Shift+N', TALK = 'CommandOrControl+Shift+Space', FIX = 'CommandOrControl+Alt+G', none = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };
const world = (taken: string[] = []) => { const on = new Map<string, () => void>(), did: string[] = [], keys = new Keys({ register: (k, act) => { if (k === 'Alt+Shift+Z') throw new Error('bad'); if (taken.includes(k) || on.has(k)) return false; on.set(k, act); return true; }, unregister: (k) => void on.delete(k) }, { openKeys: () => did.push('open'), talkKeys: () => did.push('talk'), fixKeys: () => did.push('fix') }); return { on, did, keys }; };

describe('keyboard shortcuts', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  it('takes only keys that other programs can miss', () => {
    for (const k of ['', N, TALK, 'Alt+Shift+Q', 'CommandOrControl+Alt+1', 'CommandOrControl+F9', 'CommandOrControl+Space']) expect(fits(k), k).toBe(true);
    for (const k of ['N', 'Shift+N', 'Shift+Space', 'CommandOrControl+C', 'Alt+F4', 'Alt+Space', 'F5', 'CommandOrControl+Shift', 'Shift+CommandOrControl+N', 'Shift+Shift+N', 'CommandOrControl+Shift+Nonsense', '+']) expect(fits(k), k).toBe(false);
    expect(settingsSchema.shape.openKeys.safeParse('CommandOrControl+C').success).toBe(false); expect([defaultSettings.openKeys, defaultSettings.talkKeys, defaultSettings.fixKeys]).toEqual([N, TALK, FIX]);
  });
  it('reads what was pressed, on Windows and on a Mac, and shows it as people write it', () => {
    expect(keysOf({ ...none, key: 'N', code: 'KeyN', ctrlKey: true, shiftKey: true }, false)).toBe(N); expect(keysOf({ ...none, key: 'n', code: 'KeyN', metaKey: true, shiftKey: true }, true)).toBe(N); expect(keysOf({ ...none, key: '!', code: 'Digit1', altKey: true, shiftKey: true }, false)).toBe('Alt+Shift+1'); expect(keysOf({ ...none, key: ' ', code: 'Space', ctrlKey: true }, false)).toBe('CommandOrControl+Space');
    expect(keysOf({ ...none, key: 'Control', code: 'ControlLeft', ctrlKey: true }, false)).toBeNull(); expect(keysOf({ ...none, key: 'a', code: 'KeyQ', ctrlKey: true, altKey: true }, false)).toBe('CommandOrControl+Alt+A'); expect([shown(N, false), shown(N, true)]).toEqual(['Ctrl + Shift + N', 'Cmd + Shift + N']);
  });
  it('changes one, turns it off, and keeps the old one when the new one is not free', () => {
    const { on, did, keys } = world(['Alt+Shift+T']); keys.begin({ openKeys: N, talkKeys: TALK, fixKeys: FIX }); on.get(N)!(); on.get(TALK)!(); on.get(FIX)!(); expect(did).toEqual(['open', 'talk', 'fix']); expect(() => keys.change({ fixKeys: N })).toThrow(/something else/); keys.change({ fixKeys: '' });
    keys.change({ openKeys: 'Alt+Shift+Q' }); expect([...on.keys()].sort()).toEqual(['Alt+Shift+Q', TALK]); expect(() => keys.change({ openKeys: 'Alt+Shift+T' })).toThrow(/Another program/); expect(() => keys.change({ openKeys: 'Alt+Shift+Z' })).toThrow(/Another program/); expect(() => keys.change({ openKeys: TALK })).toThrow(/something else/); expect([...on.keys()].sort()).toEqual(['Alt+Shift+Q', TALK]); expect(keys.state).toEqual({ openKeys: true, talkKeys: true, fixKeys: false });
    keys.change({ openKeys: '' }); expect([...on.keys()]).toEqual([TALK]); expect(keys.state.openKeys).toBe(false); keys.change({}); expect([...on.keys()]).toEqual([TALK]);
  });
  it('pauses while new keys are pressed, and always comes back', () => { const { on, keys } = world(); keys.begin({ openKeys: N, talkKeys: TALK, fixKeys: '' }); keys.pause(true); expect(on.size).toBe(0); keys.pause(false); expect(on.size).toBe(2); keys.pause(true); vi.advanceTimersByTime(21_000); expect(on.size).toBe(2); keys.pause(true); keys.change({ openKeys: 'Alt+Shift+Q' }); expect([...on.keys()].sort()).toEqual(['Alt+Shift+Q', TALK]); });
  it('says when another program has the keys at the start', () => { const { keys } = world([N]); keys.begin({ openKeys: N, talkKeys: TALK, fixKeys: FIX }); expect(keys.state).toEqual({ openKeys: false, talkKeys: true, fixKeys: true }); });
});
