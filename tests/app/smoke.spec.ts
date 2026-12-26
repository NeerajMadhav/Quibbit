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
