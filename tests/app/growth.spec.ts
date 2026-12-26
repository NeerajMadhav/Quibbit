/** Round four in the real app: the ball, four sides, focus, reports, storage and many messages at once. */
import { expect, test } from '@playwright/test';
import { launch, type Running } from './launch.ts';
const shots = process.env.SHOTS;
const petWindow = (r: Running) => r.app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/pet/'))!, b = w.getBounds(); return { ...b, area: screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }).workArea }; });
const side = (r: Running) => r.pet.locator('#otter').getAttribute('data-side');
const away = (r: Running) => r.app.evaluate(({ screen }) => { screen.getCursorScreenPoint = () => ({ x: -5000, y: -5000 }); });

test('the ball is the microphone switch: grey when off, red when on', async () => {
  const r = await launch({ settings: { quiet: true } }), { call } = r, ball = r.ball.locator('#ball'); const colour = () => r.ball.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#ball canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! > 200 && d[i + 1]! < 90) red++; return red; });
  await expect(ball).toBeVisible(); await expect(ball).toHaveAttribute('aria-pressed', 'false'); expect(await colour()).toBe(0); const b = (await ball.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(24); if (shots) await r.ball.screenshot({ path: `${shots}/ball-off.png`, omitBackground: true });
  await r.ball.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect.poll(async () => (await call('voice.state')).state, { timeout: 15_000 }).toBe('listening'); await expect(ball).toHaveAttribute('aria-pressed', 'true'); await expect.poll(colour).toBeGreaterThan(20); if (shots) await r.ball.screenshot({ path: `${shots}/ball-on.png`, omitBackground: true });
  const on = (await ball.boundingBox())!; await r.ball.mouse.click(on.x + on.width / 2, on.y + on.height / 2); await expect.poll(async () => (await call('voice.state')).state).toBe('off'); await expect(ball).toHaveAttribute('aria-pressed', 'false'); await r.app.close();
});

test('climbs the sides and walks along the top, answers there, and comes down to listen', async () => {
  test.setTimeout(170_000); const r = await launch(), { pet, call } = r; await away(r); let wall = false, top = false; const end = Date.now() + 130_000;
  while (!top && Date.now() < end) {
    if ((await side(r)) === 'floor') { await call('chat.send', { text: 'climb' }); await pet.waitForTimeout(4000); }
    const s = await side(r); if (s === 'left' || s === 'right') { const p = await petWindow(r), middle = p.x + p.width / 2, gap = s === 'left' ? middle - p.area.x : p.area.x + p.area.width - middle; if (gap < 60) { if (!wall && shots) await pet.screenshot({ path: `${shots}/side.png`, omitBackground: true }); wall = true; } } top = s === 'top'; await pet.waitForTimeout(250);
  }
  expect(wall).toBe(true); expect(top).toBe(true); await pet.waitForTimeout(1500); expect(await side(r)).toBe('top'); await expect(pet.locator('body')).toHaveClass(/below/); let p = await petWindow(r); expect(Math.abs(p.y - p.area.y)).toBeLessThan(3);
  await pet.evaluate(() => { (window as any).quibbit.call('pet.drag', { phase: 'start' }); return (window as any).quibbit.call('pet.drag', { phase: 'end' }); }); await expect(pet.locator('#bubble')).toBeVisible(); await pet.waitForTimeout(700); expect(await side(r)).toBe('top'); const words = (await pet.locator('#bubble').boundingBox())!, otter = (await pet.locator('#otter').boundingBox())!; expect(words.y).toBeGreaterThan(otter.y + otter.height * 0.6); p = await petWindow(r); expect(words.y + words.height).toBeLessThan(p.height); if (shots) await pet.screenshot({ path: `${shots}/top.png`, omitBackground: true });
  await pet.getByRole('button', { name: 'Talk' }).click(); await expect.poll(() => side(r), { timeout: 10_000 }).toBe('floor'); await expect(r.ball.locator('#ball')).toBeVisible(); await expect.poll(async () => { const w = await petWindow(r); return Math.abs(w.y + w.height - w.area.y - w.area.height); }).toBeLessThan(3); await call('voice.stop'); await r.app.close();
});

test('focus keeps it still and silent, then it counts in the report', async () => {
  const r = await launch({ settings: { move: 10, water: 10 } }), { app, pet, panel, call } = r; const pass = (minutes: number) => app.evaluate(({ powerMonitor }, n) => { const w = globalThis as any; w.realNow ??= Date.now; w.ahead ??= 0; Date.now = () => w.realNow() + w.ahead; (powerMonitor as any).getSystemIdleTime = () => 2; for (let i = 0; i < n; i++) { w.ahead += 60_000; powerMonitor.emit('unlock-screen'); } }, minutes);
  await call('chat.send', { text: 'focus for 25 minutes on my essay' }); await expect(pet.locator('#bubble')).toContainText('stay quiet'); await expect(pet.locator('#bubble')).toBeHidden({ timeout: 20_000 }); await pass(24); await pet.waitForTimeout(500); await expect(pet.locator('#bubble')).toBeHidden(); expect((await call('chat.history')).length).toBe(2);
  await pass(1); await expect(pet.locator('#bubble')).toContainText('25 minutes done'); await call('chat.send', { text: 'give me my weekly report' }); expect((await call('chat.history')).at(-1).text).toContain('25 minutes');
  await panel.getByRole('button', { name: 'See the full report' }).click(); await expect(panel.getByRole('heading', { name: 'Your report' })).toBeVisible(); await expect(panel.locator('.report dl')).toContainText('25 minutes'); await panel.getByRole('button', { name: 'This month' }).click(); await expect(panel.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true'); await app.close();
});

test('answers several messages sent at once, each in turn, with the real model', async () => {
  test.setTimeout(120_000); const r = await launch(), { call } = r; await Promise.all([call('chat.send', { text: 'Tell me something nice about rain' }), call('chat.send', { text: 'add milk, eggs and bread to my list' }), call('chat.send', { text: 'What is a good short breakfast?' }), call('chat.send', { text: 'remind me' })]);
  const all = await call('chat.history'); expect(all.map((m: any) => m.role)).toEqual(['user', 'user', 'user', 'user', 'assistant', 'assistant', 'assistant', 'assistant']); expect(all.filter((m: any) => m.card?.type === 'problem')).toEqual([]); expect(await call('todos.list')).toHaveLength(3); expect(all.at(-1).text).toContain('What should I remind you about'); await r.app.close();
});

test('new settings work, are kept after a restart, and every size fits', async () => {
  const first = await launch({ page: 'settings' }), { panel, call } = first; await panel.getByRole('button', { name: 'Settings', exact: true }).click(); await panel.getByLabel('Where it walks').selectOption('floor'); await panel.getByLabel('Starts a chat by itself').selectOption('0'); await panel.getByRole('tab', { name: 'Voice' }).click(); await panel.getByLabel('Length of answers').selectOption('short'); await panel.getByRole('tab', { name: 'Data and help' }).click(); await panel.getByLabel('Shorten old chats').selectOption('month'); await expect(panel.getByText(/Your data uses/)).toBeVisible();
  await call('about.save', { text: 'Name: Asha\nHow to talk to me: short and gentle\nComing up: interview on 9 January' }); await call('chat.send', { text: 'speak a bit slower' }); await panel.getByRole('button', { name: 'Progress', exact: true }).click(); await expect(panel.getByRole('heading', { name: 'Your report' })).toBeVisible();
  for (const [w, h] of [[390, 780], [768, 900], [1200, 800]] as const) for (const page of ['Progress', 'Settings']) { await first.app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/panel/'))!.setContentSize(s[0]!, s[1]!), [w, h]); await panel.getByRole('button', { name: page, exact: true }).click(); await panel.waitForTimeout(200); expect(await panel.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${page} at ${w}`).toBeLessThanOrEqual(0); if (shots) await panel.screenshot({ path: `${shots}/${page}-${w}.png` }); }
  await first.app.close(); const again = await launch({ folder: first.folder, settings: {} }), s = await again.call('settings.get'); expect(s).toMatchObject({ roam: 'floor', starts: 0, replyLength: 'short', compact: 'month', speed: 0.9 }); expect((await again.call('about.get')).fields).toHaveLength(3); await again.app.close();
});
