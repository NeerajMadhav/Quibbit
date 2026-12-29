/** Round five in the real app: what each side allows, the ball as a real object, learning shown in Settings, and editing everywhere. */
import { expect, test } from '@playwright/test';
import { launch, type Running } from './launch.ts';
const shots = process.env.SHOTS;
const away = (r: Running) => r.app.evaluate(({ screen }) => { screen.getCursorScreenPoint = () => ({ x: -5000, y: -5000 }); });
/** What is on screen right now, read from the page many times a second. */
const watch = (r: Running) => r.pet.evaluate(() => { const w = window as any; w.seen = []; w.watching = setInterval(() => { const o = document.querySelector<HTMLElement>('#otter')!, v = document.querySelector<HTMLElement>('#vine')!, c = o.getBoundingClientRect(); w.seen.push({ side: o.dataset.side, mood: o.dataset.mood, vine: !v.hidden, vineTop: v.hidden ? 0 : v.offsetTop, down: new DOMMatrix(o.style.transform).d, cx: c.x + c.width / 2 }); }, 40); });
const seen = (r: Running) => r.pet.evaluate(() => { const w = window as any; clearInterval(w.watching); return w.seen as any[]; });
/** Where the ball and the otter are on the screen: the middle and the lower edge. */
const places = (r: Running) => r.app.evaluate(({ BrowserWindow, screen }) => { const at = (kind: string) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(`/${kind}/`))!, b = w.getBounds(); return { x: b.x + b.width / 2, y: b.y + b.height, shown: w.isVisible() }; }, ball = at('ball'), work = screen.getDisplayNearestPoint({ x: Math.round(ball.x), y: Math.round(ball.y - 10) }).workArea; return { ball, pet: at('pet'), floor: work.y + work.height, left: work.x, right: work.x + work.width }; });
const mood = (r: Running) => r.pet.locator('#otter').getAttribute('data-mood');

test('climbs up and swings from the top with its head up, and leaves the ball on the floor', async () => {
  test.setTimeout(100_000); const r = await launch(), { pet, call } = r; await away(r); await pet.waitForTimeout(1500); await watch(r); await call('chat.send', { text: 'swing' });
  const done = new Set<string>(); await expect.poll(async () => { const s = (await pet.locator('#otter').getAttribute('data-side'))!, m = await mood(r); if (s !== 'floor') { const p = await places(r); expect(p.ball.shown).toBe(true); expect(p.floor - p.ball.y).toBeLessThan(130); } const kind = s === 'top' ? 'top' : s === 'floor' ? '' : 'wall'; if (shots && kind && !done.has(kind)) { done.add(kind); await pet.waitForTimeout(700); await pet.screenshot({ path: `${shots}/hold-${kind}.png`, omitBackground: true }); } return `${s} ${m}`; }, { timeout: 60_000, intervals: [200] }).toBe('top swing');
  await pet.waitForTimeout(3500); if (shots) await pet.screenshot({ path: `${shots}/swing.png`, omitBackground: true }); const all = await seen(r), p = await places(r); expect(Math.abs(p.ball.y - p.floor)).toBeLessThan(2);
  // Down is always down: except while peeking, it is never drawn upside down.
  expect(all.length).toBeGreaterThan(50); expect(all.filter((s) => s.mood !== 'peek' && s.down < 0.5)).toEqual([]);
  expect(all.filter((s) => s.vine && s.side !== 'top')).toEqual([]); const swings = all.filter((s) => s.vine); expect(swings.length).toBeGreaterThan(10); expect(swings.every((s) => s.vineTop === 0)).toBe(true); const xs = swings.map((s) => s.cx); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(20); await r.app.close();
});

test('goes to the ball and plays with it, and without the otter it lies still', async () => {
  const r = await launch(), { pet, call } = r; await away(r); await pet.waitForTimeout(1500); await call('chat.send', { text: 'play with the ball' }); await expect.poll(() => mood(r), { timeout: 20_000 }).toBe('ball'); const ys: number[] = [], seen: string[] = []; let near = 0; const high = () => Math.max(...ys) - Math.min(...ys);
  // A kick may go too far, and then it first runs after the ball. So this watches until it has really seen play.
  for (let i = 0; i < 300 && !(ys.length >= 60 && near > 10 && high() > 12); i++) { const p = await places(r); ys.push(p.ball.y); if (Math.abs(p.ball.x - p.pet.x) < 160) near++; if (i % 10 === 0) seen.push(`${await mood(r)}:${Math.round(p.ball.x - p.pet.x)}`); await pet.waitForTimeout(40); } if (process.env.TRACE) console.info(ys.length, seen.join(' ')); expect(high()).toBeGreaterThan(12); expect(near).toBeGreaterThan(10); await r.app.close();
  const q = await launch({ settings: { quiet: true } }); await q.pet.waitForTimeout(3000); const a = await places(q); await q.pet.waitForTimeout(1500); expect((await places(q)).ball).toEqual(a.ball); expect(a.ball.y).toBe(a.floor); await q.app.close();
});

