/** Long jobs, calls and presentations in the real app. The clipboard, the menus and the notices of the system are caught, so a test never touches those of the person at this laptop. */
import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { launch, type Running } from './launch.ts';

const shots = process.env.SHOTS;
/** Every notice of the system since the start, instead of showing it. */
const catchNotices = (r: Running) => r.app.evaluate(({ Notification }) => { const all: unknown[] = ((globalThis as any).notices = []); Notification.prototype.show = function (this: any) { all.push({ title: this.title, body: this.body, silent: this.silent }); }; });
const notices = (r: Running) => r.app.evaluate(() => (globalThis as any).notices as { title: string; body: string; silent: boolean }[]);
const seen = (r: Running) => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/pet/'))!.isVisible());

test('fix my English: a copied sentence comes back corrected with the reason, and nothing opens or takes the keyboard', async () => {
  const r = await launch(), { app, pet, panel, call } = r; const copy = (text: string) => app.evaluate((_, t) => { (globalThis as any).copied = t; }, text);
  await app.evaluate(({ clipboard, globalShortcut }) => { const g = globalThis as any; g.copied = ''; g.on = new Map(); clipboard.readText = async () => g.copied; clipboard.writeText = async (t: string) => { g.copied = t; }; clipboard.has = async () => Boolean(g.secret); globalShortcut.unregisterAll(); globalShortcut.register = ((k: string, act: () => void) => { g.on.set(k, act); return true; }) as any; globalShortcut.unregister = ((k: string) => { g.on.delete(k); }) as any; });
  await call('settings.update', { fixKeys: 'CommandOrControl+Alt+Shift+F21' }); const press = () => app.evaluate(() => (globalThis as any).on.get('CommandOrControl+Alt+Shift+F21')()); await panel.close(); const windows = app.windows().length;
  await copy('Hi Priya, he don\'t agree and we discussed about the plan. See https://example.com/plan'); await press(); await expect(pet.getByText('Hi Priya, he doesn\'t agree and we discussed the plan. See https://example.com/plan')).toBeVisible(); await expect(pet.locator('#bubble .why')).toContainText('Use “doesn’t” with he, she and it.'); if (shots) await pet.screenshot({ path: `${shots}/fix.png` });
  expect(app.windows().length).toBe(windows); expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getFocusedWindow() === null)).toBe(true);
  await pet.getByRole('button', { name: 'Copy it' }).click(); await expect(pet.getByText(/^Copied\. Paste it with/)).toBeVisible(); expect(await app.evaluate(() => (globalThis as any).copied)).toBe('Hi Priya, he doesn\'t agree and we discussed the plan. See https://example.com/plan');
  await press(); await expect(pet.getByText(/no common mistakes/)).toBeVisible(); await copy(''); await press(); await expect(pet.getByText(/Copy a sentence first/)).toBeVisible(); await copy('sk-proj-a8Hd72kLmP0qRstUvWxYz123456'); await press(); await expect(pet.getByText(/does not look like a sentence/)).toBeVisible(); await app.evaluate(() => { (globalThis as any).secret = true; }); await press(); await expect(pet.getByText(/copied as a secret/)).toBeVisible(); await app.evaluate(() => { (globalThis as any).secret = false; });
  // Hidden by the person: it comes for this one answer and goes away again.
  await app.evaluate(({ Menu }) => { const real = Menu.buildFromTemplate.bind(Menu); Menu.buildFromTemplate = (t) => { const m = real(t); (globalThis as any).menu = m; m.popup = () => {}; return m; }; }); await pet.locator('#otter').dispatchEvent('contextmenu'); await expect.poll(() => app.evaluate(() => Boolean((globalThis as any).menu))).toBe(true); await app.evaluate(() => (globalThis as any).menu.items.find((i: any) => i.label === 'Hide the otter').click()); await expect.poll(() => seen(r)).toBe(false);
  await copy('Hello there, my friend.'); await press(); await expect.poll(() => seen(r)).toBe(true); await expect.poll(() => seen(r), { timeout: 15_000 }).toBe(false); await app.close();
});

