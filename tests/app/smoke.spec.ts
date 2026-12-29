import { expect, test } from '@playwright/test';
import { launch } from './launch.ts';
const shots = process.env.SHOTS;
test('first run: welcome, chat with the model already on this laptop, reminder with undo', async () => {
  const { app, pet, panel, call } = await launch({ welcome: true });
  const problems: string[] = []; for (const p of [pet, panel]) p.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await expect(panel.getByRole('heading', { name: "Hi, I'm Quibbit!" })).toBeVisible(); await panel.waitForTimeout(600); if (shots) await panel.screenshot({ path: `${shots}/welcome.png` });
  await panel.getByLabel('What should I call you?').fill('Asha'); await panel.getByRole('button', { name: 'Start talking' }).click();
  await expect(panel.getByText("Hi, Asha! What's on your mind?")).toBeVisible(); await call('settings.update', { speakReplies: false });
  if (shots) await panel.screenshot({ path: `${shots}/chat-empty.png` });
  const box = panel.getByLabel('Message'); await box.fill('Remind me tomorrow at 2 pm about the project meeting'); await box.press('Enter');
  await expect(panel.getByText(/Done! Tomorrow at 2:00 PM: the project meeting|Done! Tomorrow at 2:00 PM/)).toBeVisible(); expect(await call('reminders.list')).toHaveLength(1);
  await panel.getByRole('button', { name: 'Undo' }).first().click(); await expect.poll(() => call('reminders.list')).toHaveLength(0);
  const working = async () => expect((await call('chat.history')).filter((m: any) => m.card?.type === 'problem')).toEqual([]);
  const began = Date.now(); await box.fill('Hello! What do otters eat?'); await box.press('Enter'); await expect(panel.locator('.line.assistant').nth(1)).toBeVisible({ timeout: 60_000 }); await expect(panel.getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 60_000 });
  console.info('reply after', Date.now() - began, 'ms:', await panel.locator('.line.assistant p').last().innerText());
  await working();
  if (shots) { await panel.screenshot({ path: `${shots}/chat.png` }); await pet.screenshot({ path: `${shots}/pet.png`, omitBackground: true }); }
  console.info(await call('diagnostics.get')); expect(problems).toEqual([]); await app.close();
});
test('opened from the desktop shortcut, closing the window keeps the otter, or asks when they chose that', async () => {
  const { app, pet, call } = await launch({ args: ['--open'] }); await call('settings.update', { closing: 'ask' }); const answer = (response: number, always: boolean) => app.evaluate(({ dialog }, [r, c]) => { (dialog as any).showMessageBox = async () => { (globalThis as any).asked = ((globalThis as any).asked ?? 0) + 1; return { response: r, checkboxChecked: c }; }; }, [response, always] as const);
  const shut = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/panel/'))!.close()), open = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('/panel/')));
  await answer(2, false); await shut(); await expect.poll(() => app.evaluate(() => (globalThis as any).asked)).toBe(1); expect(await open()).toBe(true);
  await answer(1, false); await shut(); await expect.poll(open).toBe(false); await expect(pet.locator('#otter')).toBeVisible();
  // A second tap brings the window back in the copy that runs.
  await app.evaluate(({ app: a }) => { a.emit('second-instance', {}, ['quibbit', '--open'], ''); }); await expect.poll(open).toBe(true); const gone = app.waitForEvent('close'); await answer(0, true); await shut(); await gone;
});

test('keyboard shortcut: chosen in Settings by pressing it, opens the window ready to type, and is kept', async () => {
  // Stands in for the system, so the test never takes keys from the person at this laptop.
  const r = await launch({ settings: { talkKeys: 'CommandOrControl+Alt+Shift+F22', openKeys: 'CommandOrControl+Alt+Shift+F23' } }), { app, panel, call } = r;
  // This one is about the real focus, which launch() replaces.
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) delete (w as any).isFocused; });
  await app.evaluate(({ globalShortcut }) => { const on = ((globalThis as any).on = new Map<string, () => void>()); globalShortcut.unregisterAll(); globalShortcut.register = ((k: string, act: () => void) => { if (k === 'CommandOrControl+Alt+T') return false; on.set(k, act); return true; }) as any; globalShortcut.unregister = ((k: string) => { on.delete(k); }) as any; });
  await panel.getByRole('button', { name: 'Settings', exact: true }).click(); const change = panel.getByRole('button', { name: /^Open Quibbit: / }); await change.click(); await expect(change).toHaveText('Press keys…');
  await panel.keyboard.press('Control+C'); await expect(panel.getByText(/needed by other programs/)).toBeVisible(); await panel.keyboard.press('Control+Shift+K'); await expect(change).toHaveText('Ctrl + Shift + K'); expect((await call('settings.get')).openKeys).toBe('CommandOrControl+Shift+K'); if (process.env.SHOTS) await change.scrollIntoViewIfNeeded().then(() => panel.screenshot({ path: `${process.env.SHOTS}/keys.png` }));
  // Keys that another program has are refused, and the old ones stay.
  await change.click(); await panel.keyboard.press('Control+Alt+T'); await expect(panel.getByText(/Another program already uses/)).toBeVisible(); await expect(change).toHaveText('Ctrl + Shift + K');
  const press = () => app.evaluate(() => (globalThis as any).on.get('CommandOrControl+Shift+K')()), win = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/panel/')); return w ? (w.isMinimized() ? 'away' : w.isFocused() ? 'front' : 'behind') : 'closed'; });
  await panel.getByRole('button', { name: 'Chat', exact: true }).click(); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/panel/'))!.minimize()); await expect.poll(win).toBe('away'); await press(); await expect.poll(win).toBe('front'); await expect(panel.getByLabel('Message')).toBeFocused(); await press(); await expect.poll(win).toBe('away');
  await app.close(); const again = await launch({ folder: r.folder }); expect((await again.call('settings.get')).openKeys).toBe('CommandOrControl+Shift+K'); await again.app.close();
});
