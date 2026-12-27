import { expect, test } from '@playwright/test';
import { launch } from './launch.ts';
/** Made by scripts/make-test-speech.mts with Quibbit's own voice. */
const speech = (name: string) => `${process.cwd().replace(/\\/g, '/')}/test-results/speech/${name}.wav`;

test('spoken request becomes a reminder, and the reply is spoken aloud', async () => {
  const { app, pet, panel, call } = await launch({ microphone: speech('reminder'), settings: { speakReplies: true, volume: 0 } }); await call('voice.start', { target: 'chat' });
  await expect.poll(async () => (await call('reminders.list')).length, { timeout: 40_000 }).toBe(1);
  // The voice pauses between its two sentences, so the second one may arrive on its own.
  await expect.poll(async () => (await call('reminders.list'))[0].message.toLowerCase(), { timeout: 20_000 }).toContain('meeting'); const [r] = await call('reminders.list');
  expect(new Date(r.dueAt).getHours()).toBe(14); expect(r.message.toLowerCase()).toContain('meeting'); await expect(pet.locator('#otter')).toHaveAttribute('data-mood', 'talk', { timeout: 20_000 });
  await expect.poll(async () => (await call('voice.state')).state, { timeout: 30_000 }).toBe('listening'); await panel.getByRole('button', { name: 'Stop' }).click(); expect((await call('voice.state')).state).toBe('off');
  expect((await call('chat.history')).filter((m: any) => m.card?.type === 'problem')).toEqual([]); console.info((await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join('\n'), '\n', (await call('diagnostics.get')).split('\n').filter((l: string) => /Voice reply|problem|none|"/.test(l)).join('\n')); await app.close();
});
test('live conversation: hears a question, thinks, and starts speaking the answer', async () => {
  const { app, call } = await launch({ microphone: speech('question'), settings: { speakReplies: true, volume: 0 } }); await new Promise((r) => setTimeout(r, 12_000)); await call('voice.start', { target: 'chat' });
  await expect.poll(async () => (await call('chat.history')).length, { timeout: 40_000 }).toBeGreaterThan(1); await expect.poll(async () => /Voice reply/.test(await call('diagnostics.get')), { timeout: 20_000 }).toBe(true);
  expect((await call('chat.history')).filter((m: any) => m.card?.type === 'problem')).toEqual([]); console.info((await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join('\n'), '\n', (await call('diagnostics.get')).split('\n').filter((l: string) => /Voice reply/.test(l)).join('\n')); await app.close();
});
test('spoken practice is measured with real timing', async () => {
  const { app, panel, call } = await launch({ microphone: speech('practice') }); await call('practice.start', { topic: 'Prompt chaining', style: 'explain' }); await panel.getByRole('button', { name: 'Practice', exact: true }).click();
  await panel.getByRole('button', { name: 'Say it in your own words' }).click(); await panel.waitForTimeout(17_000); await panel.getByRole('button', { name: "I'm finished" }).click(); await expect(panel.locator('.strength')).toBeVisible({ timeout: 40_000 });
  const f = (await call('practice.current')).attempts[0]; expect(f.measurement.wordsPerMinute).toBeGreaterThan(70); expect(f.measurement.wordsPerMinute).toBeLessThan(260); expect(f.points.filter((p: any) => p.covered).length).toBeGreaterThan(2);
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/practice.png`, fullPage: true }); console.info(f.transcript, '\n', JSON.stringify(f.scores), f.measurement.wordsPerMinute, 'wpm', f.fixes.map((x: any) => x.title)); await app.close();
});
test('stops talking when interrupted, and answers the new request', async () => {
  const { app, panel, call } = await launch({ microphone: speech('interrupt'), settings: { speakReplies: true, volume: 0 } }); await new Promise((r) => setTimeout(r, 9000));
  await panel.evaluate(() => { const w = window as any; w.states = []; const began = performance.now(); w.quibbit.on('voice.state', (s: any) => w.states.push(`${((performance.now() - began) / 1000).toFixed(1)}s ${s.state}`)); w.quibbit.on('voice.heard', (h: any) => w.states.push(`heard "${h.text}"`)); }); await call('voice.start', { target: 'chat' });
  await expect.poll(async () => (await call('chat.history')).filter((m: any) => m.role === 'user').length, { timeout: 40_000 }).toBe(2); await expect.poll(async () => (await call('chat.history')).at(-1).role, { timeout: 20_000 }).toBe('assistant');
  const states: string[] = await panel.evaluate(() => (window as any).states); console.info(states.join('\n')); const second = states.findLastIndex((s) => s.startsWith('heard')), before = states.slice(0, second).map((s) => s.split(' ')[1]); expect(before).toContain('thinking'); // On a busy laptop the person talks again before the answer is ready. Then it rightly never starts. Otherwise it is cut off, or gives way within half a second.
  if (!before.includes('speaking')) { await app.close(); return; } const began = states.slice(0, second).findIndex((s) => s.endsWith(' speaking')), ended = states.slice(began + 1).find((s) => /^\d/.test(s))!, spoke = parseFloat(ended) - parseFloat(states[began]!); expect(before.lastIndexOf('listening') > before.indexOf('speaking') || spoke <= 0.6).toBe(true); await app.close();
});
test('a quiet voice that changes its mind is understood', async () => {
  const { app, call } = await launch({ microphone: speech('quiet') }); await call('voice.start', { target: 'chat' }); await expect.poll(async () => (await call('chat.history')).filter((m: any) => m.role === 'user').length, { timeout: 40_000 }).toBeGreaterThan(0); console.info((await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join('\n'));
  await expect.poll(async () => (await call('reminders.list')).length).toBe(1); const [r] = await call('reminders.list'); expect(new Date(r.dueAt).getHours()).toBe(18); expect(r.message.toLowerCase()).toContain('call my brother'); await app.close();
});
test('garbled speech never sets anything by accident, and the microphone keeps working', async () => {
  const { app, call } = await launch({ microphone: speech('garbled') }); await call('voice.start', { target: 'chat' }); await new Promise((r) => setTimeout(r, 14_000)); console.info('garbled →', (await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join(' | ') || 'nothing accepted'); expect(await call('reminders.list')).toHaveLength(0); expect(await call('todos.list')).toHaveLength(0); expect((await call('voice.state')).state).not.toBe('off'); await app.close();
});
test('a plan and a list, part spoken and part typed, end up in one place', async () => {
  const { app, panel, call } = await launch({ microphone: speech('together'), settings: { speakReplies: false } }); await call('voice.start', { target: 'chat' });
  await expect.poll(async () => (await call('reminders.list')).map((r: any) => `${r.message} ${new Date(r.dueAt).getHours()}`).join(), { timeout: 40_000 }).toMatch(/^Meeting with \w+ 15/i);
  await expect.poll(async () => (await call('todos.list')).map((t: any) => t.text).join(), { timeout: 40_000 }).toBe('Buy milk,Buy eggs,Buy bread'); await call('voice.stop');
  // The rest is typed, and the page that shows the list is open meanwhile.
  await panel.getByRole('button', { name: 'Notes', exact: true }).click(); await call('chat.send', { text: 'um also call the plumber' }); await call('chat.send', { text: 'thats all' });
  await expect(panel.getByText('Call the plumber')).toBeVisible(); await expect(panel.getByText('Buy eggs')).toBeVisible(); await expect(panel.getByText(/Meeting with/).first()).toBeVisible();
  expect((await call('chat.history')).at(-1).text).toMatch(/your list is ready/); await app.close();
});
