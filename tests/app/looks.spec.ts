/** Settings, used like a person: taking things off with None, the new colour, and the cards that make the otter do something. */
import { expect, test } from '@playwright/test';
import { launch } from './launch.ts';

test('None takes things off, and an action card makes the otter do it', async () => {
  const r = await launch({ settings: { look: 'winter' } }), { panel, pet } = r, worn = () => pet.locator('canvas').first().getAttribute('data-wear'); await panel.setViewportSize({ width: 1000, height: 860 });
  await panel.getByRole('button', { name: 'Settings' }).first().click(); await expect.poll(worn).toContain('winter.beanie');
  await panel.getByRole('button', { name: 'None: On its head' }).click(); await expect.poll(worn).not.toContain('winter.beanie'); await expect(panel.getByRole('button', { name: 'None: On its head' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'None: Round its neck' }).click(); await expect.poll(worn).toContain('bare');
  for (const name of ['On its face', 'In the air', 'Toys, food and friends']) await expect(panel.getByRole('button', { name: `None: ${name}` })).toBeVisible();
  await panel.getByRole('button', { name: 'Santa hat' }).click(); await expect.poll(worn).toContain('winter.santa');
  await panel.getByRole('radio', { name: 'Sky' }).check({ force: true }); await expect.poll(async () => (await r.call('settings.get')).color).toBe('sky');
  await panel.getByRole('tab', { name: /How to use me/ }).click();
  for (const [name, mood] of [['Jump', 'jump'], ['Climb', 'climb'], ['Dance', 'dance']] as const) { await panel.getByRole('button', { name: new RegExp(`^${name}`) }).click(); await expect(pet.locator(`canvas[data-mood="${mood}"]`)).toHaveCount(1, { timeout: 15_000 }); }
  await r.app.close();
});