test('runs after the ball in your hand, reaches for it, catches it, and throws it back', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: { roam: 'floor' } }), { ball, pet, call } = r, cursor = (x: number, y: number) => r.app.evaluate(({ screen }, c) => { screen.getCursorScreenPoint = () => ({ x: c[0]!, y: c[1]! }); }, [Math.round(x), Math.round(y)]);
  const from = await places(r); await cursor(from.ball.x, from.ball.y - 10); const b = (await ball.locator('#ball').boundingBox())!; await ball.mouse.move(b.x + b.width / 2, b.y + b.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100);
  const to = from.pet.x + (from.pet.x > (from.left + from.right) / 2 ? -380 : 380); await cursor(to, from.floor - 45); await expect.poll(async () => { const p = await places(r); return Math.abs(p.pet.x - to); }, { timeout: 10_000 }).toBeLessThan(90); await expect.poll(() => mood(r), { timeout: 5000 }).toBe('reach'); if (shots) await pet.screenshot({ path: `${shots}/reach.png`, omitBackground: true });
  // Higher up it has to jump.
  await cursor(to, from.floor - 230); let top = from.floor; for (let i = 0; i < 100 && from.floor - top < 40; i++) { top = Math.min(top, (await places(r)).pet.y); await pet.waitForTimeout(30); } expect(from.floor - top).toBeGreaterThan(40);
  // Let go low beside it, more than once if it slips through its paws.
  let got = false; for (let turn = 0; turn < 4 && !got; turn++) { if (turn) { const p = await places(r); await cursor(p.ball.x, p.ball.y - 10); const q = (await ball.locator('#ball').boundingBox())!; await ball.mouse.move(q.x + q.width / 2, q.y + q.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100); } await cursor((await places(r)).pet.x + 60, from.floor - 60); await pet.waitForTimeout(500); await ball.mouse.up(); for (let i = 0; i < 100 && !got; i++) { got = (await mood(r)) === 'hold'; await pet.waitForTimeout(25); } } expect(got).toBe(true);
  const held = await places(r); expect(Math.abs(held.ball.x - held.pet.x)).toBeLessThan(30); expect(held.floor - held.ball.y).toBeGreaterThan(5); if (shots) await pet.screenshot({ path: `${shots}/hold.png`, omitBackground: true });
  await cursor(held.pet.x + (held.pet.x > (held.left + held.right) / 2 ? -300 : 300), held.floor - 60); await expect.poll(async () => { const p = await places(r); return Math.abs(p.ball.x - p.pet.x); }, { timeout: 10_000, intervals: [30] }).toBeGreaterThan(60); expect((await call('voice.state')).state).toBe('off'); await r.app.close();
});

test('wakes up when you hold the ball next to it, and the ball always stays in your hand', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: { roam: 'floor' } }), { ball, pet, call } = r, cursor = (x: number, y: number) => r.app.evaluate(({ screen }, c) => { screen.getCursorScreenPoint = () => ({ x: c[0]!, y: c[1]! }); }, [Math.round(x), Math.round(y)]);
  await away(r); await call('chat.send', { text: 'go to sleep' }); await expect.poll(() => mood(r), { timeout: 20_000 }).toBe('sleep'); const from = await places(r); await cursor(from.ball.x, from.ball.y - 10);
  const b = (await ball.locator('#ball').boundingBox())!; await ball.mouse.move(b.x + b.width / 2, b.y + b.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100); const to = from.pet.x + 70; for (let i = 1; i <= 8; i++) { await cursor(from.ball.x + ((to - from.ball.x) * i) / 8, from.ball.y - 60); await pet.waitForTimeout(50); }
  await expect.poll(async () => Math.abs((await places(r)).ball.x - to), { timeout: 5000 }).toBeLessThan(8); await expect.poll(() => mood(r), { timeout: 10_000 }).not.toBe('sleep'); await ball.mouse.up(); await r.app.close();
});

