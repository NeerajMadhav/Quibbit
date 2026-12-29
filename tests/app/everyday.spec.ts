/** The window as people use it every day: pages, themes, dates, insights, the otter's diary, own topics and long answers beside the otter. */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { launch, type Running } from './launch.ts';

const shots = 'test-results/everyday'; mkdirSync(shots, { recursive: true });
let r: Running; test.beforeAll(async () => { r = await launch(); await r.panel.setViewportSize({ width: 1100, height: 820 }).catch(() => {}); }); test.afterAll(async () => { await r.app.close(); });
const go = (name: string) => r.panel.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name, exact: true }).click();
test.describe.configure({ mode: 'serial', timeout: 45_000 }); test.beforeEach(() => r.panel.setDefaultTimeout(6000));

test('pages in order, the way back, and light or dark', async () => {
  const { panel } = r; expect(await panel.getByRole('navigation', { name: 'Pages' }).getByRole('button').allInnerTexts()).toEqual(['Chat', 'Notes', 'Practice', 'Progress', 'History', 'Settings']);
  await expect(panel.locator('.back')).toHaveCount(0); await go('Notes'); await go('History'); await panel.getByRole('button', { name: 'Back to Notes' }).click(); await expect(panel.getByRole('heading', { name: 'Notes and reminders' })).toBeVisible();
  const ground = () => panel.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), before = await ground(); await panel.getByRole('button', { name: /^Switch to/ }).click(); await expect.poll(ground).not.toBe(before); await panel.getByRole('button', { name: /^Switch to/ }).click(); await expect.poll(ground).toBe(before);
});
test('chat adds, changes and plans', async () => {
  const { panel } = r; await go('Chat'); const send = async (t: string) => { await panel.getByLabel('Message').fill(t); await panel.getByLabel('Message').press('Enter'); await expect(panel.locator('.line.user').last()).toContainText(t); };
  await send('addd this into todo bingo milk curd vegiess'); await expect(panel.locator('.line.assistant').last()).toContainText('bingo, milk, curd and veggies'); await send('change bingo to bread'); await expect(panel.locator('.line.assistant').last()).toContainText('is now “Bread”');
  await send('what did you say for my previous question'); await expect(panel.locator('.line.assistant').last()).toContainText('is now “Bread”'); expect((await r.call('todos.list')).map((t: any) => t.text)).toEqual(['Bread', 'Milk', 'Curd', 'Veggies']); await panel.screenshot({ path: `${shots}/chat.png` });
});
test('practice has own and fresh topics', async () => {
  const { panel } = r; await go('Practice'); await expect(panel.getByRole('heading', { name: 'Fresh ideas for you' })).toBeVisible(); await panel.getByLabel('Topic').fill('My startup idea'); await panel.getByRole('button', { name: 'Keep for later' }).click(); await expect(panel.getByRole('button', { name: 'My startup idea', exact: true })).toBeVisible(); await panel.screenshot({ path: `${shots}/practice.png`, fullPage: true });
  await panel.getByRole('button', { name: 'Remove: My startup idea' }).click(); await expect(panel.getByRole('button', { name: 'My startup idea', exact: true })).toHaveCount(0); await panel.getByRole('button', { name: /^Fluency/ }).click(); await panel.getByRole('button', { name: 'Back to all topics' }).click(); await expect(panel.getByRole('heading', { name: 'Practice', exact: true })).toBeVisible();
});
test('insights show real numbers', async () => {
  const { panel } = r; for (const t of (await r.call('todos.list')) as { id: number }[]) await r.call('todos.toggle', { id: t.id }); for (let i = 0; i < 3; i++) await r.call('care.act', { what: 'water' }); await r.call('todos.add', { text: 'Write the report' });
  await go('Progress'); await expect(panel.getByText('You finish what you plan').first()).toBeVisible(); await panel.locator('.days li').last().hover(); await panel.screenshot({ path: `${shots}/progress.png`, fullPage: true });
});
test('history has dates, and the diary of the otter', async () => {
  const { panel } = r; await go('History'); await expect(panel.locator('.history li').first()).toBeVisible(); await panel.getByLabel('When').selectOption('own'); await panel.locator('.date input').first().fill('2020-01-01'); await panel.locator('.date input').last().fill('2020-01-31'); await expect(panel.getByText('Nothing matches that.')).toBeVisible();
  await panel.getByLabel('When').selectOption('today'); await expect(panel.locator('.history li').first()).toBeVisible(); await panel.screenshot({ path: `${shots}/history.png` });
  await expect.poll(async () => (await r.call('diary.list', { offset: 0 })).total, { timeout: 30_000 }).toBeGreaterThan(0); await panel.getByRole('tab', { name: 'Quibbit' }).click(); await expect(panel.locator('.spent li').first()).toBeVisible(); await panel.screenshot({ path: `${shots}/diary.png` });
});
test('settings: learned is folded, own text, every size, menus in the style of the app', async () => {
  const { panel, pet } = r, wide = () => pet.evaluate(() => document.querySelector('#otter')!.getBoundingClientRect().width); await go('Settings'); let last = 0;
  for (const size of [1, 2, 2.5, 3]) { await panel.locator('.field', { has: panel.getByText('Size', { exact: true }) }).locator('select').selectOption(String(size)); await expect.poll(async () => (await r.call('settings.get')).size).toBe(size); await expect.poll(wide).toBeGreaterThan(last); last = await wide(); }
  for (const level of ['hyper', 'sleepy', 'auto', 'normal']) { await panel.getByLabel('How active').selectOption(level); await expect.poll(async () => (await r.call('settings.get')).activity).toBe(level); }
  await panel.getByLabel('How active').click(); await panel.screenshot({ path: `${shots}/menu.png` }); await panel.keyboard.press('Escape');
  await panel.getByRole('tab', { name: 'About you' }).click(); await expect(panel.getByRole('switch', { name: /Remember things/ })).toBeHidden(); await panel.getByText('What I’ve learned about you').click(); await expect(panel.getByRole('switch', { name: /Remember things/ })).toBeVisible(); await panel.getByRole('button', { name: 'Copy the prompt' }).click(); await expect(panel.getByRole('button', { name: 'Copied' })).toBeVisible();
  await panel.getByRole('button', { name: 'Write or paste text' }).click(); await panel.getByLabel('Text', { exact: true }).fill('Our product helps small shops to plan their stock and saves them two hours a day.'); await panel.getByRole('button', { name: 'Save text' }).click(); await expect(panel.getByText('Our product helps small shops to').first()).toBeVisible(); await panel.screenshot({ path: `${shots}/you.png`, fullPage: true });
  await panel.getByRole('button', { name: 'Switch to dark mode' }).click(); await go('Progress'); await expect(panel.locator('.days li').first()).toBeVisible(); await panel.screenshot({ path: `${shots}/progress-dark.png`, fullPage: true });
});
test('a long answer shows only its beginning above the otter, all of it in the chat, and closing the window keeps the otter', async () => {
  const { app, panel, pet } = r; await panel.getByRole('button', { name: 'Switch to light mode' }).click(); await r.call('settings.update', { size: 3 });
  // There is no language model here, so the long answer is one that repeats a long request.
  await r.call('chat.send', { text: `remind me tomorrow at 9 to ${'check the very long list '.repeat(9)}` }).catch(() => {}); await r.call('chat.send', { text: 'what did you say before' }).catch(() => {});
  const p = pet.locator('#bubble p, .bubble p').first(); await expect(p).toBeVisible(); const text = await p.innerText(); await pet.screenshot({ path: `${shots}/bubble.png`, omitBackground: true }); await pet.waitForTimeout(6000); await expect(p).toHaveText(text);
  // Big text belongs in the chat. Above the otter there is only the beginning, and a button for the rest.
  for (let i = 0; i < 4; i++) await r.call('todos.add', { text: `Plan ${i}: ${'something that takes many words to describe, '.repeat(9)}end ${i}` }); await r.call('chat.send', { text: 'what is on my list' }).catch(() => {}); await expect(pet.getByRole('button', { name: 'Read all' })).toBeVisible(); await expect(p).not.toContainText('end 3'); expect((await p.innerText()).length).toBeLessThanOrEqual(180); expect((await r.call('chat.history')).at(-1).text).toContain('end 3'); await pet.screenshot({ path: `${shots}/bubble-long.png` });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/panel/'))!.close(); }); await pet.waitForTimeout(600); expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBeGreaterThanOrEqual(2); await expect(pet.locator('#otter')).toBeVisible();
});
test('gets you ready before a reminder', async () => {
  const own = await launch(), { app, pet, call } = own; await call('chat.send', { text: 'remind me in 30 minutes to join the standup' }); await call('settings.update', { headsUp: 5 }); const [it] = (await call('reminders.list')).filter((x: any) => /standup/i.test(x.message));
  // The clock of the app jumps ahead, to five minutes before.
  await app.evaluate((_, at) => { const real = Date.now, gap = at - real(); Date.now = () => real() + gap; }, it.dueAt - 5 * 60_000 + 1000);
  await expect(pet.locator('#bubble')).toContainText('5 minutes', { timeout: 40_000 }); await expect(pet.locator('#bubble')).toContainText(/standup/i); await pet.screenshot({ path: `${shots}/heads-up.png` }); await pet.getByRole('button', { name: 'I’m ready' }).click(); await expect(pet.locator('#bubble')).not.toContainText('standup'); expect((await call('reminders.list')).find((x: any) => x.id === it.id).state).toBe('scheduled'); await app.close();
});
