/** The app closes in the middle of a conversation, starts again, and goes on. */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { launch } from './launch.ts';

test('goes on with the conversation after the app was closed', async () => {
  test.setTimeout(80_000); mkdirSync('test-results/thread', { recursive: true }); const a = await launch(); const type = async (r: typeof a, t: string) => { await r.panel.getByPlaceholder('Type a message').fill(t); await r.panel.getByRole('button', { name: 'Send', exact: true }).click(); };
  await type(a, 'remind me to call the bank'); await expect(a.panel.locator('.line.assistant').last()).toContainText(/what time|when/i); await a.app.close();
  const b = await launch({ folder: a.folder }); await expect(b.panel.locator('.line.user').last()).toContainText('call the bank'); await type(b, 'where were we?'); await expect(b.panel.locator('.line.assistant').last()).toContainText('Let’s go on! I asked:');
  await type(b, 'tomorrow at 5 pm'); await expect.poll(async () => (await b.call('reminders.list')).map((r: any) => r.message.toLowerCase())).toEqual(['call the bank']); await b.panel.screenshot({ path: 'test-results/thread/after.png' }); await b.app.close();
});