test('the ball can be thrown, stays where it lands, and a click on it calls the otter over', async () => {
  test.setTimeout(60_000); const r = await launch({ settings: { activity: 'calm' } }), { ball, pet, call } = r, cursor = (x: number, y: number) => r.app.evaluate(({ screen }, c) => { screen.getCursorScreenPoint = () => ({ x: c[0]!, y: c[1]! }); }, [Math.round(x), Math.round(y)]); const from = await places(r), hand = [from.ball.x, from.ball.y - 10] as const; await cursor(...hand);
  const b = (await ball.locator('#ball').boundingBox())!; await ball.mouse.move(b.x + b.width / 2, b.y + b.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100); const to = from.left + 250; for (let i = 1; i <= 8; i++) { await cursor(hand[0] + ((to - hand[0]) * i) / 8, hand[1] - 40 * i); await pet.waitForTimeout(60); } await pet.waitForTimeout(900); const held = await places(r); expect(Math.abs(held.ball.x - to)).toBeLessThan(6); expect(held.floor - held.ball.y).toBeGreaterThan(250);
  await ball.mouse.up(); await away(r); expect((await call('voice.state')).state).toBe('off'); await expect.poll(async () => { const p = await places(r); return Math.abs(p.ball.y - p.floor); }, { timeout: 8000 }).toBeLessThan(2); const lies = await places(r); expect(Math.abs(lies.ball.x - to)).toBeLessThan(200); expect(Math.abs(lies.pet.x - lies.ball.x)).toBeGreaterThan(200);
  await ball.locator('#ball').click(); await expect.poll(async () => (await call('voice.state')).state, { timeout: 15_000 }).toBe('listening'); await expect.poll(async () => { const p = await places(r); return Math.abs(p.pet.x - p.ball.x); }, { timeout: 15_000 }).toBeLessThan(130); await expect.poll(() => mood(r), { timeout: 5000 }).toBe('listen'); if (shots) await ball.screenshot({ path: `${shots}/ball-near.png`, omitBackground: true });
  // The ball's window may do nothing else.
  expect(await ball.evaluate(() => (window as any).quibbit.call('chat.history'))).toMatchObject({ ok: false }); await ball.locator('#ball').click(); await expect.poll(async () => (await call('voice.state')).state).toBe('off'); await r.app.close();
});

