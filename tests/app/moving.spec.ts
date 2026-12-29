/** One file carries everything to a new computer. Then the pages for growing, battery and storage. */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, type Running } from './launch.ts';

const shots = 'test-results/moving'; mkdirSync(shots, { recursive: true }); test.describe.configure({ mode: 'serial', timeout: 90_000 });
const page = (r: Running, name: string) => r.panel.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name, exact: true }).click();

test('teach, export everything, import on a new computer', async () => {
  const old = await launch({ settings: { petName: 'Momo', headsUp: 15 } }); await old.panel.setViewportSize({ width: 1100, height: 820 }).catch(() => {}); old.panel.setDefaultTimeout(8000);
  const send = async (t: string) => { await old.panel.getByLabel('Message').fill(t); await old.panel.getByLabel('Message').press('Enter'); await expect(old.panel.locator('.line.user').last()).toContainText(t); }, last = old.panel.locator('.line.assistant').last();
  await send('when I say good night, say Sleep well, captain'); await expect(last).toContainText('Learned'); await send('good night'); await expect(last).toContainText('Sleep well, captain');
  await old.panel.getByRole('button', { name: 'Improve this answer' }).click(); await old.panel.getByLabel(/Next time I say/).fill('Sweet dreams, captain!'); await old.panel.screenshot({ path: `${shots}/improve.png` }); await old.panel.getByRole('button', { name: 'Teach me', exact: true }).click(); await expect(old.panel.getByLabel(/Next time I say/)).toHaveCount(0); await send('Good night!'); await expect(last).toContainText('Sweet dreams');
  await send('dance'); await expect.poll(async () => (await old.call('growth.get')).likes).toContain('dancing'); await old.call('todos.add', { text: 'Pack the bags' });
  await page(old, 'Settings'); await old.panel.getByRole('tab', { name: 'Data and help' }).click(); const file = join(old.folder, 'everything.db');
  await old.app.evaluate(({ dialog }, p) => { (dialog as any).showSaveDialog = async () => ({ canceled: false, filePath: p }); }, file); await old.panel.getByRole('button', { name: 'Export everything' }).click(); await expect(old.panel.getByText(/Saved everything to/)).toBeVisible();

  const fresh = await launch({ welcome: true }); fresh.panel.setDefaultTimeout(8000); await fresh.app.evaluate(({ dialog, app }, p) => { const g = globalThis as any; (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); (dialog as any).showMessageBox = async (...a: any[]) => { g.asked = a.at(-1); return { response: g.answer ?? 0 }; }; (app as any).relaunch = () => {}; }, file);
  await fresh.panel.screenshot({ path: `${shots}/welcome.png` }); await fresh.panel.getByRole('button', { name: 'Import everything' }).click(); await expect.poll(() => fresh.app.evaluate(() => (globalThis as any).asked)).toMatchObject({ message: expect.stringContaining('Momo'), detail: expect.stringContaining('1 to-do') });
  // "Cancel" changed nothing. Now for real.
  expect((await fresh.call('settings.get')).petName).toBe('Quibbit'); const gone = fresh.app.waitForEvent('close'); await fresh.app.evaluate(({ dialog }) => { (dialog as any).showMessageBox = async () => ({ response: 1 }); }); await fresh.panel.getByRole('button', { name: 'Import everything' }).click(); await gone; await old.app.close();
  const next = await launch({ folder: fresh.folder, welcome: true }); expect(await next.call('settings.get')).toMatchObject({ petName: 'Momo', headsUp: 15, onboarded: true }); expect((await next.call('todos.list')).map((t: any) => t.text)).toEqual(['Pack the bags']); expect(await next.call('growth.get')).toMatchObject({ likes: ['dancing'], phrases: [{ does: 'Sweet dreams, captain!' }] });
  await expect.poll(async () => JSON.stringify(await next.call('chat.history')), { timeout: 20_000 }).toContain('with everything we had before'); await next.app.close();
});

