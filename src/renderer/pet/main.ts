/** The character's window: animation, speech bubble, buttons, dragging and sound. It decides nothing by itself. */
import { call, on } from '../shared/bridge.ts';
import { dress } from '../shared/colors.ts';
import { waves } from '../shared/waves.ts';
import { blinking, paint } from '../shared/paint.ts';
import { LASTS } from '../shared/effects.ts';
import { besides, SNOW } from '../shared/otter.ts';
import { manner } from '../shared/antics.ts';
import { calmly } from '../../shared/looks.ts';
import { ROPE, SIZE, ABOVE_HEAD, FRAME_H, FRAME_W, SPARE, spotOf } from '../../shared/body.ts';
import { Swing } from './swing.ts';
import type { BubbleButton, FocusState, PetMood, Side, VoiceState } from '../../shared/types.ts';
import { chirp, connectAudio, loudness, setVolume, tune } from './audio.ts';

const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
const canvas = get<HTMLCanvasElement>('otter'), bubble = get('bubble'), tools = get('tools'), form = get<HTMLFormElement>('compose'), input = get<HTMLInputElement>('message'), vine = get('vine'), body = get('body'), talk = get<HTMLButtonElement>('talk');
const LIVELY = new Set<PetMood>(['walk', 'run', 'crawl', 'climb', 'jump', 'slide', 'swing', 'roll', 'juggle', 'dance', 'talk', 'happy', 'love', 'giggle', 'wave', 'dizzy', 'celebrate', 'drag', 'fall', 'alert', 'encourage', 'eat', 'groom', 'ball', 'excited', 'surprised', 'sing', 'cool', 'snow', 'play', 'ready', 'reach', 'hold', 'season']), still = matchMedia('(prefers-reduced-motion: reduce)');
let mood: PetMood = 'idle', facing = 1, pixels: Uint8Array = new Uint8Array(SIZE * SIZE), over = false, holding = false, voice: VoiceState = 'off', tilt = 0, pull = 0, pose = new DOMMatrix();
/** What it holds on to. */
let side: Side = 'floor', scale = 2, lastDraw = 0;
/** What is on screen now. It differs from the above only while it hides behind an edge to peek, or comes back out. */
let shown: { mood: PetMood; side: Side } = { mood, side }, hidden = 0;
const swinging = new Swing(); let rope = 0, lean = 0, squash = 0, spring = 0, airborne = false;
/** Everything stays upright, because down is down. Only peeking in from the top, it hangs its head down. */
const HOLD = 7; /** When it last kicked the ball, so the foot moves together with the ball. */ let kicked = -9; /** When this mood began, and when a snowman was left half finished. */ let began = 0, left = -9; /** What it wears, and what it plays with. */ let wear: string[] = [], thing: string | null = null; /** What flies up now, and since when. */ let effect = { name: '', at: -9 };

/** How full its lungs are while breathing along: a smooth way from one amount to the next. */
let lungs = { from: 0, to: 0, at: 0, seconds: 1 }, resting = false, paused = false;
const full = (now: number) => { const k = Math.min(1, (now - lungs.at) / lungs.seconds); return lungs.from + (lungs.to - lungs.from) * (0.5 - Math.cos(k * Math.PI) / 2); };
on('pet.breath', (b) => { const now = performance.now() / 1000; lungs = { from: full(now), to: b.full, at: now, seconds: b.seconds }; });
on('pet.rest', (r) => { resting = r; if (!r && paused) { paused = false; draw(); } });