test('learns by itself, shows it in Settings, and everything there can be changed', async () => {
  const r = await launch(), { panel, call } = r; await call('chat.send', { text: 'I work as a nurse and I love gardening' });
  const go = (n: string) => panel.getByRole('button', { name: n, exact: true }).first().click(); await go('Settings'); await panel.getByRole('tab', { name: 'About you' }).click(); await panel.getByText('What I’ve learned about you').click(); const facts = panel.getByRole('list', { name: 'Facts' }); await expect(facts).toContainText('You work as a nurse'); await expect(facts).not.toContainText('They');
  const section = panel.locator('.learned'); await section.getByRole('button', { name: 'Add', exact: true }).click(); await section.getByLabel('What should I know about you?').fill('I like short answers'); await section.getByRole('button', { name: 'Save' }).click(); await expect(facts).toContainText('You like short answers');
  await section.getByRole('button', { name: 'Edit: You like short answers' }).click(); await section.getByLabel('What should I know about you?').fill('You like very short answers'); await section.getByRole('button', { name: 'Save' }).click(); await expect(facts).toContainText('You like very short answers');
  await section.getByRole('button', { name: 'Add', exact: true }).click(); await section.getByLabel('What should I know about you?').fill('my password is hunter2'); await section.getByRole('button', { name: 'Save' }).click(); await expect(panel.getByRole('alert').or(panel.getByRole('status')).filter({ hasText: 'password manager' }).first()).toBeVisible(); await section.getByRole('button', { name: 'Cancel' }).click(); await expect(facts).not.toContainText('hunter2');
  await section.getByRole('button', { name: 'Forget: You like very short answers' }).click(); await expect(facts).not.toContainText('very short'); await panel.getByRole('button', { name: 'Undo' }).click(); await expect(facts).toContainText('very short');
  if (shots) { await section.scrollIntoViewIfNeeded(); await section.screenshot({ path: `${shots}/learned.png` }); }
  for (const [w, h] of [[320, 568], [768, 900], [1300, 800]] as const) { await panel.setViewportSize({ width: w, height: h }); await panel.waitForTimeout(80); expect(await panel.evaluate(() => [...document.querySelectorAll('.learned *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1); }).map((e) => e.outerHTML.slice(0, 90)))).toEqual([]); }
  await r.app.close();
});

test('to-dos, reminders, history and practice words can be changed, deleted and restored', async () => {
  const r = await launch(), { panel, call } = r, go = (n: string) => panel.getByRole('button', { name: n, exact: true }).first().click(), undo = () => panel.getByRole('button', { name: 'Undo' }).click(); await call('chat.send', { text: 'add by milk to my list' }); await call('reminders.save', { message: 'call Ravi', dueAt: Date.now() + 86_400_000, repeat: 'none' });
  await go('Notes'); await panel.getByRole('button', { name: /^Edit .*milk/i }).click(); await panel.getByLabel('Change this to-do').fill('buy milk'); await panel.getByLabel('Change this to-do').press('Enter'); await expect(panel.getByText('buy milk')).toBeVisible(); expect((await call('todos.list'))[0].text).toBe('buy milk');
  expect(await call('reminders.list')).toHaveLength(1); const row = panel.locator('li').filter({ hasText: 'call Ravi' }); await row.getByRole('button', { name: /Delete/ }).click(); await expect.poll(async () => (await call('reminders.list')).length).toBe(0); await undo(); await expect.poll(async () => (await call('reminders.list')).length).toBe(1);
  await go('History'); const one = panel.locator('.history li').filter({ hasText: 'buy milk' }); await expect(one).toHaveCount(1); await one.getByRole('button', { name: /^Delete/ }).click(); await expect(one).toHaveCount(0); await undo(); await expect(one).toHaveCount(1); if (shots) await panel.screenshot({ path: `${shots}/history-delete.png` });
  await go('Progress'); const words = panel.locator('section').filter({ has: panel.getByRole('heading', { name: 'Coming back for practice' }) }).last(); await words.getByRole('button', { name: 'Add', exact: true }).click(); await words.getByLabel('Word, or a sentence with a mistake').fill('to postpone'); await words.getByLabel('Meaning, or the correct sentence').fill('to move to later'); await words.getByRole('button', { name: 'Save' }).click(); await expect(words.getByText('to postpone')).toBeVisible();
  await words.getByRole('button', { name: 'Edit: to postpone' }).click(); await words.getByLabel('Word, or a sentence with a mistake').fill('to put off'); await words.getByRole('button', { name: 'Save' }).click(); await words.getByRole('button', { name: 'Delete: to put off' }).click(); await expect(words.getByText('to put off')).toHaveCount(0); await undo(); await expect(words.getByText('to put off')).toBeVisible(); await panel.getByRole('button', { name: 'See it in Settings' }).click(); await expect(panel.getByRole('heading', { name: 'What I’ve learned about you' })).toBeVisible(); await r.app.close();
});

test('the otter and the ball can be picked up while they move, talk or remind, and held as long as you like', async () => {
  test.setTimeout(90_000); const r = await launch(), { pet, ball, call } = r, cursor = (x: number, y: number) => r.app.evaluate(({ screen }, c) => { screen.getCursorScreenPoint = () => ({ x: c[0]!, y: c[1]! }); }, [Math.round(x), Math.round(y)]);
  /** Presses the middle of the otter where it is right now, without moving the mouse first, then lifts it. */
  const lift = async (why: string) => {
    const p = await places(r); await cursor(p.pet.x, p.pet.y - 45); await pet.waitForTimeout(80); const now = await places(r); await cursor(now.pet.x, now.pet.y - 45);
    await pet.evaluate(() => { const c = document.querySelector('#otter')!, b = c.getBoundingClientRect(); c.setPointerCapture = () => {}; c.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true, clientX: b.x + b.width / 2, clientY: b.y + b.height * 0.6 })); });
    await pet.waitForTimeout(150); const still = await places(r); await pet.waitForTimeout(250); expect(Math.abs((await places(r)).pet.x - still.pet.x), `${why}: runs out of the hand`).toBeLessThan(3);
    const to = (still.left + still.right) / 2; await cursor(to, still.floor - 400); await expect.poll(() => mood(r), { message: why, timeout: 4000 }).toBe('drag'); await pet.waitForTimeout(900); const up = await places(r); expect(Math.abs(up.pet.x - to), why).toBeLessThan(60); expect(up.floor - up.pet.y, why).toBeGreaterThan(200);
    await pet.evaluate(() => document.querySelector('#otter')!.dispatchEvent(new PointerEvent('pointerup', { button: 0, pointerId: 1, bubbles: true }))); await expect.poll(async () => { const q = await places(r); return q.floor - q.pet.y; }, { timeout: 6000 }).toBeLessThan(3);
  };
  await call('chat.send', { text: 'run' }); await expect.poll(() => mood(r), { timeout: 8000, intervals: [50] }).toBe('run'); await lift('running');
  await call('chat.send', { text: 'go to sleep' }); await expect.poll(() => mood(r), { timeout: 8000 }).toBe('sleep'); await lift('sleeping');
  // It moves under a pointer that lies still. The window has to notice that by itself.
  await call('chat.send', { text: 'dance' }); await call('settings.update', { quiet: true }); await lift('quiet'); await call('settings.update', { quiet: false });
  await call('reminders.save', { message: 'Test', dueAt: Date.now() + 1500, repeat: 'none' }).catch(() => call('chat.send', { text: 'remind me in 2 seconds to test' })); await expect.poll(() => mood(r), { timeout: 60_000 }).toBe('alert'); await lift('reminding');
  await ball.locator('#ball').click(); await expect.poll(async () => (await call('voice.state')).state, { timeout: 15_000 }).toBe('listening'); const b = (await ball.locator('#ball').boundingBox())!, at = await places(r); await cursor(at.ball.x, at.ball.y - 10); await ball.mouse.move(b.x + b.width / 2, b.y + b.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100); await cursor(at.left + 300, at.floor - 300); await pet.waitForTimeout(500);
  const held = await places(r); expect(Math.abs(held.ball.x - at.left - 300)).toBeLessThan(8); await ball.mouse.up(); expect((await call('voice.state')).state).toBe('listening'); await r.app.close();
});

test('notices that it moved under a hand that lies still, so a press picks it up', async () => {
  const r = await launch(), { pet, call } = r; await r.app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('/pet/'))!; (globalThis as any).catchable = 0; const set = w.setIgnoreMouseEvents.bind(w); w.setIgnoreMouseEvents = (on: boolean, o?: any) => { if (!on) (globalThis as any).catchable++; set(on, o); }; screen.getCursorScreenPoint = () => { const b = w.getBounds(); return { x: b.x + b.width / 2, y: b.y + b.height - 45 }; }; });
  await call('chat.send', { text: 'run' }); await expect.poll(() => r.app.evaluate(() => (globalThis as any).catchable), { timeout: 10_000 }).toBeGreaterThan(0); 
  // The right-click menu answers its window without an error. Electron's own popup gives back a window, which cannot be sent.
  await r.app.evaluate(({ Menu, BrowserWindow }) => { Menu.prototype.popup = () => ({ browserWindow: BrowserWindow.getAllWindows()[0] }) as any; }); expect(await pet.evaluate(() => (window as any).quibbit.call('pet.menu').catch((e: Error) => e.message))).toMatchObject({ ok: true }); await r.app.close();
});

