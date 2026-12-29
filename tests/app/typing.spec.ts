/** The real windows while someone works elsewhere. The system's idle time and the pointer are made up, the windows and their places are real. */
import { expect, test } from '@playwright/test';
import { launch, type Running } from './launch.ts';

const at = (r: Running) => r.app.evaluate(({ BrowserWindow, screen }) => { const a = screen.getPrimaryDisplay().workArea, mid = (k: string) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(`/${k}/`))!, b = w.getBounds(); return { x: b.x + b.width / 2 - a.x, focus: w.isFocused(), low: a.y + a.height - b.y - b.height, seen: w.isVisible() }; }; return { pet: mid('pet'), ball: mid('ball'), width: a.width }; });

test('the otter and its ball move beside the work once, stay there, and never take the keyboard', async () => {
  test.setTimeout(80_000); const r = await launch({ settings: { sounds: false, starts: 0, saver: 'off', roam: 'floor' } });
  const start = await at(r); await r.app.evaluate(({ powerMonitor, screen }, x) => { const a = screen.getPrimaryDisplay().workArea, p = { x: a.x + Math.round(x), y: a.y + Math.round(a.height * 0.6) }; (screen as any).getCursorScreenPoint = () => p; (powerMonitor as any).getSystemIdleTime = () => 0; }, start.pet.x - 150);
  const off = (s: Awaited<ReturnType<typeof at>>) => Math.abs(s.pet.x - (start.pet.x - 150)) > 380 && Math.abs(s.ball.x - (start.pet.x - 150)) > 380 && !s.pet.focus && !s.ball.focus;
  await expect.poll(async () => off(await at(r)), { timeout: 40_000 }).toBe(true); await r.pet.waitForTimeout(4000); const a = await at(r); await r.pet.waitForTimeout(6000); const b = await at(r); expect(Math.abs(a.pet.x - b.pet.x)).toBeLessThan(3); expect(Math.abs(a.ball.x - b.ball.x)).toBeLessThan(3); expect(off(b)).toBe(true); await r.app.close();
});

test('sees real windows, climbs the line between two of them, and is away during a full-screen film', async () => {
  test.skip(process.platform !== 'win32', 'Only Windows tells where windows are.'); test.setTimeout(100_000); const r = await launch({ args: ['--see-windows'], settings: { sounds: false, starts: 0, saver: 'off', roam: 'all' } });
  const line = await r.app.evaluate(async ({ BrowserWindow, screen }) => { const a = screen.getPrimaryDisplay().workArea, half = Math.round(a.width / 2); for (const x of [a.x + half, a.x]) { const w = new BrowserWindow({ x, y: a.y, width: half, height: a.height, frame: false, thickFrame: false, title: 'test pane', backgroundColor: x === a.x ? '#dfe7ef' : '#f3e9dc' }); w.setAlwaysOnTop(true, 'floating'); await w.loadURL('data:text/html,<title>test pane</title>'); w.focus(); } return half; });
  await r.pet.waitForTimeout(4000); let on = false; for (let k = 0; k < 4 && !on; k++) { await r.call('chat.send', { text: 'climb' }); for (let i = 0; i < 90 && !on; i++) { await r.pet.waitForTimeout(150); const s = await at(r); on = s.pet.low > 80 && s.pet.low < 500 && Math.abs(s.pet.x - line) < 130; } } expect(on).toBe(true); if (process.env.SHOTS) { await r.pet.screenshot({ path: `${process.env.SHOTS}/split.png` }); }
  await r.app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().filter((x) => x.getTitle() === 'test pane').at(-1)!; w.setBounds(screen.getPrimaryDisplay().bounds); w.setFullScreen(true); w.focus(); });
  await expect.poll(async () => (await at(r)).pet.seen, { timeout: 12_000 }).toBe(false); await r.app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === 'test pane') w.destroy(); }); await expect.poll(async () => (await at(r)).pet.seen, { timeout: 12_000 }).toBe(true); await r.app.close();
});
