/** Prints memory and processor use, so changes to them are measured instead of guessed. Run it alone: `npx playwright test weigh`. */
import { test } from '@playwright/test';
import { launch, type Running } from './launch.ts';
const weigh = async (r: Running, name: string, seconds = 8) => {
  const read = () => r.app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ n: m.name ?? m.type, mb: Math.round((m.memory.privateBytes ?? m.memory.workingSetSize) / 1024), cpu: m.cpu.percentCPUUsage })));
  await read(); await r.pet.waitForTimeout(seconds * 1000); const m = await read(); console.info(`${name}: ${m.reduce((n, x) => n + x.mb, 0)} MB private, ${m.reduce((n, x) => n + x.cpu, 0).toFixed(1)}% cpu |`, m.map((x) => `${x.n} ${x.mb}`).join(', '));
};
/** A normal start on a later day: the otter is there, and nobody has spoken to it yet. */
const later = async () => { const first = await launch(); await first.app.close(); return launch({ folder: first.folder, welcome: true, page: 'settings' }); };
const closePanel = (r: Running) => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/panel/'))?.close());
test('weight when idle, and when ready to talk', async () => { test.slow(); const r = await later(); await closePanel(r); await r.pet.waitForTimeout(2000); await weigh(r, 'otter only', 15); await r.pet.evaluate(() => (window as any).quibbit.call('panel.open', { page: 'chat' })); await r.pet.waitForTimeout(8000); await weigh(r, 'ready to talk'); await r.app.close(); });