test('growing, battery and storage pages', async () => {
  const r = await launch(), { panel } = r; await panel.setViewportSize({ width: 1100, height: 820 }).catch(() => {}); panel.setDefaultTimeout(8000);
  await r.call('growth.teach', { say: 'good night', kind: 'say', does: 'Sleep well!' }); await expect(r.call('growth.teach', { say: 'stop', kind: 'say', does: 'no' })).rejects.toThrow(/another phrase/); await page(r, 'Progress'); await expect(panel.getByRole('heading', { name: 'How well I understand you' })).toBeVisible();
  await panel.getByRole('button', { name: 'Teach me' }).click(); await panel.getByLabel('When I say').fill('party'); await panel.getByLabel('You should').selectOption('do'); await panel.getByRole('textbox', { name: 'Words' }).fill('dance'); await panel.getByRole('button', { name: 'Save', exact: true }).click(); await expect(panel.getByRole('list', { name: 'Taught phrases' }).getByRole('listitem')).toHaveCount(2);
  await panel.getByRole('button', { name: 'Forget: good night' }).click(); await expect(panel.getByRole('list', { name: 'Taught phrases' }).getByRole('listitem')).toHaveCount(1); await panel.locator('.growing').screenshot({ path: `${shots}/growing.png` });
  await page(r, 'Settings'); await panel.getByRole('tab', { name: 'Data and help' }).click(); await panel.getByLabel('Battery saver').selectOption('on'); await expect.poll(async () => (await r.call('system.usage')).saving, { timeout: 5000 }).toBe(true); await expect.poll(async () => (await r.call('system.usage')).now, { timeout: 70_000, intervals: [3000] }).not.toBeNull();
  await panel.getByRole('button', { name: 'Clean up' }).click(); await expect(panel.getByText(/^(Freed|Already clean)/)).toBeVisible(); await panel.screenshot({ path: `${shots}/usage.png`, fullPage: true }); await panel.getByRole('button', { name: 'Switch to dark mode' }).click(); await panel.screenshot({ path: `${shots}/usage-dark.png`, fullPage: true }); await r.call('todos.add', { text: 'Still works' }); await r.app.close();
});

test('brings up what was saved, and never saves the question', async () => {
  const r = await launch(), { panel } = r; await panel.setViewportSize({ width: 1100, height: 820 }).catch(() => {}); panel.setDefaultTimeout(8000); const at = new Date(Date.now() + 86_400_000); at.setHours(14, 0, 0, 0);
  await r.call('reminders.save', { message: 'Office meeting', dueAt: at.getTime(), repeat: 'none' }); await r.call('todos.add', { text: 'Call the client' }); await r.call('notes.save', { title: 'Pricing', text: 'The client wants a yearly price.' }); await panel.evaluate(() => (window as any).quibbit.call('panel.open', { page: 'chat' }));
  const ask = async (t: string, want: RegExp) => { await panel.getByLabel('Message').fill(t); await panel.getByLabel('Message').press('Enter'); await expect(panel.locator('.line.user').last()).toContainText(t); await expect(panel.locator('.line.assistant').last()).toContainText(want); };
  await ask('can you bring me up some reminder regarding the uh office meeting at 2 o\'clock', /2:00.*office meeting/i); await ask('is there anything about the client', /Call the client.*yearly price/); await ask('how is my practice going', /not practised yet/); expect(await r.call('reminders.list')).toHaveLength(1); await panel.screenshot({ path: `${shots}/find.png` }); await r.app.close();
});

test('keeps the chosen size and stays visible, also while it saves battery', async () => {
  const r = await launch({ settings: { saver: 'on', activity: 'calm' } }); const { pet } = r; expect((await r.call('system.usage')).saving).toBe(true);
  /** Watches every frame for some seconds: how far its size strays from the chosen one, and whether something is drawn. */
  const watch = (seconds: number) => pet.evaluate(async (s) => { const c = document.querySelector<HTMLCanvasElement>('#otter')!, chosen = parseFloat(c.style.width); let least = 9, most = 0, blank = 0; const end = performance.now() + s * 1000; while (performance.now() < end) { const m = new DOMMatrix(getComputedStyle(c).transform), h = Math.hypot(m.c, m.d), w = Math.hypot(m.a, m.b); least = Math.min(least, h, w); most = Math.max(most, h, w); if (!c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0)) blank++; await new Promise((ok) => setTimeout(ok, 40)); } return { chosen, least, most, blank }; }, seconds);
  for (const [size, wide] of [[3, 2], [1, 1], [4, 3]] as const) {
    await r.call('settings.update', { size }); await r.call('chat.send', { text: 'jump' }); const seen = await watch(5); expect(seen.chosen % wide).toBe(0); expect(seen.least, JSON.stringify(seen)).toBeGreaterThan(0.6); expect(seen.most, JSON.stringify(seen)).toBeLessThan(1.4); expect(seen.blank).toBe(0);
  }
  await r.app.close();
});