const near = (from: number, to: number, share: number) => (Math.abs(to - from) < 0.3 ? to : from + (to - from) * share);
function draw(): void {
  if (resting) { paused = true; return; }
  const now = performance.now() / 1000, calm = still.matches, t = calm ? 0.5 : now, step = Math.min(0.1, now - lastDraw), half = (SIZE * scale) / 2; lastDraw = now;
  // To peek it first slips behind the edge, and then looks out from there. Coming back works the same way.
  const peeking = mood === 'peek' && side !== 'floor', was = shown.mood === 'peek' && shown.side !== 'floor';
  if (peeking !== was && !calm && mood !== 'drag') { hidden = Math.min(1, hidden + step * 6); if (hidden >= 1) shown = { mood, side }; } else { shown = { mood, side }; hidden = calm ? 0 : Math.max(0, hidden - step * 6); }
  const m = shown.mood, at = shown.side, wall = at === 'left' || at === 'right', peek = m === 'peek' && at !== 'floor';
  const flip = wall ? at === 'right' : facing < 0;
  pixels = paint(canvas, m, { wear: calm ? calmly(wear) : wear, thing, heap: calm ? 0 : Math.max(0, 1 - (now - left) / 0.7), time: m === 'snow' ? (calm ? SNOW.admire + 0.5 : now - began) : m === 'play' ? (calm ? 2.6 : now - began) : (m === 'celebrate' || m === 'season') && !calm ? now - began : m === 'ball' && !calm ? 0.5 + Math.min(0.69, now - kicked - 0.5) : t, flip, blink: !calm && blinking(now), mouth: m === 'breathe' ? full(now) : loudness() }, at, !calm && now - effect.at < LASTS ? { name: effect.name, t: now - effect.at } : null, 'all');
  pose = new DOMMatrix(); if (hidden) pose = pose.translate(at === 'left' ? -hidden * half * 2 : at === 'right' ? hidden * half * 2 : 0, at === 'top' ? -hidden * half * 2 : 0);
  // On a wall it moves close, so its paws touch the edge of the screen.
  lean = calm ? (wall && !peek ? (at === 'left' ? -HOLD : HOLD) : 0) : near(lean, wall && !peek ? (at === 'left' ? -HOLD : HOLD) : 0, 0.3); if (lean) pose = pose.translate(lean * scale, 0);
  // The vine is let down from the top, swings like a real one, and is pulled up again.
  const down = m === 'swing' && at === 'top' && bubble.hidden && tools.hidden ? ROPE * scale : 0; rope = calm ? down : near(rope, down, 0.14); vine.hidden = rope < 1; if (rope || !swinging.still) { if (!calm) swinging.step(step, rope + half, down > 0 && rope > down * 0.7); }
  if (!vine.hidden) { const turn = (swinging.angle * 180) / Math.PI; vine.style.height = `${rope + 6 * scale}px`; vine.style.transform = `rotate(${-turn}deg)`; pose = pose.translate(0, -half).rotate(-turn).translate(0, half + rope); }
  // Carried by the scruff, its body trails behind the hand.
  pull *= 0.8; tilt += (Math.max(-40, Math.min(40, pull)) - tilt) * 0.35; if (m === 'drag') pose = pose.rotate(tilt);
  // It lands softly: a little flatter for a moment, then back in shape.
  const up = m === 'jump' || m === 'fall'; if (airborne && !up && at === 'floor' && m !== 'drag' && !calm) spring = 2.6; airborne = up; /* In small steps: with few pictures a second, one big step makes a spring swing wider each time, until the otter is stretched out of sight. */ for (let left = step; left > 0; left -= 0.016) { const d = Math.min(left, 0.016); spring += (-420 * squash - 22 * spring) * d; squash += spring * d; } if (Math.abs(squash) < 0.004 && Math.abs(spring) < 0.05) squash = spring = 0;
  if (squash) pose = pose.translate(0, half).scale(1 + squash, 1 - squash).translate(0, -half);
  if (peek && at === 'top') pose = pose.rotate(180); if (flip) pose = pose.scale(-1, 1);
  canvas.style.transform = pose.isIdentity ? '' : pose.toString();
  const smooth = m === 'swing' || m === 'drag' || rope > 0 || hidden > 0 || squash !== 0 || (wall && !peek ? Math.abs(lean) !== HOLD : lean !== 0);
  const slower = saving && m !== 'drag' ? 1.8 : 1; setTimeout(draw, slower * (calm && m !== 'talk' ? 500 : now - effect.at < LASTS && !calm ? 40 : smooth && !calm ? 33 : LIVELY.has(m) || m === 'breathe' || (m === 'idle' && at === 'floor' && Object.keys(manner(now)).length > 0) ? 66 : m === 'sleep' ? 320 : 160));
}

