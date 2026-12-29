/** Starts the real app with an empty data folder. A WAV file can stand in for the microphone. */
import { _electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Running { app: ElectronApplication; pet: Page; ball: Page; panel: Page; folder: string; call: (name: string, input?: unknown) => Promise<any> }
export async function launch(options: { folder?: string; microphone?: string; welcome?: boolean; page?: string; settings?: object; args?: string[] } = {}): Promise<Running> {
  const folder = options.folder ?? mkdtempSync(join(tmpdir(), 'quibbit-app-')), target = process.env.QUIBBIT_APP ?? '.';
  const app = await _electron.launch({ args: [target, `--user-data-dir=${folder}`, ...(options.args ?? []), ...(options.microphone ? ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${options.microphone}%noloop`] : [])] });
  // Someone is at the laptop, whether or not the tests run on one that nobody touches. A test that needs the opposite sets its own.
  await app.evaluate(({ powerMonitor }) => { (powerMonitor as any).getSystemIdleTime = () => 1; });
  const find = async (kind: string): Promise<Page> => { for (let i = 0; i < 150; i++) { const w = app.windows().find((p) => p.url().includes(`/${kind}/`)); if (w) return w; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`The ${kind} window did not open`); };
  const pet = await find('pet'); await pet.waitForSelector('#otter');
  const ball = await find('ball'); await ball.waitForSelector('#ball');
  // The otter's window may open the panel, exactly as a click on it would.
  const early = app.windows().some((p) => p.url().includes('/panel/')); if (!early) await pet.evaluate((page) => (window as any).quibbit.call('panel.open', { page }), options.page ?? 'chat');
  const panel = await find('panel'); await panel.waitForSelector('#root > *');
  // Nobody reads the window in a test, so answers also show above the otter. A test about reading sets it itself.
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().includes('/panel/')) (w as any).isFocused = () => false; });
  const call = async (name: string, input?: unknown) => { const r = await panel.evaluate(([n, i]) => (window as any).quibbit.call(n, i ?? undefined), [name, input] as const); if (!r.ok) throw new Error(r.error); return r.value; };
  if (!options.welcome) await call('settings.update', { onboarded: true, speakReplies: false, ...options.settings });
  return { app, pet, ball, panel, folder, call };
}