test('plays in quiet mode when you hold the ball near it, and is quiet again afterwards', async () => {
  const r = await launch({ settings: { quiet: true } }), { ball, pet } = r, cursor = (x: number, y: number) => r.app.evaluate(({ screen }, c) => { screen.getCursorScreenPoint = () => ({ x: c[0]!, y: c[1]! }); }, [Math.round(x), Math.round(y)]);
  await expect.poll(() => mood(r), { timeout: 10_000 }).toBe('sit'); const from = await places(r); await cursor(from.ball.x, from.ball.y - 10); const b = (await ball.locator('#ball').boundingBox())!; await ball.mouse.move(b.x + b.width / 2, b.y + b.height - 8); await ball.mouse.down(); await pet.waitForTimeout(100);
  const to = from.pet.x + (from.pet.x > (from.left + from.right) / 2 ? -300 : 300); await cursor(to, from.floor - 45); await expect.poll(async () => Math.abs((await places(r)).pet.x - to), { timeout: 10_000 }).toBeLessThan(90); await expect.poll(() => mood(r), { timeout: 5000 }).toBe('reach');
  await ball.mouse.up(); await cursor(from.left + 5, 5); await expect.poll(() => mood(r), { timeout: 30_000 }).toMatch(/^(?:sit|sleep)$/); await r.app.close();
});
