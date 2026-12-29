/** The otter and its ball after the lock screen, sleep, a lost signal and a crash. The signals are made up, the windows are real. */
import { expect, test } from '@playwright/test';
import { launch, type Running } from './launch.ts';

const state = (r: Running, s: string) => r.app.evaluate(({ powerMonitor }, v) => { (powerMonitor as any).getSystemIdleState = () => v; }, s), signal = (r: Running, e: string) => r.app.evaluate(({ powerMonitor }, v) => { powerMonitor.emit(v as 'resume'); }, e);
const windows = (r: Running) => r.app.evaluate(({ BrowserWindow, screen }) => ['pet', 'ball'].map((k) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(`/${k}/`)); if (!w) return 'gone'; const b = w.getBounds(), a = screen.getPrimaryDisplay().workArea; return w.isVisible() && w.isAlwaysOnTop() && !w.webContents.isCrashed() && b.y + b.height <= a.y + a.height + 2 && b.x + b.width > a.x && b.x < a.x + a.width ? 'fine' : 'bad'; }));
/** Real proof that both work: the ball answers a press, and the otter does what it is asked. */
const works = async (r: Running) => { await expect.poll(() => windows(r), { timeout: 15_000 }).toEqual(['fine', 'fine']); const page = async (k: string) => { let p; await expect.poll(() => (p = r.app.windows().find((w) => !w.isClosed() && w.url().includes(`/${k}/`))) !== undefined).toBe(true); return p as unknown as Running['pet']; }; const pet = await page('pet'); await r.call('chat.send', { text: 'juggle' }); await expect.poll(() => pet.evaluate(() => document.querySelector<HTMLElement>('#otter')!.dataset.mood), { timeout: 12_000, intervals: [60] }).toBe('juggle'); };

test('comes back after lock, sleep, a missed unlock, hidden windows and crashes', async () => {
  test.setTimeout(110_000); const r = await launch({ settings: { sounds: false, starts: 0, saver: 'off' } }); await works(r);
  await test.step('lock and unlock', async () => { await state(r, 'locked'); await signal(r, 'lock-screen'); await r.panel.waitForTimeout(500); await state(r, 'active'); await signal(r, 'unlock-screen'); await works(r); });
  await test.step('it can be pressed again, even when it was locked with the pointer on it', async () => {
    const page = async (k: string) => { let p: any; await expect.poll(() => (p = r.app.windows().find((w) => !w.isClosed() && w.url().includes(`/${k}/`))) !== undefined).toBe(true); return p as Running['pet']; }, ids = () => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /\/(pet|ball)\//.test(w.webContents.getURL())).map((w) => w.id).sort());
    const before = await ids(); await (await page('pet')).evaluate(() => (window as any).quibbit.call('pet.hover', { over: true })); await state(r, 'locked'); await signal(r, 'lock-screen'); await r.panel.waitForTimeout(300); await state(r, 'active'); await signal(r, 'unlock-screen'); await signal(r, 'resume'); await works(r);
    const after = await ids(); expect(after).toHaveLength(2); expect(after.some((i) => before.includes(i))).toBe(false); const ball = await page('ball'); await ball.locator('#ball').click(); await expect.poll(async () => (await r.call('voice.state')).state, { timeout: 15_000 }).toBe('listening'); await r.call('voice.stop');
  });
  await test.step('sleep while it is locked: awake is not yet unlocked', async () => { await state(r, 'locked'); await signal(r, 'lock-screen'); await signal(r, 'suspend'); await signal(r, 'resume'); await r.panel.waitForTimeout(300); await state(r, 'active'); await signal(r, 'unlock-screen'); await works(r); });
  await test.step('the unlock signal never comes', async () => { await state(r, 'locked'); await signal(r, 'lock-screen'); await r.panel.waitForTimeout(500); await state(r, 'active'); await r.panel.waitForTimeout(8000); await works(r); });
  await test.step('both windows were hidden and lost their place on top', async () => { await r.app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (/\/(pet|ball)\//.test(w.webContents.getURL())) { w.hide(); w.setAlwaysOnTop(false); } }); await signal(r, 'resume'); await works(r); });
  await test.step('a window was closed by force', async () => { await r.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/ball/'))!.destroy(); }); await signal(r, 'unlock-screen'); await works(r); });
  await r.app.close();
});
