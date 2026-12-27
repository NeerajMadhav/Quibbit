/** Moves the windows of the character and its ball around the screen, and shows its bubble and buttons. How they behave is decided in features/pet. */
import { log } from './log.ts';
import { powerMonitor, screen, type BrowserWindow } from 'electron';
import { Behaviour, type Area, type Situation } from '../features/pet/behaviour.ts';
import { Ball, REACH, type Room } from '../features/pet/ball.ts';
import type { Bubble, BubbleButton, PetMood, Reminder, Settings, VoiceState } from '../shared/types.ts';
import { BALL, EASY_CLICK, SIZE } from '../shared/body.ts';
import { chosen, lookNow, thing } from '../shared/looks.ts';
import { clickThrough, float, reducedMotion, shape, typing } from './platform.ts';
import type { Windows } from './windows.ts';

/** Room beside the character for its bubble and buttons, or for the vine it swings on. */
const WIDTH = 344, ABOVE = 262, ATTEND = 9000;
/** Extra room beside the drawing, for leaning against a wall and hanging from a hand. */
const LEAN = 44;
/** How high it holds the ball in its paws, as a part of its height. */
const PAWS = 0.24;
/** Screen points for each drawn pixel. Medium stands about as tall as two taskbars. */
const SCALE: Record<Settings['size'], number> = { 2: 1.5, 3: 2, 4: 3 };

/** Something carried with the mouse, and how fast. */
interface Held { dx: number; dy: number; x: number; y: number; moved: boolean; vx: number; vy: number; lastX: number; lastY: number }
const grab = (x: number, y: number): Held => { const c = screen.getCursorScreenPoint(); return { dx: x - c.x, dy: y - c.y, x: c.x, y: c.y, moved: false, vx: 0, vy: 0, lastX: c.x, lastY: c.y }; };
/** Follows the pointer. Returns where the thing is now, or null while it was only pressed. */
const carry = (h: Held, gap: number): { x: number; y: number } | null => {
  const c = screen.getCursorScreenPoint(), dt = Math.max(0.016, gap); if (Math.hypot(c.x - h.x, c.y - h.y) > 5) h.moved = true; h.vx = h.vx * 0.5 + ((c.x - h.lastX) / dt) * 0.5; h.vy = h.vy * 0.5 + ((c.y - h.lastY) / dt) * 0.5; h.lastX = c.x; h.lastY = c.y; return h.moved ? { x: c.x + h.dx, y: c.y + h.dy } : null;
};

export class Pet {
  readonly behaviour = new Behaviour(); private win: BrowserWindow | null = null; private timer: ReturnType<typeof setTimeout> | null = null; private held: Held | null = null;
  readonly ball = new Ball(); private toy: BrowserWindow | null = null; private inHand: Held | null = null; private look = ''; private apart = 0; private kicks = 0; /** How loud the person speaks, from 0 to 1. */ loud = 0;
  private last = Date.now(); private sent = ''; private offset = ''; private alerts: Reminder[] = []; private bubble: Bubble | null = null; private bubbleTimer: ReturnType<typeof setTimeout> | null = null; private hiddenByUser = false; busy = false;
  /** Told by the core about twice a minute. */ mind = { focused: false, battery: false }; /** Asked not to disturb, or in a focus session. */ hushed = false; private locked = false; private resting = false;
  private attendUntil = 0; private tools = false; private composing = false; private over = false; private windows: Windows; private settings: () => Settings; private voice: () => VoiceState;
  constructor(windows: Windows, settings: () => Settings, voice: () => VoiceState) { this.windows = windows; this.settings = settings; this.voice = voice; }

