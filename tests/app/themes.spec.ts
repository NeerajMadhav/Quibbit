/** The colour theme reaches every window at once, and listening along really hears what the computer plays. */
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { launch } from './launch.ts';

const shots = 'test-results/themes'; mkdirSync(shots, { recursive: true });
test('a colour theme changes every window, from Settings and from the chat, and is kept', async () => {
  test.setTimeout(80_000); const r = await launch({ settings: { theme: 'light' } }), { panel, pet } = r; await panel.setViewportSize({ width: 1000, height: 800 }).catch(() => {}); panel.setDefaultTimeout(6000);
  await panel.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Settings', exact: true }).click();
  const bg = (p: typeof panel, pick: string) => p.evaluate((q) => getComputedStyle(document.querySelector(q)!).backgroundColor, pick), seen = new Set<string>(); const group = panel.getByRole('group', { name: 'Colour theme' }); await expect(group.getByRole('radio')).toHaveCount(12); await expect(group.getByRole('radio', { name: 'River' })).toBeChecked();
  for (const name of ['River', 'Black', 'White', 'Red', 'Orange', 'Gold', 'Green', 'Sky', 'Blue', 'Purple', 'Pink', 'Brown']) { await group.getByText(name, { exact: true }).click(); await expect(group.getByRole('radio', { name })).toBeChecked(); const id = name.toLowerCase(); await expect.poll(async () => (await r.call('settings.get')).color).toBe(id); const inside = await panel.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kelp')); await expect.poll(() => pet.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kelp'))).toBe(inside); seen.add(inside + (await bg(panel, 'html'))); if (['Black', 'Red', 'Blue', 'Pink'].includes(name)) await panel.screenshot({ path: `${shots}/${id}.png` }); }
  expect(seen.size).toBe(12); expect((await r.call('settings.get')).theme).toBe('light');
  await panel.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Chat', exact: true }).click(); await panel.getByLabel('Message').fill('change the theme to purple'); await panel.getByLabel('Message').press('Enter'); await expect(panel.locator('.line.assistant').last()).toContainText('purple'); await expect.poll(async () => (await r.call('settings.get')).color).toBe('purple'); await panel.screenshot({ path: `${shots}/chat-purple.png` });
  for (const phase of ['start', 'end']) await pet.evaluate((p) => (window as any).quibbit.call('pet.drag', { phase: p }), phase); await expect(pet.locator('#tools')).toBeVisible(); await pet.screenshot({ path: `${shots}/pet-purple.png` }); await r.app.close();
  const again = await launch({ folder: r.folder, settings: {} }); expect((await again.call('settings.get')).color).toBe('purple'); await again.app.close();
});

test('listens along to the computer, writes it down, and never follows it', async () => {
  test.skip(process.platform !== 'win32', 'Only Windows lets a program hear the computer'); test.setTimeout(80_000); const r = await launch(), { panel, ball, pet } = r;
  // The test flag for a fake microphone also silences the computer. So a silent one is put in here, and the room is never heard.
  await pet.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; });
  await panel.getByRole('button', { name: 'Listen along' }).click(); await expect(panel.getByRole('log', { name: 'What I hear' })).toBeVisible({ timeout: 25_000 });
  // The ball's window stands in for a film: a spoken "remind me", quietly on the real speakers.
  const wav = readFileSync('test-results/speech/reminder.wav').toString('base64'); await ball.evaluate(async (b64) => { const c = new AudioContext(), d = await c.decodeAudioData(Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)).buffer), n = c.createBufferSource(), g = c.createGain(); g.gain.value = 0.15; n.buffer = d; n.connect(g).connect(c.destination); await c.resume(); n.start(); await new Promise((ok) => (n.onended = ok)); }, wav);
  await expect(panel.getByRole('log', { name: 'What I hear' })).toContainText(/meeting/i, { timeout: 25_000 }); await panel.screenshot({ path: `${shots}/along.png` }); await panel.getByRole('button', { name: 'Stop listening' }).click(); const last = panel.locator('.line.assistant').last(); await expect(last).toContainText('I listened along', { timeout: 25_000 }); await expect(last).toContainText(/meeting/i);
  expect(await r.call('reminders.list')).toEqual([]); expect((await r.call('voice.state')).state).toBe('off'); await panel.getByRole('button', { name: 'Save it as a note' }).click(); await expect.poll(async () => (await r.call('notes.list', { search: 'meeting' })).length).toBe(1); await r.app.close();
});
