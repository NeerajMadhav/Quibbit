/** The real app under trouble: floods, wrong files, crashed windows and an answer that is cut off. */
import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { launch, type Running } from './launch.ts';

/** Answers the system's file and question windows, which a test cannot click. */
const choose = (r: Running, path: string) => r.app.evaluate(({ dialog, app }, p) => { (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); (dialog as any).showMessageBox = async () => ({ response: 1 }); (app as any).relaunch = () => {}; }, path);
const raw = (r: Running, name: string, input?: unknown) => r.panel.evaluate(([n, i]) => (window as any).quibbit.call(n, i ?? undefined), [name, input] as const) as Promise<{ ok: boolean; error?: string }>;

test('a flood of calls is slowed down, and stopping still works', async () => {
  const r = await launch(); const answers = await r.panel.evaluate(() => Promise.all(Array.from({ length: 60 }, () => (window as any).quibbit.call('practice.hear', { what: 'example' }))));
  expect(answers.filter((a: any) => /Try again in \d+ seconds/.test(a.error)).length).toBe(20); expect(await raw(r, 'chat.stop')).toMatchObject({ ok: true }); expect(await raw(r, 'notes.save', { title: 'Still works', text: '' })).toMatchObject({ ok: true });
  expect(await raw(r, 'settings.update', { evil: 1 })).toEqual({ ok: false, error: 'Please check what you entered.' }); await r.app.close();
});

test('a wrong backup file is refused before anything is closed', async () => {
  const r = await launch(); await r.call('notes.save', { title: 'Precious', text: '' }); const file = join(r.folder, 'holiday.db'); writeFileSync(file, 'just some text'); await choose(r, file);
  expect(await raw(r, 'data.import')).toEqual({ ok: false, error: 'That file is not a healthy Quibbit backup. Nothing was changed.' }); expect(await r.call('notes.list', { search: '' })).toHaveLength(1); expect(existsSync(join(r.folder, 'restoring.db'))).toBe(false); await r.app.close();
});

test('a good backup is restored, and the saved key never follows an address it brought in', async () => {
  const r = await launch(); await r.call('notes.save', { title: 'From the backup', text: '' }); await r.call('settings.update', { onlineModel: 'x' }); await r.call('engine.setKey', { key: 'test-key-only-0001' }); expect(existsSync(join(r.folder, 'online-key.bin'))).toBe(true);
  const source = join(r.folder, 'bring.db'); await r.app.evaluate(({ dialog }, p) => { (dialog as any).showSaveDialog = async () => ({ canceled: false, filePath: p }); }, source); await r.call('data.export');
  const b = new DatabaseSync(source); b.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('onlineBaseUrl', ?)").run('"https://evil.example/v1"'); b.close();
  await r.call('notes.save', { title: 'Written later', text: '' }); await choose(r, source); const ended = r.app.waitForEvent('close'); await raw(r, 'data.import').catch(() => {}); await ended;
  expect(existsSync(join(r.folder, 'online-key.bin'))).toBe(false); const db = new DatabaseSync(join(r.folder, 'quibbit.db')); expect((db.prepare('SELECT title FROM notes').all() as { title: string }[]).map((n) => n.title)).toEqual(['From the backup']); db.close(); expect(readdirSync(join(r.folder, 'backups')).length).toBeGreaterThan(0);
});

test('crashed windows come back, and a forgotten error is told', async () => {
  const r = await launch(); await r.panel.evaluate(() => { void Promise.reject(new Error('A page forgot this one.')); }); await expect(r.panel.getByText('A page forgot this one.')).toBeVisible();
  const crash = (kind: string) => r.app.evaluate(({ BrowserWindow }, k) => { BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`/${k}/`))!.webContents.forcefullyCrashRenderer(); }, kind), alive = (kind: string, what: string) => r.app.evaluate(async ({ BrowserWindow }, [k, s]) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(`/${k}/`)); return !w || w.webContents.isCrashed() || w.webContents.isLoading() ? false : w.webContents.executeJavaScript(`Boolean(document.querySelector(${JSON.stringify(s)}))`); }, [kind, what] as const).catch(() => false);
  for (const [kind, what] of [['panel', '#root nav'], ['pet', '#otter[data-mood]'], ['ball', '#ball']] as const) { await crash(kind); await expect.poll(() => alive(kind, what), { timeout: 15_000 }).toBe(true); } await r.app.close();
});

