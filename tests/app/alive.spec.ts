/** The Focus button, a different celebration for each success, and an otter that does not repeat the chat you are already reading. */
import { expect, test } from '@playwright/test';
import { launch } from './launch.ts';

const calm = { headsUp: 0, water: 0, move: 0, posture: 0, lunch: 0, starts: 0, look: 'winter' };
test('starts, shows and stops focus time from the otter and from the window', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: calm }), { pet, panel } = r; pet.setDefaultTimeout(6000); const tap = async () => { for (const phase of ['start', 'end']) await pet.evaluate((p) => (window as any).quibbit.call('pet.drag', { phase: p }), phase); };
  await tap(); const focus = pet.locator('#focus'), timer = pet.getByRole('group', { name: 'Focus timer' }); await focus.click(); await expect(timer).toContainText('15 min'); await pet.getByLabel('More time').click(); await expect(timer).toContainText('20 min'); await pet.getByRole('button', { name: 'Start' }).click(); await expect(timer).toBeHidden(); await expect(focus).toHaveText(/^(20:00|19:\d\d)$/); await expect(focus).toHaveText(/^19:5\d$/);
  expect((await r.call('settings.get')).focusMinutes).toBe(20); await r.call('chat.send', { text: 'how much time is left?' }); await expect.poll(async () => (await r.call('chat.history')).at(-1).text).toMatch(/20 minutes left/i);
  await pet.evaluate(() => (window as any).quibbit.call('panel.open', { page: 'notes' })); await tap(); await focus.click(); await expect(timer).toContainText('left'); await timer.getByRole('button', { name: 'Stop' }).click(); await expect(focus).toHaveText('Focus'); expect((await r.call('focus.get')).until).toBeNull();
  await expect(r.call('focus.start', { minutes: 2 })).rejects.toThrow(); await expect(r.call('focus.start', { minutes: 999 })).rejects.toThrow(); await panel.evaluate(() => 0); await r.app.close();
});

test('celebrates a to-do, the whole list and a reminder in different ways', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: calm }), otter = r.pet.locator('#otter'); for (const text of ['Send the report', 'Buy milk']) await r.call('todos.add', { text }); const [a, b] = await r.call('todos.list');
  await r.call('todos.toggle', { id: a.id }); await expect(otter).toHaveAttribute('data-thing', /^todo\./); await r.call('todos.toggle', { id: b.id }); await expect(otter).toHaveAttribute('data-thing', /^list\./);
  await r.call('reminders.save', { message: 'Call mum', dueAt: Date.now() + 800, repeat: 'none' }); await r.pet.getByRole('button', { name: 'Done' }).click({ timeout: 15_000 }); await expect(otter).toHaveAttribute('data-thing', /^reminder\./); await r.app.close();
});

test('stays quiet above its head while you read the chat, and speaks up when you do not', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: calm }), { panel, pet, app } = r, bubble = pet.locator('#bubble'); const seen = (on: boolean) => app.evaluate(({ BrowserWindow }, yes) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/panel/'))!; (w as any).isFocused = () => yes; }, on);
  const send = async (t: string) => { await panel.getByLabel('Message').fill(t); await panel.getByLabel('Message').press('Enter'); }; await seen(true); await send('what is an api?'); await expect(panel.locator('.line.assistant').last()).toContainText('set of rules'); await pet.waitForTimeout(400); await expect(bubble).toBeHidden();
  await send('thank you'); await expect(bubble).toBeVisible(); await seen(false); await send('what is a leap year?'); await expect(bubble).toContainText('366'); await expect(bubble).not.toContainText('go around the sun'); await expect(bubble.getByRole('button', { name: 'Read all' })).toBeVisible(); await seen(true); await send('what is gravity?'); await expect(panel.locator('.line.assistant').last()).toContainText('pull'); await expect(bubble).toBeHidden(); await app.close();
});

test('lists its actions in the chat, and does the ones that are tapped', async () => {
  test.setTimeout(80_000); const r = await launch(), mood = () => r.pet.evaluate(() => document.querySelector<HTMLElement>('#otter')!.dataset.mood); await r.panel.getByRole('button', { name: 'What tricks can you do?' }).click(); const list = r.panel.locator('.line.assistant').last().locator('.after button'); await expect(list).toHaveCount(12); await r.panel.screenshot({ path: 'test-results/actions.png' });
  for (const [name, does] of [['Jump', 'jump'], ['Dance', 'dance'], ['Climb', 'climb']] as const) { await list.filter({ hasText: name }).click(); await expect.poll(mood, { timeout: 15_000, intervals: [50] }).toBe(does); await expect(list).toHaveCount(12); } await r.pet.screenshot({ path: 'test-results/actions-pet.png' }); await r.app.close();
});