  private get sprite(): number { return SIZE * SCALE[this.settings().size]; }
  private get height(): number { return this.sprite + ABOVE; }
  open(): void {
    const area = screen.getPrimaryDisplay().workArea; this.behaviour.x = area.x + area.width * 0.78; this.behaviour.y = area.y + area.height;
    const win = (this.win = this.windows.create('pet', { width: WIDTH, height: this.height, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: 'Quibbit', backgroundColor: '#00000000' }));
    // The ball is a window of its own, so it can stay where it is while the otter goes elsewhere. It opens later, so it lies in front.
    this.ball.scale = SCALE[this.settings().size]; this.ball.x = this.behaviour.x + this.reach; this.ball.y = this.behaviour.y;
    const toy = (this.toy = this.windows.create('ball', { width: this.grip, height: this.grip, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: 'Microphone', backgroundColor: '#00000000' })); float(toy);
    toy.once('ready-to-show', () => { if (!this.hiddenByUser) { toy.showInactive(); this.order(); } });
    float(win); clickThrough(win, true); this.place(); win.once('ready-to-show', () => { if (!this.hiddenByUser) { win.showInactive(); this.order(); } });
    win.on('blur', () => { if (this.composing) this.compose(false); });
    screen.on('display-removed', () => this.wake()); screen.on('display-metrics-changed', () => this.wake()); this.loop();
  }
  /**
   * Keeps the ball in front of the otter. Whichever window was shown or focused last lies in front, and an otter in front of the ball
   * takes every press meant for it, so the ball seemed stuck when the otter slept on it.
   */
  private order(): void { const t = this.toy; if (t && !t.isDestroyed() && t.isVisible()) t.moveTop(); }
  private get reach(): number { return REACH * SCALE[this.settings().size]; }
  /** Never smaller than what is easy to click, however small the otter is. */
  private get grip(): number { return Math.ceil(Math.max(EASY_CLICK, BALL * SCALE[this.settings().size])); }
  lookAgain(): void { this.look = ''; this.wake(); }
  /** Returns true when it was carried or thrown, and false when it was only clicked. */
  dragBall(phase: 'start' | 'end'): boolean {
    if (phase === 'start') { this.inHand = grab(this.ball.x, this.ball.y); this.wake(); return false; }
    const h = this.inHand; this.inHand = null; if (h?.moved) this.ball.toss(h.vx, h.vy); this.wake(); return h?.moved ?? false;
  }
  /** Called to its ball, or to the pointer. Now and then it says no, and then returns what it says. */
  come(to: 'ball' | 'pointer'): string | null {
    if (this.settings().quiet) return to === 'ball' ? null : 'I’m keeping quiet over here. You can pick me up and carry me.';
    const no = this.behaviour.come(this.area(), to === 'pointer' ? screen.getCursorScreenPoint().x : undefined); this.wake(); return no;
  }
  /** The window finished loading and needs the current state. */
  ready(): void { this.sent = ''; this.windows.emit('pet.rest', this.resting); this.offset = ''; this.config(); this.windows.emit('pet.bubble', this.bubble); this.windows.emit('pet.tools', this.tools); this.wake(); }
  config(): void { const s = this.settings(); this.windows.emit('pet.config', { scale: SCALE[s.size], name: s.petName }); this.place(); this.wake(); }
  get visible(): boolean { return Boolean(this.win?.isVisible()); }
  get quietNow(): boolean { return !this.bubble && !this.tools && !this.alerts.length && !this.held && this.behaviour.mood !== 'sleep'; }
  /** Nothing is being shown or answered, so a small bubble would not interrupt anything here. */
  get free(): boolean { return this.visible && !this.locked && !this.bubble && !this.tools && !this.alerts.length && !this.held && !this.busy; }
  /** Behind the lock screen nobody can see it, so it stops moving and drawing. */
  lock(on: boolean): void { this.locked = on; this.wake(); }
  toggle(): void { if (!this.win) return; this.hiddenByUser = this.win.isVisible(); for (const w of [this.win, this.toy]) if (w && !w.isDestroyed()) { if (this.hiddenByUser) w.hide(); else { w.showInactive(); float(w); } } this.order(); this.wake(); }
  show(): void { if (!this.visible) this.toggle(); }

  hover(over: boolean): void { this.over = over; if (this.win && !this.held) clickThrough(this.win, !over); if (over && this.tools) this.attend(); }
  /** Returns true when it was carried, and false when it was only tapped. */
  drag(phase: 'start' | 'end'): boolean {
    if (phase === 'start') {
      // Swinging or leaning, it is drawn beside its real place. The hand always holds its body, wherever it was caught.
      const h = (this.held = grab(this.behaviour.x, this.behaviour.y)), size = this.sprite; h.dx = Math.max(-size * 0.35, Math.min(size * 0.35, h.dx)); h.dy = Math.max(size * 0.1, Math.min(size * 0.95, h.dy)); this.wake(); return false;
    }
    const h = this.held; this.held = null; if (h?.moved) { const s = this.settings(); this.behaviour.toss(h.vx, h.vy, this.area(), s.roam === 'all' && !s.quiet && !this.hushed); } this.wake(); return h?.moved ?? false;
  }
  tap(): { mood: PetMood; line: string } { const r = this.behaviour.tap(); if (r.mood === 'run') this.dismiss(); else this.attend(); this.wake(); return r; }
  stroke(): void { this.behaviour.stroke(); this.wake(); }
  perform(mood: PetMood, toy?: string): void { if (mood === 'ball' && !this.area().ball) this.rollIn(); this.behaviour.perform(mood, this.area(), toy); this.wake(); }
  /** Chosen in Settings, so it shows at once what that toy is. */
  showToy(id: string): void { if (thing(id)?.kind === 'toy') this.perform('play', id); }