on('pet.mood', (m) => {
  const now = performance.now() / 1000, t = now - began; wear = m.wear;
  // Called away from its toy, it steps back from where it stood. A snowman falls to a heap.
  if (m.mood !== mood || m.thing !== thing) { if (!still.matches) { const away = besides(mood, t, thing); if (away) lean = (m.facing < 0 ? 1 : -1) * away; if (mood === 'snow' && t > 1.5 && t < SNOW.melt + 2) left = now; } began = now; }
  mood = m.mood; facing = m.facing; side = m.side; thing = m.thing; canvas.dataset.side = side; canvas.dataset.mood = mood; canvas.dataset.wear = wear.join(' '); canvas.dataset.thing = thing ?? '';
});
on('pet.kick', () => { kicked = performance.now() / 1000; });
on('pet.place', ({ x, below }) => { body.style.left = `${x}px`; document.body.classList.toggle('below', below); });
on('settings', dress); void call('settings.get').then(dress, () => {});
let saving = false; on('pet.config', ({ scale: k, name, saving: less }) => { scale = k; saving = less; body.style.width = body.style.height = `${SIZE * k}px`; canvas.style.width = `${FRAME_W * k}px`; canvas.style.height = `${FRAME_H * k}px`; canvas.style.left = `${-SPARE * k}px`; canvas.style.top = `${-ABOVE_HEAD * k}px`; canvas.style.transformOrigin = `${(FRAME_W * k) / 2}px ${(ABOVE_HEAD + SIZE / 2) * k}px`; canvas.ariaLabel = `${name} the otter`; input.placeholder = `Type to ${name}`; void call('settings.get').then((s) => setVolume(s.volume)); });
on('audio.chirp', chirp); on('pet.effect', ({ name, sound }) => { effect = { name, at: performance.now() / 1000 }; if (sound) tune(name); });
on('voice.state', (v) => { voice = v.state; label(); });
/** Bars under the words while it listens. */
let endWaves: (() => void) | null = null;
function label(): void { const live = voice !== 'off', hears = voice === 'listening', bars = get('waves'); if (hears && !endWaves) { bars.hidden = false; endWaves = waves(bars); } else if (!hears && endWaves) { endWaves(); endWaves = null; bars.hidden = true; } talk.textContent = live ? 'Stop' : 'Talk'; talk.className = live ? 'stop' : 'main'; }

