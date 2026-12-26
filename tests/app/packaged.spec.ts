import { chromium, expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
/** Runs the finished program exactly as shipped, with its security switches on. */
const exe = process.env.QUIBBIT_EXE ?? '';
test('the packaged app listens, thinks, speaks and reminds without any setup', async () => {
  test.skip(!existsSync(exe), 'Set QUIBBIT_EXE to a packaged Quibbit program');
  const folder = mkdtempSync(join(tmpdir(), 'quibbit-pack-')), wav = `${process.cwd().replace(/\\/g, '/')}/test-results/speech/question.wav`, child = spawn(exe, [`--user-data-dir=${folder}`, '--remote-debugging-port=9377', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`], { stdio: 'ignore' });
  try {
    let browser; for (let i = 0; !browser && i < 60; i++) { await new Promise((r) => setTimeout(r, 300)); browser = await chromium.connectOverCDP('http://127.0.0.1:9377').catch(() => undefined); } const pages = () => browser!.contexts().flatMap((c) => c.pages());
    await expect.poll(() => pages().filter((p) => /pet|panel/.test(p.url())).length, { timeout: 20_000 }).toBe(2); const panel = pages().find((p) => p.url().includes('/panel/'))!, call = async (n: string, i?: unknown) => { const r = await panel.evaluate(([a, b]) => (window as any).quibbit.call(a, b ?? undefined), [n, i] as const); if (!r.ok) throw new Error(r.error); return r.value; };
    await panel.getByRole('button', { name: 'Start talking' }).click(); await call('settings.update', { volume: 0 }); await call('reminders.save', { message: 'Stretch', dueAt: Date.now() + 1500, repeat: 'none' }); await expect(pages().find((p) => p.url().includes('/pet/'))!.getByText('Stretch')).toBeVisible({ timeout: 8000 });
    await panel.waitForTimeout(8000); await call('voice.start', { target: 'chat' }); await expect.poll(async () => /Voice reply/.test(await call('diagnostics.get')), { timeout: 45_000 }).toBe(true);
    expect((await call('chat.history')).filter((m: any) => m.card?.type === 'problem')).toEqual([]); console.info((await call('chat.history')).map((m: any) => `${m.role}: ${m.text}`).join('\n'), '\n', await call('diagnostics.get')); await browser!.close();
  } finally { child.kill(); }
});
