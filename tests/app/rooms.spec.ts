/** The three parts of the chat, spoken orders, moving bars, learning paths, and everything that still works without any AI. */
import { expect, test } from '@playwright/test';
import { launch } from './launch.ts';

const shots = process.env.SHOTS, speech = `${process.cwd().replace(/\\/g, '/')}/test-results/speech/rooms.wav`, /** A program that is not there, so there is no AI at all. */ none = { localEngine: 'server', serverUrl: 'http://localhost:9999/v1', serverModel: 'none' };

test('by voice: turns on No sleep, moves to a talk by itself, waits through a pause, and shows bars that move with the voice', async () => {
  test.setTimeout(120_000); const r = await launch({ microphone: speech, settings: { speakReplies: false, sounds: false, ...none } }), { app, pet, panel, call } = r;
  await panel.evaluate(() => { const w = window as any; w.high = 0; w.voices = 0; setInterval(() => { for (const b of document.querySelectorAll<HTMLElement>('.waves i')) w.high = Math.max(w.high, +(/scaleY\((.*)\)/.exec(b.style.transform)?.[1] ?? 0)); if (document.querySelector('.waves.voice')) w.voices++; }, 40); });
  await call('voice.start', { target: 'chat' }); await expect(panel.locator('.waves')).toBeVisible(); await expect(pet.locator('#waves')).toBeVisible();
  await expect.poll(() => panel.evaluate(() => (window as any).voices), { timeout: 20_000 }).toBeGreaterThan(3); if (shots) { await panel.screenshot({ path: `${shots}/bars.png` }); await pet.screenshot({ path: `${shots}/pet-bars.png` }); } expect(await panel.evaluate(() => (window as any).high)).toBeGreaterThan(0.35);
  await expect.poll(async () => (await call('settings.get')).keepAwake, { timeout: 30_000 }).toBe(true); await expect.poll(async () => (await call('settings.get')).room, { timeout: 40_000 }).toBe('talk');
  // More than a second to think in the middle of a story is still one message.
  await expect.poll(async () => (await call('chat.history')).filter((m: any) => m.role === 'user' && /manager.*(?:nobody|word)/i.test(m.text)).length, { timeout: 45_000 }).toBe(1);
  await expect.poll(async () => (await call('chat.history')).at(-1)?.role, { timeout: 30_000 }).toBe('assistant'); await expect(panel.getByRole('tab', { name: 'Conversation' })).toHaveAttribute('aria-selected', 'true'); console.info((await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join('\n'));
  await call('voice.stop'); await expect(pet.locator('#waves')).toBeHidden(); if (shots) await panel.screenshot({ path: `${shots}/talk.png` }); await app.close();
});

test('without any AI: a clear warning, and everything else works by typing', async () => {
  const { app, panel, call } = await launch({ settings: none }); const box = panel.getByRole('textbox', { name: /message/i }).first(), say = async (t: string) => { const n = (await call('chat.history')).length; await box.fill(t); await box.press('Enter'); await expect.poll(async () => { const h = await call('chat.history'); return h.length !== n && h.at(-1)?.role === 'assistant'; }, { timeout: 15_000 }).toBe(true); return (await call('chat.history')).at(-1).text as string; };
  await say('Tell me what you think about old trains'); await expect(panel.getByText('The AI does not answer.')).toBeVisible({ timeout: 15_000 }); if (shots) await panel.screenshot({ path: `${shots}/no-ai.png` });
  await say('add milk and eggs to my list'); expect(await call('todos.list')).toHaveLength(2); await say('remind me tomorrow at 5 pm to call the bank'); expect(await call('reminders.list')).toHaveLength(1); if (shots) await panel.screenshot({ path: `${shots}/orders.png` }); expect(await say('how much battery is left?')).toMatch(/battery/); expect(await say('how much memory is free')).toMatch(/GB of memory/); expect(await say('tell me when my program is done')).toMatch(/Which one/); expect(await say('use the online AI')).toMatch(/not ready/);
  await panel.getByRole('button', { name: 'Chat', exact: true }).click(); await panel.getByRole('tab', { name: 'Conversation' }).click(); await say('My father is in hospital and I am worried'); await say('Just listen'); await say('He was always so strong'); if (shots) await panel.screenshot({ path: `${shots}/talk-typed.png` });
  await panel.getByRole('tab', { name: 'General' }).click(); await expect(panel.getByText('He was always so strong')).toBeHidden(); expect((await call('history.list', { search: 'hospital', kind: 'all', offset: 0 })).total).toBe(0);
  await say('delete the chat'); await panel.getByRole('button', { name: 'Yes, delete them' }).click(); await expect.poll(async () => (await call('chat.history')).length).toBe(1); await panel.getByRole('tab', { name: 'Conversation' }).click(); await expect(panel.getByText('He was always so strong')).toBeVisible(); await app.close();
});

test('any topic becomes ordered steps that can be practised, ticked, removed and brought back', async () => {
  const { app, panel, call } = await launch({ settings: none, page: 'practice' }); await panel.getByRole('button', { name: 'Practice', exact: true }).click(); await panel.getByRole('textbox', { name: 'Topic' }).fill('How solar panels work'); await panel.getByRole('button', { name: 'Plan it step by step' }).click();
  const path = panel.locator('.learn-path'); await expect(path).toBeVisible(); expect(await path.locator('li').count()).toBeGreaterThan(4); expect((await path.boundingBox())!.height).toBeGreaterThan(250); await path.getByRole('checkbox').first().click(); await expect(path.locator('summary')).toContainText('1 of'); if (shots) await panel.screenshot({ path: `${shots}/path.png` });
  await path.getByRole('button', { name: 'Remove this path' }).click(); await expect(path).toBeHidden(); await panel.getByRole('button', { name: 'Undo' }).click(); await expect(path.locator('summary')).toContainText('1 of'); await path.getByRole('button', { name: 'Start', exact: true }).click(); await expect.poll(async () => Boolean(await call('practice.current')), { timeout: 20_000 }).toBe(true);
  await panel.setViewportSize({ width: 380, height: 720 }); await call('practice.finish'); await panel.getByRole('button', { name: 'Chat', exact: true }).click(); expect(await panel.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); if (shots) await panel.screenshot({ path: `${shots}/narrow.png` }); await app.close();
});