/** Says what went wrong for a while, then makes room again. */
let gone: ReturnType<typeof setTimeout> | undefined;
const failed = (e: unknown) => { show([['p', e instanceof Error ? e.message : 'Something went wrong. Please try again.']], []); const mine = bubble.firstChild; clearTimeout(gone); gone = setTimeout(() => { if (bubble.firstChild === mine) bubble.hidden = true; }, 7000); };
addEventListener('unhandledrejection', (e) => { e.preventDefault(); failed(e.reason); });
const act = (b: BubbleButton): void => { if (b.do === 'care') { void call('care.act', { what: b.value as 'water' }).catch(failed); return; } if (b.do === 'send') void call('chat.send', { text: b.value ?? b.label }).catch(failed); else if (b.do === 'undo') void call('undo').then((t) => show([['p', t ?? 'There is nothing to undo.']], []), failed); else if (b.do === 'talk') void call('voice.start', { target: 'chat' }).catch(failed); else if (b.do === 'type') compose(true); else void call('panel.open', { page: b.value as 'chat' }); };
function show(lines: [string, string, string?][], buttons: { label: string; main?: boolean; run: () => void }[]): void {
  // While an answer grows, it stays where the person is reading. A new one starts at its first word.
  const old = bubble.hidden ? null : bubble.querySelector('p'), was = old && lines[0]?.[1].startsWith(old.textContent.replace(/…$/, '')) ? old.scrollTop : 0;
  bubble.hidden = false; bubble.replaceChildren(...lines.map(([tag, text, name]) => { const e = document.createElement(tag); e.textContent = text; e.className = name ?? ''; return e; }));
  if (buttons.length) { const row = document.createElement('div'); row.className = 'row'; for (const b of buttons) { const e = document.createElement('button'); e.type = 'button'; e.textContent = b.label; e.className = b.main ? 'main' : ''; e.addEventListener('click', b.run); row.append(e); } bubble.append(row); }
  const p = bubble.querySelector('p'); if (p) { p.classList.toggle('more', p.scrollHeight > p.clientHeight + 1); p.scrollTop = was; }
}
on('pet.bubble', (b) => {
  if (!b) { bubble.hidden = true; return; }
  if (b.type === 'reminder') { const id = b.id!; return show([['p', b.detail ?? '', 'time'], ['p', b.title, 'title']], ([['Done', 'done'], ['In 10 min', 'snooze'], ['In 2 hours', 'later'], ...(new Date().getHours() < 18 ? [['Tonight', 'tonight'] as const] : [])] as const).map(([name, action]) => ({ label: name, main: action === 'done', run: () => void call('reminders.act', { id, action }).catch((e: Error) => { const p = bubble.querySelector('p'); if (p) p.textContent = e.message; /* The reminder and its buttons stay, to try again. */ }) }))); }
  show([['p', b.title], ...(b.type === 'fix' ? [['p', b.detail ?? '', 'why'] as [string, string, string]] : [])], (b.buttons ?? []).map((x, i) => ({ label: x.label, main: i === 0 && x.do !== 'undo', run: () => act(x) })));
});