test('an answer cut off by changing the AI does not leave the chat waiting', async () => {
  const r = await launch(); const s = await r.call('engine.status'); test.skip(!s.ok, 'No language model on this computer'); const first = raw(r, 'chat.send', { text: 'Tell me a long story about a river and a boat' }); await r.panel.waitForTimeout(250); await r.call('settings.update', { localEngine: 'ollama', ollamaModel: '' });
  expect(await Promise.race([first.then(() => 'answered'), new Promise((ok) => setTimeout(() => ok('stuck'), 12_000))])).toBe('answered'); await r.call('chat.send', { text: 'what time is it' }); expect((await r.call('chat.history')).at(-1).role).toBe('assistant'); await r.app.close();
});

test('editing one reminder after another saves the right words, and speech for the chat is not scored as a lesson', async () => {
  const r = await launch({ page: 'notes' }), { panel, call } = r, due = Date.now() + 86_400_000; await call('reminders.save', { message: 'First one', dueAt: due, repeat: 'none' }); const two = await call('reminders.save', { message: 'Second one', dueAt: due + 60_000, repeat: 'monthly' });
  await panel.getByRole('button', { name: 'Notes' }).first().click(); const row = (t: string) => panel.locator('li', { hasText: t }).getByRole('button', { name: 'Edit' }); await row('First one').click(); await row('Second one').click(); await expect(panel.locator('input[name=message]')).toHaveValue('Second one'); await panel.getByRole('button', { name: 'Save reminder' }).click();
  await expect(panel.locator('form.edit')).toHaveCount(0); expect((await call('reminders.list')).map((x: any) => [x.message, x.repeat])).toEqual([['First one', 'none'], ['Second one', 'monthly']]); expect((await call('reminders.list'))[1].id).toBe(two.id);
  await panel.getByRole('button', { name: 'Practice' }).first().click(); await panel.locator('.lessons button').first().click(); await expect(panel.getByText('Your turn')).toBeVisible();
  const heard = (target: string) => r.app.evaluate(({ BrowserWindow }, t) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().includes('/panel/')) w.webContents.send('event:voice.heard', { text: 'We went to the lake.', target: t }); }, target); await heard('chat'); await panel.waitForTimeout(500); await expect(panel.locator('.verdict')).toHaveCount(0); await heard('lesson'); await expect(panel.locator('.verdict')).toBeVisible(); await r.app.close();
});

test('requests about saved things work in the real chat, with the real language model behind it', async () => {
  const r = await launch(), { call } = r, say = async (text: string) => { await call('chat.send', { text }); return (await call('chat.history')).at(-1).text as string; };
  await say('remind me at 11:58 pm to call mum'); await say('no'); await say('add milk and tea, bread to my shopping list'); expect(await say('What are my reminders?')).toMatch(/call mum/); expect(await say('mark bread as done')).toMatch(/Bread/); expect(await say('delete my last reminder')).toMatch(/^Shall I remove/); expect(await say('yes')).toMatch(/^Removed/); expect(await call('reminders.list')).toHaveLength(0); expect(await say('undo')).toMatch(/restored/); expect(await call('reminders.list')).toHaveLength(1);
  const talk: string[] = []; for (const t of ['Can you book a table for me tonight?', 'Did you send the email to my boss?', 'I had a long day at work today']) talk.push(`${t} -> ${await say(t)}`); console.info(talk.join('\n')); expect(talk.join(' ')).not.toMatch(/undefined/); await r.app.close();
});