test('tell me when it is done: a running program is chosen in the menu, and its end is told', async () => {
  const r = await launch(), { app, pet } = r; await catchNotices(r); const job = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)']);
  await app.evaluate(({ Menu }) => { const real = Menu.buildFromTemplate.bind(Menu); (globalThis as any).menus = []; Menu.buildFromTemplate = (t) => { const m = real(t); m.popup = () => { (globalThis as any).menus.push(m); }; return m; }; });
  await pet.locator('#otter').dispatchEvent('contextmenu'); await expect.poll(() => app.evaluate(() => (globalThis as any).menus.length)).toBe(1); await app.evaluate(() => (globalThis as any).menus[0].items.find((i: any) => i.label.startsWith('Tell me when')).click()); await expect.poll(() => app.evaluate(() => (globalThis as any).menus.length), { timeout: 25_000 }).toBe(2);
  const labels = await app.evaluate(() => { const all = (globalThis as any).menus[1].items.flatMap((i: any) => (i.submenu ? i.submenu.items : [i])); return all.map((i: any) => i.label as string); }); expect(labels[0]).toBe('Tell me when this ends:'); expect(labels.some((l: string) => /^node .*less than a minute/.test(l))).toBe(true); expect(labels.join()).not.toContain('setTimeout');
  // The newest node is the one this test started.
  await app.evaluate(() => { const all = (globalThis as any).menus[1].items.flatMap((i: any) => (i.submenu ? i.submenu.items : [i])); for (const i of all) if (/^node\s+\(less than a minute/.test(i.label)) i.click(); }); await expect(pet.getByText(/I’ll tell you when node ends/)).toBeVisible();
  job.kill(); await expect.poll(async () => (await notices(r)).some((n) => n.title === 'A program has ended'), { timeout: 15_000 }).toBe(true); await expect(pet.getByText(/^node has ended after less than a minute/)).toBeVisible({ timeout: 30_000 }); if (shots) await pet.screenshot({ path: `${shots}/ended.png` }); await app.close();
});

test('a low battery with No sleep on, and memory that stays low, are told in time', async () => {
  test.setTimeout(200_000); const r = await launch({ settings: { keepAwake: true, saver: 'off' } }), { app, pet } = r; await catchNotices(r);
  await pet.evaluate(() => { (navigator as any).getBattery = async () => ({ level: 0.18 }); }); await app.evaluate(({ powerMonitor }) => { (powerMonitor as any).isOnBatteryPower = () => true; (process as any).getBuiltinModule('os').freemem = () => 3e8; });
  await expect(pet.getByText(/Only 18% battery left, and No sleep is on/)).toBeVisible({ timeout: 45_000 }); if (shots) await pet.screenshot({ path: `${shots}/battery.png` });
  await expect.poll(async () => (await notices(r)).map((n) => n.title), { timeout: 110_000 }).toEqual(['Plug in the charger', 'Memory is almost full']); await expect(pet.getByText(/almost out of memory/)).toBeVisible({ timeout: 70_000 }); await app.close();
});

test('a presentation: the reminder comes without its words, the details afterwards, and both windows stay out of a shared screen', async () => {
  test.skip(process.platform !== 'win32', 'Only Windows tells what fills the screen.'); test.setTimeout(100_000); const r = await launch({ args: ['--see-windows'], settings: { sounds: true, starts: 0, saver: 'off' } }), { app, pet, call } = r; await catchNotices(r);
  const hidden = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.webContents.getURL().split('/')[3], w.isContentProtected()].join(' ')).sort()); expect(await hidden()).toEqual(['ball true', 'panel false', 'pet true']); await call('settings.update', { hideShared: false }); expect(await hidden()).toEqual(['ball false', 'panel false', 'pet false']); await call('settings.update', { hideShared: true });
  await app.evaluate(async ({ BrowserWindow, screen }) => { const w = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, title: 'slides', backgroundColor: '#dfe7ef' }); await w.loadURL('data:text/html,<title>slides</title>'); w.setFullScreen(true); w.focus(); }); await expect.poll(() => seen(r), { timeout: 15_000 }).toBe(false);
  await call('reminders.save', { message: 'Ask for a raise', dueAt: Date.now() + 1000, repeat: 'none' }); await expect(pet.getByText('You have a reminder', { exact: true })).toBeVisible({ timeout: 15_000 }); await expect(pet.getByText('Ask for a raise')).toHaveCount(0); if (shots) await pet.screenshot({ path: `${shots}/private.png` });
  // It goes out of the way by itself, and comes back with the words.
  await expect.poll(() => seen(r), { timeout: 20_000 }).toBe(false); expect(await notices(r)).toEqual([{ title: 'You have a reminder', body: '', silent: true }]);
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === 'slides') w.destroy(); }); await expect(pet.getByText('Ask for a raise')).toBeVisible({ timeout: 20_000 }); await pet.getByRole('button', { name: 'Done' }).click(); await expect(pet.locator('#bubble')).toBeHidden(); await app.close();
});