on('pet.tools', (shown) => { tools.hidden = !shown; if (!shown) { form.hidden = true; plan(false); } });
/** The Focus button: choose the minutes and start, or see what is left and stop. While it runs, the button itself counts down. */
const timer = get('timer'), focus = get<HTMLButtonElement>('focus'); let run: FocusState = { until: null, quiet: false, on: '', today: 0, minutes: 15 }, minutes = 15, counting = 0;
const leftNow = () => { const s = Math.max(0, Math.ceil(((run.until ?? 0) - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
const make = (tag: string, text: string, name = '', act?: () => void, label = '') => { const e = document.createElement(tag); e.textContent = text; e.className = name; if (act) { (e as HTMLButtonElement).type = 'button'; e.addEventListener('click', act); } if (label) e.setAttribute('aria-label', label); return e; };
const count = () => { focus.textContent = run.until ? leftNow() : 'Focus'; const b = timer.querySelector('strong'); if (b && run.until) b.textContent = leftNow(); };
const change = (by: number) => { minutes = Math.max(5, Math.min(180, by > 0 ? (Math.floor(minutes / 5) + 1) * 5 : (Math.ceil(minutes / 5) - 1) * 5)); timer.querySelector('strong')!.textContent = `${minutes} min`; };
function plan(open: boolean): void {
  timer.hidden = !open; focus.setAttribute('aria-expanded', String(open)); if (!open) return; form.hidden = true;
  const done = make('small', run.today ? `${run.today} min today` : ''), over = (go: Promise<FocusState>) => void go.then((s) => { set(s); plan(false); }, failed);
  timer.replaceChildren(...(run.until ? [make('strong', leftNow()), make('span', 'left'), make('button', 'Stop', 'stop', () => over(call('focus.stop')))] : [make('button', '−', 'small', () => change(-5), 'Less time'), make('strong', `${minutes} min`), make('button', '+', 'small', () => change(5), 'More time'), make('button', 'Start', 'main', () => over(call('focus.start', { minutes })))]), done);
}
function set(s: FocusState): void { run = s; minutes = s.minutes; clearInterval(counting); if (s.until) counting = window.setInterval(count, 1000); count(); }
focus.addEventListener('click', () => { const open = Boolean(timer.hidden); void call('pet.compose', { on: false }); void call('focus.get').then((s) => { set(s); plan(open); }, failed); });
on('focus.state', (s) => { set(s); if (!timer.hidden) plan(true); }); void call('focus.get').then(set, () => undefined);
function compose(open: boolean): void { form.hidden = !open; void call('pet.compose', { on: open }).then(() => { if (open) input.focus(); }); }
const microphone = () => void (voice === 'off' ? call('voice.start', { target: 'chat' }) : call('voice.stop')).catch(failed);
talk.addEventListener('click', microphone);
get('type').addEventListener('click', () => { plan(false); compose(Boolean(form.hidden)); }); get('open').addEventListener('click', () => void call('panel.open', { page: 'chat' }));
input.addEventListener('pointerdown', () => void call('pet.compose', { on: true })); input.addEventListener('keydown', (e) => { if (e.key === 'Escape') compose(false); });
form.addEventListener('submit', (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; void call('chat.send', { text }).catch((e) => { failed(e); input.value ||= text; }); });

/** Only the otter's own pixels, its bubble and its buttons react to the mouse. Clicks anywhere else reach the desktop. */
function touching({ target, clientX, clientY }: { target: EventTarget | null; clientX: number; clientY: number }): boolean {
  if (holding || [bubble, tools, form, timer].some((x) => !x.hidden && x.contains(target as Node | null))) return true;
  const w = SIZE * scale, left = body.offsetLeft, top = body.offsetTop, p = pose.inverse().transformPoint(new DOMPoint(clientX - left - w / 2, clientY - top - w / 2)), x = Math.floor((p.x / w + 0.5) * SIZE), y = Math.floor((p.y / w + 0.5) * SIZE);
  // A little room around it, because a running otter is hard to hit exactly. A small one gets the same room on the screen.
  const wide = Math.max(2, Math.round(7 / scale)), near = [-wide, -wide / 2, 0, wide / 2, wide].map(Math.round); return near.some((dx) => near.some((dy) => { const px = x + dx, py = y + dy; return px >= -SPARE && py >= -ABOVE_HEAD && px < SIZE + SPARE && py < SIZE && pixels[spotOf(px, py)] !== 0; }));
}
const setOver = (now: boolean) => { if (now !== over) { over = now; void call('pet.hover', { over: now }); } };
// When the otter moves under a hand that lies still, the system reports nothing. Then a press would go to the desktop, and it could not be picked up.
on('pet.pointer', ({ x, y }) => setOver(touching({ target: document.elementFromPoint(x, y), clientX: x, clientY: y })));
/** Moving back and forth over it without pressing is a stroke. */
let turns = 0, way = 0, since = 0, empty = 0;
addEventListener('mousemove', (e) => {
  // The button was let go where this window could not see it. Without this, the otter would stick to the pointer.
  // One such report can be a stray one, sent while the window moves along. So it has to stay up for a moment.
  if (!holding || e.buttons & 1) empty = 0; else if (!empty) empty = e.timeStamp; else if (e.timeStamp - empty > 120) { empty = 0; release(); }
  const on = touching(e); setOver(on); if (holding) { pull += e.movementX * 1.6; return; } if (!on || e.target !== canvas || Math.abs(e.movementX) < 2) return;
  const w = Math.sign(e.movementX), now = performance.now(); if (now - since > 1500) turns = 0; if (w !== way) { way = w; since = now; if (++turns >= 5) { turns = 0; void call('pet.stroke'); } }
});
document.addEventListener('mouseleave', () => { if (!holding) setOver(false); });
canvas.addEventListener('pointerdown', (e) => { /* The hand was shown here, so a press always takes it, even if it moved a pixel since. */ if (e.button !== 0) return; holding = true; empty = 0; canvas.setPointerCapture(e.pointerId); void call('pet.drag', { phase: 'start' }); });
const release = () => { if (holding) { holding = false; void call('pet.drag', { phase: 'end' }); } };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); canvas.addEventListener('lostpointercapture', release); canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); void call('pet.menu'); });

connectAudio(); label(); draw(); void call('pet.ready'); void call('voice.state').then((v) => { voice = v.state; label(); });