  /** Stays beside the user with its buttons showing, and returns to its own life after a while. */
  attend(): void { this.attendUntil = Date.now() + ATTEND; if (!this.tools) { this.tools = true; this.windows.emit('pet.tools', true); this.place(); } }
  private dismiss(): void { if (this.composing) this.compose(false); this.attendUntil = 0; if (this.tools) { this.tools = false; this.windows.emit('pet.tools', false); this.place(); } }
  /** The window normally refuses the keyboard, so it can never steal typing. It accepts it only while its message box is open. */
  compose(on: boolean): void { if (!this.win || this.win.isDestroyed() || on === this.composing) return; this.composing = on; typing(this.win, on); this.order(); this.attend(); this.wake(); }

  react(mood: PetMood, seconds = 2.5, strong = false): void { this.behaviour.react(mood, seconds, strong); this.wake(); }
  say(text: string, buttons: BubbleButton[] = [], seconds = Math.min(16, 3 + text.length / 14)): void {
    if (this.alerts.length) return; this.display(text ? { type: 'say', title: text, ...(buttons.length ? { buttons } : {}) } : null); if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
    this.bubbleTimer = text ? setTimeout(() => { if (!this.alerts.length) this.display(null); }, Math.max(seconds, buttons.length ? 14 : 0) * 1000) : null;
  }
  /** Reminders stay until answered, one at a time. */
  alert(due: Reminder[]): void { for (const r of due) if (!this.alerts.some((a) => a.id === r.id)) this.alerts.push(r); this.show(); this.nextAlert(); }
  answered(id: number): void { if (!this.alerts.some((a) => a.id === id)) return; this.alerts = this.alerts.filter((a) => a.id !== id); this.nextAlert(); }
  private nextAlert(): void { const r = this.alerts[0]; this.display(r ? { type: 'reminder', id: r.id, title: r.message, detail: this.alerts.length > 1 ? `and ${this.alerts.length - 1} more` : new Date(r.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) } : null); this.wake(); }
  private display(bubble: Bubble | null): void { const same = !bubble === !this.bubble; this.bubble = bubble; this.windows.emit('pet.bubble', bubble); if (!same) this.place(); }

  private wake(): void { if (this.timer) clearTimeout(this.timer); this.loop(); }
  stop(): void { if (this.timer) clearTimeout(this.timer); if (this.bubbleTimer) clearTimeout(this.bubbleTimer); this.timer = null; this.win = this.toy = null; }

  /** The screen it is on, and the top of Quibbit's own window when there is room to sit there. */
  private area(): Area {
    const b = this.behaviour, work = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y - 20) }).workArea, half = this.sprite / 2, panel = this.windows.panel, a: Area = { left: work.x + half, right: work.x + work.width - half, floor: work.y + work.height, top: work.y + this.sprite, ledge: null, ball: this.ball.x >= work.x && this.ball.x <= work.x + work.width && this.ball.y > work.y && this.ball.y <= work.y + work.height + 1 ? { x: this.ball.x, reach: this.reach } : null };
    if (panel && !panel.isDestroyed() && panel.isVisible() && !panel.isMinimized() && !panel.isMaximized() && !panel.isFullScreen()) { const p = panel.getBounds(), left = Math.max(a.left, p.x + 30), right = Math.min(a.right, p.x + p.width - 150); if (p.y >= a.top && p.y < a.floor - 120 && right - left > 80) a.ledge = { left, right, y: p.y + 1 }; }
    return a;
  }
  /** One bad step, such as a screen that was just unplugged, must not freeze the otter for good. */
  private loop = (): void => { try { this.step(); } catch (error) { log('error', 'pet-step', { message: (error as Error).message }); if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(this.loop, 1000); } };
  /** The ball for their game. None while it is the microphone, on another screen, or hidden. */
  private seen(area: Area, c: { x: number; y: number }): Situation['ball'] {
    const b = this.ball, held = Boolean(this.inHand?.moved), size = this.sprite, near = this.grip / 2 + 8; if (!this.toy || this.toy.isDestroyed() || !this.toy.isVisible() || this.voice() !== 'off' || !(area.ball || held)) return null;
    return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, held, over: Math.abs(c.x - b.x) < near && Math.abs(c.y - (b.y - this.grip / 2)) < near, size };
  }
  private step(): void {
    const win = this.win; if (!win || win.isDestroyed()) return;
    const rest = this.locked || (!win.isVisible() && this.sent !== ''); if (rest !== this.resting) { this.resting = rest; this.windows.emit('pet.rest', rest); } if (rest) { this.last = Date.now(); this.timer = setTimeout(this.loop, 3000); return; }
    const now = Date.now(), gap = (now - this.last) / 1000, s = this.settings(), h = this.held, c = screen.getCursorScreenPoint(), b = this.behaviour; this.last = now;
    const held: Situation['held'] = h ? carry(h, gap) : null;
    // The window can miss the moment the pointer leaves, so the real position is checked too. Otherwise the buttons could stay open.
    const f = win.getBounds(), over = this.over && c.x >= f.x && c.x < f.x + f.width && c.y >= f.y && c.y < f.y + f.height;
    if (this.tools && !this.composing && !over && now > this.attendUntil && this.voice() === 'off') this.dismiss();
    const hour = new Date(now).getHours(), near = Math.abs(c.x - b.x) < 280 && Math.abs(c.y - (b.y - this.sprite / 2)) < 240 ? c.x : null;
    const { wear, toys } = this.dress(s, now), area = this.area(), /** Pressed but not carried yet: it holds still, so it cannot run out of the hand. */ pressed = h !== null && !held, moving = !pressed && b.tick(Math.min(this.moving || held ? 0.1 : 1, gap) || 0.016, area, { held, alert: this.alerts.length > 0, voice: this.voice(), busy: this.busy, quiet: s.quiet || this.hushed, roam: s.roam, toys, still: this.bubble !== null || h !== null || this.tools, away: powerMonitor.getSystemIdleTime() > 300, night: hour >= 23 || hour < 6, ...this.mind, ball: this.seen(area, c), pointer: this.behaviour.game.holding ? c.x : near, activity: reducedMotion() ? 'calm' : s.activity });
    this.moving = moving; if (moving) this.place();
    if (moving && !h && (over || this.over || (c.x >= f.x && c.x < f.x + f.width && c.y >= f.y && c.y < f.y + f.height))) { const w = win.getBounds(); this.windows.emit('pet.pointer', { x: c.x - w.x, y: c.y - w.y }); }
    this.moveBall(gap, area);
    const key = `${b.mood}${b.facing}${b.side}${b.thing}${wear}`; if (key !== this.sent) { this.sent = key; this.place(); this.windows.emit('pet.mood', { mood: b.mood, facing: b.facing, side: b.side, wear, thing: b.thing }); }
    // Slow checks while standing still keep the processor and battery at rest. A hidden otter does not need smooth steps.
    this.timer = setTimeout(this.loop, moving || h || this.inHand || this.ball.moving ? 33 : this.voice() === 'listening' ? 100 : b.mood === 'sleep' && near === null ? 1000 : 350);
  }
  /** What it wears and has. Worked out after a change in Settings, and once an hour because the season may have changed. */
  private dress(s: Settings, now: number): { wear: string[]; toys: string[] } {
    const hour = Math.floor(now / 3_600_000), o = this.outfit; if (o.of === s && o.hour === hour) return o; const look = lookNow(s.look, new Date(now)), all = look ? chosen(s, look) : [], toy = (id: string) => thing(id)?.kind === 'toy';
    this.outfit = { of: s, hour, wear: all.filter((id) => !toy(id)), toys: all.filter(toy) }; return this.outfit;
  }
  private outfit: { of: Settings | null; hour: number; wear: string[]; toys: string[] } = { of: null, hour: 0, wear: [], toys: [] };
  private moving = false; private live = false; private stirring = false;
  private room(): Room { const w = screen.getDisplayNearestPoint({ x: Math.round(this.ball.x), y: Math.round(this.ball.y - 5) }).workArea; return { left: w.x, right: w.x + w.width, floor: w.y + w.height, top: w.y }; }
  /** Left behind on another screen, it comes rolling in from that side when it is needed here. */
  private rollIn(): void { const w = screen.getDisplayNearestPoint({ x: Math.round(this.behaviour.x), y: Math.round(this.behaviour.y - 20) }).workArea, right = this.ball.x > w.x + w.width / 2; this.ball.x = right ? w.x + w.width - 1 : w.x + 1; this.ball.y = w.y + w.height; this.ball.toss(right ? -330 : 330, 0); }
  private moveBall(gap: number, area: Area): void {
    const t = this.toy, b = this.behaviour, ball = this.ball, live = this.voice() !== 'off'; if (!t || t.isDestroyed()) return; const calm = reducedMotion(); ball.scale = SCALE[this.settings().size];
    // Another program can change the order of windows too, so it is set again each time the ball starts to move.
    const stirs = ball.moving || this.inHand !== null; if (stirs && !this.stirring) this.order(); this.stirring = stirs;
    if (live && !this.live && !calm) ball.hop(); this.live = live; if (!live) this.loud = 0;
    const at = this.inHand ? carry(this.inHand, gap) : null, room = this.room(); this.apart = area.ball || this.inHand || live || b.side !== 'floor' ? 0 : this.apart + gap; if (this.apart > 30) { this.apart = 0; this.rollIn(); }
    // In its paws the ball goes where the otter goes, in front of its tummy.
    const thrown = b.game.thrown(), paws = b.game.holding && !at; if (paws) ball.hold(b.x, b.y - this.sprite * PAWS); else if (thrown) ball.toss(thrown.vx, thrown.vy);
    if (paws) { /* Nothing else moves it now. */ } else if (at) ball.hold(at.x, Math.min(at.y, room.floor)); else if (calm) ball.settle(room);
    else if (!this.inHand) ball.step(ball.moving ? Math.min(gap, 0.1) : 0.016, room, { play: b.mood === 'ball' && b.side === 'floor' ? { x: b.x + b.facing * this.reach, way: b.facing } : null, bump: b.stride ? { x: b.x, speed: b.stride } : null, loud: this.voice() === 'listening' ? this.loud : 0 });
    // Systems have a smallest window, larger than the ball. What counts is that its real lower edge is the floor.
    if (ball.kicks !== this.kicks) { this.kicks = ball.kicks; this.windows.emit('pet.kick', null); }
    const size = this.grip, real = t.getBounds(), wide = Math.max(size, real.width), high = Math.max(size, real.height), bounds = { x: Math.round(ball.x - wide / 2), y: Math.round(ball.y - high), width: size, height: size }, turn = Math.round(ball.angle * 6) / 6, key = `${bounds.x},${bounds.y},${wide},${high},${turn},${live}`; if (key === this.look) return; this.look = key;
    t.setBounds(bounds); this.windows.emit('ball.look', { live, angle: turn, scale: ball.scale });
  }
  private place(): void {
    const win = this.win; if (!win || win.isDestroyed()) return; const b = this.behaviour, height = this.height, middle = b.x - WIDTH / 2, w = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y - 20) }).workArea; let x = middle;
    // At the edge of the screen the window stays inside it and the otter moves within the window, so its words are never cut off.
    if (this.bubble || this.tools) x = Math.max(w.x, Math.min(w.x + w.width - WIDTH, middle));
    // High up there is no room above it, so its words go below.
    const below = b.y - height < w.y, top = below ? b.y - this.sprite : b.y - height;
    // The size is repeated each time because fractional display scaling otherwise makes the window creep larger.
    win.setBounds({ x: Math.round(x), y: Math.round(top), width: WIDTH, height }); const offset = Math.round(middle) - Math.round(x), key = `${offset}${below}`; if (key !== this.offset) { this.offset = key; this.windows.emit('pet.place', { x: offset, below }); }
    const size = Math.ceil(this.sprite), wide = size + LEAN * SCALE[this.settings().size]; shape(win, this.bubble || this.tools || b.side === 'top' || b.flying ? [{ x: 0, y: 0, width: WIDTH, height }] : [{ x: Math.max(0, Math.round((WIDTH - wide) / 2)), y: below ? 0 : ABOVE, width: wide, height: size }]);
  }
}
