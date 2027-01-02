/** Moves the windows of the character and its ball around the screen, and shows its bubble and buttons. How they behave is decided in features/pet. */
import { log } from './log.ts';
import { BrowserWindow, powerMonitor, screen } from 'electron';
import { levelNow } from '../features/pet/levels.ts';
import { beside, edgesOf, offFront, workBox, type Box, type Ledge, type Wall } from '../features/pet/edges.ts';
import { Panes } from './panes.ts';
import { Behaviour, type Area, type Situation } from '../features/pet/behaviour.ts';
import { Ball, BESIDE, CLEAR, REACH, type Room } from '../features/pet/ball.ts';
import type { Bubble, BubbleButton, PetMood, Reminder, Settings, Side, VoiceState } from '../shared/types.ts';
import { ABOVE_HEAD, BALL, EASY_CLICK, SIZE } from '../shared/body.ts';
import { chosen, clothes, lookNow, thing } from '../shared/looks.ts';
import { aside, clickThrough, float, reducedMotion, shape, typing } from './platform.ts';
import type { Windows } from './windows.ts';
import { Hands } from '../features/pet/typing.ts';

/** Room beside the character for its bubble and buttons, or for the vine it swings on. */
const WIDTH = 344, ABOVE = 420, LEAST = 262, ATTEND = 9000;
/** How long a text stays: time to notice it, then a slow reader's pace. Many people here are still learning to read English quickly. */
export const readingTime = (text: string): number => Math.min(120, Math.max(5, 3.5 + text.split(/\s+/).filter(Boolean).length / 2));
/** Extra room beside the drawing, for leaning against a wall and hanging from a hand. */
const LEAN = 44;
/** What it does with the ball itself, and with things that stand beside it. */
const WITH_BALL = new Set<PetMood>(['ball', 'reach', 'hold', 'ready']), WITH_THINGS = new Set<PetMood>(['play', 'season', 'celebrate', 'snow', 'swim', 'eat']);
/** How high it holds the ball in its paws, as a part of its height. */
const PAWS = 0.24;
/** Screen points for each drawn pixel. Medium stands about as tall as two taskbars. */
const SCALE: Record<Settings['size'], number> = { 1: 1, 2: 1.5, 2.5: 1.75, 3: 2, 4: 3 };

/** Let go more slowly than this, it was put down there on purpose and not thrown. */
const SOFTLY = 260;
const box = (r: Electron.Rectangle): Box => ({ left: r.x, right: r.x + r.width, top: r.y, bottom: r.y + r.height });
/** Something carried with the mouse, and how fast. */
interface Held { dx: number; dy: number; x: number; y: number; moved: boolean; vx: number; vy: number; lastX: number; lastY: number }
const grab = (x: number, y: number): Held => { const c = screen.getCursorScreenPoint(); return { dx: x - c.x, dy: y - c.y, x: c.x, y: c.y, moved: false, vx: 0, vy: 0, lastX: c.x, lastY: c.y }; };
/** Follows the pointer. Returns where the thing is now, or null while it was only pressed. */
const carry = (h: Held, gap: number): { x: number; y: number } | null => {
  const c = screen.getCursorScreenPoint(), dt = Math.max(0.016, gap); if (Math.hypot(c.x - h.x, c.y - h.y) > 5) h.moved = true; h.vx = h.vx * 0.5 + ((c.x - h.lastX) / dt) * 0.5; h.vy = h.vy * 0.5 + ((c.y - h.lastY) / dt) * 0.5; h.lastX = c.x; h.lastY = c.y; return h.moved ? { x: c.x + h.dx, y: c.y + h.dy } : null;
};

export class Pet {
  /** Told all the time what it does, for its diary. */ onDeed: ((mood: PetMood, side: Side, toy: string | null) => void) | null = null;
  readonly behaviour = new Behaviour(); private win: BrowserWindow | null = null; private timer: ReturnType<typeof setTimeout> | null = null; private held: Held | null = null;
  readonly ball = new Ball(); private toy: BrowserWindow | null = null; private inHand: Held | null = null; private look = ''; private apart = 0; private kicks = 0; /** How loud the person speaks, from 0 to 1. */ loud = 0;
  private panes = new Panes(() => [this.win, this.toy]); /** A film, a game or a presentation fills the screen: both are away until it ends, or until they are called. */ private film: 'off' | 'away' | 'called' = 'off';
  private hands = new Hands(); /** Someone is typing or scrolling, in any app. */ private typing = false; /** Where they put it down themselves. There it stays, whatever they do, until it walks off by itself. */ private put: number | null = null; private putBall: number | null = null;
  private last = Date.now(); private sent = ''; private offset = ''; private alerts: Reminder[] = []; private bubble: Bubble | null = null; private bubbleTimer: ReturnType<typeof setTimeout> | null = null; private hiddenByUser = false; busy = false;
  /** Told by the core about twice a minute. */ mind = { focused: false, battery: false }; /** Asked not to disturb, or in a focus session. */ hushed = false; locked = false; private resting = false;
  private attendUntil = 0; private tools = false; private composing = false; private over = false; private windows: Windows; private settings: () => Settings; private voice: () => VoiceState;
  constructor(windows: Windows, settings: () => Settings, voice: () => VoiceState) { this.windows = windows; this.settings = settings; this.voice = voice; }

  /** A film, a game or a presentation fills a screen, so other people may be looking. */ get shown(): boolean { return this.panes.shown; }
  /** Another program uses the microphone. */ get inCall(): boolean { return this.panes.call; } set onCall(tell: () => void) { this.panes.onCall = tell; }
  /** Others do not see it in the picture of a shared screen, on systems that can do that. */
  private protect(): void { const on = this.settings().hideShared; if (process.platform !== 'linux') for (const w of [this.win, this.toy]) if (w && !w.isDestroyed() && w.isContentProtected() !== on) w.setContentProtection(on); }
  private get sprite(): number { return SIZE * SCALE[this.settings().size]; }
  open(): void {
    if (!this.opened) { const area = screen.getPrimaryDisplay().workArea; this.behaviour.x = area.x + area.width * 0.78; this.behaviour.y = area.y + area.height; }
    const win = (this.win = this.windows.create('pet', { ...aside, width: WIDTH, height: Math.round(this.sprite) + ABOVE, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: 'Quibbit', backgroundColor: '#00000000' }));
    // The ball is a window of its own, so it can stay where it is while the otter goes elsewhere. It opens later, so it lies in front.
    this.ball.scale = SCALE[this.settings().size]; if (!this.opened) { this.ball.x = this.behaviour.x + this.reach; this.ball.y = this.behaviour.y; }
    const toy = (this.toy = this.windows.create('ball', { ...aside, width: this.grip, height: this.grip, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: 'Microphone', backgroundColor: '#00000000' })); float(toy);
    toy.once('ready-to-show', () => { if (!this.hiddenByUser) { toy.showInactive(); this.order(); } });
    this.protect(); float(win); clickThrough(win, true); this.place(); win.once('ready-to-show', () => { if (!this.hiddenByUser) { win.showInactive(); this.order(); } });
    win.on('blur', () => { if (this.composing) this.compose(false); });
    if (!this.opened) { screen.on('display-removed', () => this.wake()); screen.on('display-metrics-changed', () => this.wake()); } this.opened = true; this.made = Date.now(); this.sent = ''; this.look = ''; this.wake();
  }
  private opened = false; private unlocked = 0; /** When its windows were made. */ private made = 0;
  /**
   * After the lock screen, sleep, a change of screens or a graphics crash: both windows are there, whole, on top and can be clicked.
   * Whatever was held is let go, because the hand was lifted where nobody could see it. `gently` is for a second look later, when someone may already carry it again.
   */
  back(gently = false): void {
    // Behind the lock screen a window can lose its mouse for good, while it still looks fine, and it can go on believing the pointer is on it.
    // Nothing tells the app, so both windows are made anew, once for each time the screen was locked or the computer slept.
    if (!this.opened) return; const stale = !gently && (this.locked || Date.now() - this.made > 10_000); this.locked = false; this.unlocked = 0; if (!gently) { this.over = false; this.held = null; this.inHand = null; } const both = [this.win, this.toy];
    if (stale || both.some((w) => !w || w.isDestroyed())) { log('info', stale ? 'pet-renewed' : 'pet-reopened'); this.composing = false; for (const w of both) if (w && !w.isDestroyed()) w.destroy(); this.open(); return; }
    for (const w of both as BrowserWindow[]) { if (w.webContents.isCrashed()) { log('warn', 'pet-reloaded'); w.webContents.reload(); } else if (!this.hiddenByUser && this.film !== 'away' && !w.webContents.isLoading()) { if (!w.isVisible()) w.showInactive(); float(w); } }
    if (!this.composing && !this.over && !this.held) clickThrough(this.win!, true); this.sent = ''; this.look = ''; this.offset = ''; this.order(); this.place(); this.wake();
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
    const h = this.inHand; this.inHand = null; if (h?.moved) { this.ball.toss(h.vx, h.vy); this.putBall = Math.hypot(h.vx, h.vy) < SOFTLY ? this.ball.x : null; } this.wake(); return h?.moved ?? false;
  }
  /** Called to its ball, or to the pointer. Now and then it says no, and then returns what it says. */
  come(to: 'ball' | 'pointer'): string | null {
    if (this.settings().quiet) return to === 'ball' ? null : 'I’m keeping quiet over here. You can pick me up and carry me.';
    this.hands.forget(); const no = this.behaviour.come(this.area(), to === 'pointer' ? screen.getCursorScreenPoint().x : undefined); this.wake(); return no;
  }
  /** The window finished loading and needs the current state. */
  ready(): void { this.sent = ''; this.windows.emit('pet.rest', this.resting); this.offset = ''; this.config(); this.windows.emit('pet.bubble', this.bubble); this.windows.emit('pet.tools', this.tools); this.wake(); }
  config(): void { const s = this.settings(); this.windows.emit('pet.config', { scale: SCALE[s.size], name: s.petName, saving: this.saving }); this.protect(); this.place(); this.wake(); }
  private saving = false;
  /** Saves battery: fewer pictures and slower checks. What it does in your hand stays smooth. */
  save(on: boolean): void { if (on === this.saving) return; this.saving = on; this.mind = { ...this.mind, battery: on }; this.config(); }
  get visible(): boolean { return Boolean(this.win?.isVisible()); }
  get quietNow(): boolean { return !this.typing && !this.bubble && !this.tools && !this.ringing && !this.held && this.behaviour.mood !== 'sleep'; }
  /** Nothing is being shown or answered, so a small bubble would not interrupt anything here. */
  get free(): boolean { return this.visible && !this.locked && !this.bubble && !this.tools && !this.ringing && !this.held && !this.busy; }
  /** Behind the lock screen nobody can see it, so it stops moving and drawing. */
  lock(on: boolean): void { this.locked = on; this.wake(); }
  toggle(): void { if (!this.win) return; this.visit = null; if (this.film === 'away') this.film = 'called'; this.hiddenByUser = this.win.isVisible(); for (const w of [this.win, this.toy]) if (w && !w.isDestroyed()) { if (this.hiddenByUser) w.hide(); else { w.showInactive(); float(w); } } this.order(); this.wake(); }
  show(): void { if (this.film === 'away') this.film = 'called'; this.back(true); if (!this.visible && this.hiddenByUser) this.toggle(); }

  hover(over: boolean): void { this.over = over; if (this.win && !this.held) clickThrough(this.win, !over); if (over) this.wake(); if (over && this.tools) this.attend(); }
  /** Returns true when it was carried, and false when it was only tapped. */
  drag(phase: 'start' | 'end'): boolean {
    if (phase === 'start') {
      // Swinging or leaning, it is drawn beside its real place. The hand always holds its body, wherever it was caught.
      const h = (this.held = grab(this.behaviour.x, this.behaviour.y)), size = this.sprite; h.dx = Math.max(-size * 0.35, Math.min(size * 0.35, h.dx)); h.dy = Math.max(size * 0.1, Math.min(size * 0.95, h.dy)); this.wake(); return false;
    }
    const h = this.held; this.held = null; if (h?.moved) { const s = this.settings(); this.put = Math.hypot(h.vx, h.vy) < SOFTLY ? this.behaviour.x : null; this.behaviour.toss(h.vx, h.vy, this.area(), s.roam !== 'floor' && !s.quiet && !this.hushed, s.roam === 'all'); }
    // While it was carried the window took every press. Put down, it goes back to what the pointer is really on.
    if (this.win && !this.win.isDestroyed()) clickThrough(this.win, !this.over); this.wake(); return h?.moved ?? false;
  }
  tap(): { mood: PetMood; line: string } { this.hands.forget(); const r = this.behaviour.tap(); if (r.mood === 'run') this.dismiss(); else this.attend(); this.wake(); return r; }
  stroke(): void { this.behaviour.stroke(); this.wake(); }
  perform(mood: PetMood, toy?: string): void { this.hands.forget(); if (mood === 'ball' && !this.area().ball) this.rollIn(); this.behaviour.perform(mood, this.area(), toy); this.wake(); }
  /** Chosen in Settings, so it shows at once what that toy is. */
  showToy(id: string): void { if (thing(id)?.kind === 'toy') this.perform('play', id); }

  /** Stays beside the user with its buttons showing, and returns to its own life after a while. */
  attend(): void { this.attendUntil = Date.now() + ATTEND; if (!this.tools) { this.tools = true; this.windows.emit('pet.tools', true); this.place(); } }
  private dismiss(): void { if (this.composing) this.compose(false); this.attendUntil = 0; if (this.tools) { this.tools = false; this.windows.emit('pet.tools', false); this.place(); } }
  /** The window normally refuses the keyboard, so it can never steal typing. It accepts it only while its message box is open. */
  compose(on: boolean): void { if (!this.win || this.win.isDestroyed() || on === this.composing) return; this.composing = on; typing(this.win, on); this.order(); this.attend(); this.wake(); }

  /** Celebrates in its own way for each kind of success. When one kind has several ways, they take turns. */
  cheer(kind: string, seconds = 4): void { this.cheers++; this.behaviour.react('celebrate', seconds, false, `${kind}.${this.cheers % 6}`); this.wake(); }
  private cheers = 0;
  react(mood: PetMood, seconds = 2.5, strong = false): void { this.behaviour.react(mood, seconds, strong); this.wake(); }
  /** It is showing an answer that is still being read, so small talk must not take its place. */
  get telling(): boolean { return this.answer && this.bubble !== null; }
  private answer = false;
  say(text: string, buttons: BubbleButton[] = [], seconds?: number): void {
    if (this.ringing) return; this.answer = seconds === undefined && text.length > 40; this.display(text ? { type: 'say', title: text, ...(buttons.length ? { buttons } : {}) } : null); if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
    // It never goes away under the eyes: not while the pointer rests on it, while someone types an answer to it, or while it is still being said.
    const end = () => { if (this.ringing) return; if (this.over || this.composing || this.busy || (this.answer && this.voice() === 'speaking')) { this.bubbleTimer = setTimeout(end, 2500); return; } this.display(null); };
    this.bubbleTimer = text ? setTimeout(end, Math.max(seconds ?? readingTime(text), buttons.length ? 14 : 0) * 1000) : null;
  }
  /** It was hidden, or away during a film, and goes back there after this one bubble. */ private visit: 'hidden' | 'film' | null = null;
  /** Something they just asked for with the keyboard, so it also comes before a waiting reminder, and while the otter is hidden. */
  present(bubble: Bubble, seconds: number): void {
    const from = this.visit ?? (this.film === 'away' ? 'film' : this.hiddenByUser ? 'hidden' : null); this.show(); this.visit = from; this.answer = false; this.display(bubble); if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
    const end = () => { if (this.over || this.composing) { this.bubbleTimer = setTimeout(end, 2500); return; } if (this.secret === 'told') this.conceal(); else if (this.ringing) this.nextAlert(); else this.display(null); }; this.bubbleTimer = setTimeout(end, seconds * 1000);
  }
  /** Reminders that came while a screen was filled. What they say waits until that is over, or until someone asks for it. */ private secret: 'off' | 'told' | 'waiting' = 'off'; private wasShown = false;
  private get ringing(): boolean { return this.alerts.length > 0 && this.secret !== 'waiting'; }
  private conceal(): void { this.secret = 'waiting'; if (this.film === 'called') this.film = 'off'; this.display(null); this.wake(); }
  /** Shows what the waiting reminders say. */
  reveal(): void { this.secret = 'off'; if (!this.alerts.length) return; this.show(); this.nextAlert(); }
  private watchScreen(): void { const now = this.panes.shown; if (now === this.wasShown) return; this.wasShown = now; if (!now) { if (this.secret !== 'off') this.reveal(); } else if (this.ringing) this.conceal(); }
  /** Reminders stay until answered, one at a time. */
  alert(due: Reminder[]): void { for (const r of due) if (!this.alerts.some((a) => a.id === r.id)) this.alerts.push(r);
    if (!this.panes.shown) { this.secret = 'off'; this.show(); this.nextAlert(); return; }
    this.secret = 'told'; this.wasShown = true; this.show(); this.display({ type: 'say', title: 'You have a reminder', buttons: [{ label: 'Show it', do: 'care', value: 'show' }] }); if (this.bubbleTimer) clearTimeout(this.bubbleTimer); this.bubbleTimer = setTimeout(() => { if (this.secret === 'told') this.conceal(); }, 10_000); this.wake();
  }
  answered(id: number): void { if (!this.alerts.some((a) => a.id === id)) return; this.alerts = this.alerts.filter((a) => a.id !== id); if (this.secret === 'off') this.nextAlert(); else if (!this.alerts.length) { const told = this.secret === 'told'; this.secret = 'off'; if (told) this.display(null); } }
  private nextAlert(): void { const r = this.alerts[0]; this.display(r ? { type: 'reminder', id: r.id, title: r.message, detail: this.alerts.length > 1 ? `and ${this.alerts.length - 1} more` : new Date(r.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) } : null); this.wake(); }
  private display(bubble: Bubble | null): void { const same = !bubble === !this.bubble; this.bubble = bubble; this.windows.emit('pet.bubble', bubble); if (!same) this.place(); if (!bubble && this.visit) { const to = this.visit; this.visit = null; if (to === 'hidden') { if (!this.hiddenByUser) this.toggle(); } else if (this.film === 'called') this.film = 'off'; } }

  private wake(): void { if (this.timer) clearTimeout(this.timer); this.loop(); }
  stop(): void { this.panes.stop(); if (this.timer) clearTimeout(this.timer); if (this.bubbleTimer) clearTimeout(this.bubbleTimer); this.timer = null; this.win = this.toy = null; }

  /** Quibbit's own window is in front. Behind another window nobody sees it, and an otter on top of it would walk on air. */
  private front = false;
  private inFront(panel: BrowserWindow): boolean { const now = BrowserWindow.getFocusedWindow(); return (this.front = panel.isFocused() || (this.front && now !== null && now === this.win)); }
  /** The screen it is on, and the top of Quibbit's own window when there is room to sit there. */
  private area(): Area {
    const b = this.behaviour, work = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y - 20) }).workArea, half = this.sprite / 2, panel = this.windows.panel, a: Area = { left: work.x + half, right: work.x + work.width - half, floor: work.y + work.height, top: work.y + this.sprite, ledge: null, ball: this.ball.x >= work.x && this.ball.x <= work.x + work.width && this.ball.y > work.y && this.ball.y <= work.y + work.height + 1 ? { x: this.ball.x, reach: this.reach } : null, half, ...this.edges(work) };
    if (panel && !panel.isDestroyed() && panel.isVisible() && !panel.isMinimized() && !panel.isMaximized() && !panel.isFullScreen() && this.inFront(panel)) { const p = panel.getBounds(), left = Math.max(a.left, p.x + 30), right = Math.min(a.right, p.x + p.width - 150); if (p.y >= a.top && p.y < a.floor - 120 && right - left > 80) a.ledge = { left, right, y: p.y + 1 }; }
    return a;
  }
  /** Worked out again only when a window moved. */
  private known: { panes: unknown; key: string; found: { ledges: Ledge[]; walls: Wall[] } } = { panes: null, key: '', found: { ledges: [], walls: [] } };
  private edges(work: Electron.Rectangle): { ledges: Ledge[]; walls: Wall[] } {
    const key = `${work.x},${work.y},${work.width},${work.height},${this.sprite}`, own = this.windows.panel, id = own && !own.isDestroyed() ? own.getNativeWindowHandle().readUInt32LE(0) : 0; if (this.known.panes !== this.panes.all || this.known.key !== key) { const found = offFront(edgesOf(this.panes.all, box(work), this.sprite), this.panes.front, this.sprite); /* The top of Quibbit's own window is known more exactly, see area(). */ this.known = { panes: this.panes.all, key, found: { walls: found.walls, ledges: found.ledges.filter((l) => l.id !== String(id)) } }; } return this.known.found;
  }
  /** Out of sight during a film, a game or a presentation. A reminder, a call or a talk brings them back at once. */
  private cinema(): boolean {
    const p = this.panes.front, full = this.panes.full && p !== null && screen.getDisplayNearestPoint({ x: Math.round((p.left + p.right) / 2), y: Math.round((p.top + p.bottom) / 2) }).id === screen.getDisplayNearestPoint({ x: Math.round(this.behaviour.x), y: Math.round(this.behaviour.y - 20) }).id, both = [this.win, this.toy].filter((w): w is BrowserWindow => w !== null && !w.isDestroyed());
    if (full && this.film === 'off' && !this.hiddenByUser && !this.ringing && !this.held && !this.inHand && !this.composing && this.voice() === 'off') { this.film = 'away'; for (const w of both) w.hide(); }
    else if (!full && this.film !== 'off') { const was = this.film; this.film = 'off'; if (was === 'away') this.back(true); } return this.film === 'away';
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
    // Often enough to feel real while it is on another window, seldom otherwise. Hidden, it still has to know whether a reminder may be read out.
    if (!this.locked) { this.panes.look(this.hiddenByUser ? 4000 : this.behaviour.onWindow ? 500 : this.saving ? 4000 : 1200); this.watchScreen(); if (this.cinema()) { this.last = Date.now(); this.timer = setTimeout(this.loop, 1200); return; } }
    const rest = this.locked || (!win.isVisible() && this.sent !== ''); if (rest !== this.resting) { this.resting = rest; this.windows.emit('pet.rest', rest); } if (rest) {
      // The system can forget to say that the screen was unlocked, mostly after sleep. Asked twice, because right after locking it may still say "active".
      if (this.locked) { this.unlocked = ['active', 'idle'].includes(powerMonitor.getSystemIdleState(60)) ? this.unlocked + 1 : 0; if (this.unlocked >= 2) { log('info', 'unlock-missed'); this.back(); return; } }
      this.last = Date.now(); this.timer = setTimeout(this.loop, 3000); return;
    }
    const now = Date.now(), gap = (now - this.last) / 1000, s = this.settings(), h = this.held, c = screen.getCursorScreenPoint(), b = this.behaviour; this.last = now;
    const held: Situation['held'] = h ? carry(h, gap) : null;
    // The window can miss the moment the pointer leaves, so the real position is checked too. Otherwise the buttons could stay open.
    const f = win.getBounds(), over = this.over && c.x >= f.x && c.x < f.x + f.width && c.y >= f.y && c.y < f.y + f.height;
    if (this.tools && !this.composing && !over && now > this.attendUntil && this.voice() === 'off') this.dismiss();
    const hour = new Date(now).getHours(), near = Math.abs(c.x - b.x) < 280 && Math.abs(c.y - (b.y - this.sprite / 2)) < 240 ? c.x : null;
    const idle = powerMonitor.getSystemIdleTime(), mine = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y - 20) }).id, /** On another screen it is in nobody's way. */ here = screen.getDisplayNearestPoint(c).id === mine; this.typing = this.hands.feel(now, c, idle) && !this.composing;
    if (this.put !== null && Math.abs(b.x - this.put) > this.sprite) this.put = null; if (this.putBall !== null && Math.abs(this.ball.x - this.putBall) > this.grip * 2) this.putBall = null;
    const work = this.typing && !this.tools && !over && here ? this.work(c) : null; const { wear, toys } = this.dress(s, now), area = this.area(), /** Pressed but not carried yet: it holds still, so it cannot run out of the hand. */ pressed = h !== null && !held, moving = !pressed && b.tick(Math.min(this.moving || held ? 0.1 : 1, gap) || 0.016, area, { held, alert: this.ringing, voice: this.voice(), busy: this.busy, quiet: s.quiet || this.hushed, roam: s.roam, toys, look: lookNow(s.look, new Date(now)), still: this.bubble !== null || h !== null || this.tools, away: idle > 300, typing: work ? { box: work, placed: this.put !== null } : null, night: hour >= 23 || hour < 6, hour, ...this.mind, ball: this.seen(area, c), pointer: this.behaviour.game.holding ? c.x : near, activity: reducedMotion() ? 'calm' : levelNow(s.activity, new Date(now), this.mind.focused) }); this.onDeed?.(b.mood, b.side, b.thing);
    this.moving = moving; if (moving) this.place(false);
    // The system does not always tell a window that lets clicks through where the pointer is, not even when nothing moves. So it is told here, whenever the pointer is close.
    const inside = c.x >= f.x && c.x < f.x + f.width && c.y >= f.y && c.y < f.y + f.height; if (!h && (inside || this.over)) { const w = win.getBounds(); this.windows.emit('pet.pointer', { x: c.x - w.x, y: c.y - w.y }); }
    const onBall = Math.abs(c.x - this.ball.x) < this.grip && Math.abs(c.y - this.ball.y + this.grip / 2) < this.grip; if (onBall && !this.onBall) this.order(); this.onBall = onBall;
    if (work) this.tidyBall(area, work); else this.ballIn = 0; this.moveBall(gap, area);
    const key = `${b.mood}${b.facing}${b.side}${b.thing}${wear}`; if (key !== this.sent) { this.sent = key; this.place(); this.windows.emit('pet.mood', { mood: b.mood, facing: b.facing, side: b.side, wear, thing: b.thing }); }
    // Slow checks while standing still keep the processor and battery at rest. A hidden otter does not need smooth steps.
    this.timer = setTimeout(this.loop, h || this.inHand ? 33 : moving || this.ball.moving ? (this.saving ? 50 : 33) : inside || onBall ? 60 : this.voice() === 'listening' ? 100 : b.mood === 'sleep' && near === null ? (this.saving ? 900 : 600) : near !== null ? 120 : this.saving ? 600 : 350);
  }
  /** What it wears and has. Worked out after a change in Settings, and once an hour because the season may have changed. */
  private dress(s: Settings, now: number): { wear: string[]; toys: string[] } {
    const hour = Math.floor(now / 3_600_000), o = this.outfit; if (o.of === s && o.hour === hour) return o; const look = lookNow(s.look, new Date(now)), all = look ? chosen(s, look) : [], toy = (id: string) => thing(id)?.kind === 'toy';
    this.outfit = { of: s, hour, wear: look ? clothes(all) : [], toys: all.filter(toy) }; return this.outfit;
  }
  private outfit: { of: Settings | null; hour: number; wear: string[]; toys: string[] } = { of: null, hour: 0, wear: [], toys: [] };
  private onBall = false; private moving = false; private live = false; private stirring = false;
  private room(): Room { const w = screen.getDisplayNearestPoint({ x: Math.round(this.ball.x), y: Math.round(this.ball.y - 5) }).workArea; return { left: w.x, right: w.x + w.width, floor: w.y + w.height, top: w.y }; }
  /** Left behind on another screen, it comes rolling in from that side when it is needed here. */
  private rollIn(): void { const w = screen.getDisplayNearestPoint({ x: Math.round(this.behaviour.x), y: Math.round(this.behaviour.y - 20) }).workArea, right = this.ball.x > w.x + w.width / 2; this.ball.x = right ? w.x + w.width - 1 : w.x + 1; this.ball.y = w.y + w.height; this.ball.toss(right ? -330 : 330, 0); }
  /** Where someone works now, on the screen the otter is on. */
  private work(pointer: { x: number; y: number }): Box { const w = screen.getDisplayNearestPoint(pointer).workArea, f = this.panes.front, on = f && f.right > w.x && f.left < w.x + w.width && f.bottom > w.y && f.top < w.y + w.height ? f : null; return workBox(on, box(w), pointer, this.sprite); }
  /** The ball rolls out of the way as well, just as far as needed. */
  private ballAt = 0; private ballIn = 0;
  private tidyBall(area: Area, work: Box): void {
    const ball = this.ball, size = this.grip; if (!area.ball || ball.moving || this.inHand || this.putBall !== null || this.behaviour.game.holding || this.behaviour.mood === 'ball') return;
    const to = beside(ball.x, ball.y, size, work, area.left, area.right); const at = Date.now(); if (to === null || Math.abs(to - ball.x) <= 8) { this.ballIn = 0; return; } this.ballIn ||= at;
    // As calm as the otter: a moment later, slowly, and then it lies still for a while.
    if (at - this.ballIn > 4000 && at - this.ballAt > 45_000) { this.ballAt = at; this.ballIn = 0; if (reducedMotion()) ball.x = to; else ball.roll(to, 260); }
  }
  private moveBall(gap: number, area: Area): void {
    const t = this.toy, b = this.behaviour, ball = this.ball, live = this.voice() !== 'off'; if (!t || t.isDestroyed()) return; const calm = reducedMotion(); ball.scale = SCALE[this.settings().size];
    // Another program can change the order of windows too, so it is set again each time the ball starts to move.
    const stirs = ball.moving || this.inHand !== null; if (stirs && !this.stirring) this.order(); this.stirring = stirs;
    if (live && !this.live && !calm) ball.hop(); this.live = live; if (!live) this.loud = 0;
    const at = this.inHand ? carry(this.inHand, gap) : null, room = this.room(); this.apart = area.ball || this.inHand || live || b.side !== 'floor' ? 0 : this.apart + gap; if (this.apart > 30) { this.apart = 0; this.rollIn(); }
    // In its paws the ball goes where the otter goes, in front of its tummy.
    const thrown = b.game.thrown(), paws = b.game.holding && !at; if (paws) ball.hold(b.x, b.y - this.sprite * PAWS); else if (thrown) ball.toss(thrown.vx, thrown.vy);
    if (paws) { /* Nothing else moves it now. */ } else if (at) ball.hold(at.x, Math.min(at.y, room.floor)); else if (calm) ball.settle(room);
    else if (!this.inHand) ball.step(ball.moving ? Math.min(gap, 0.1) : 0.016, room, { play: b.mood === 'ball' && b.side === 'floor' ? { x: b.x + b.facing * this.reach, way: b.facing } : null, bump: b.stride ? { x: b.x, speed: b.stride } : null, rest: !this.moving && b.side === 'floor' && Math.abs(b.y - room.floor) < 2 && !WITH_BALL.has(b.mood) ? { x: b.x, room: WITH_THINGS.has(b.mood) ? CLEAR : BESIDE } : null, loud: this.voice() === 'listening' ? this.loud : 0 });
    // Systems have a smallest window, larger than the ball. What counts is that its real lower edge is the floor.
    if (ball.kicks !== this.kicks) { this.kicks = ball.kicks; this.windows.emit('pet.kick', null); }
    const size = this.grip, real = t.getBounds(), wide = Math.max(size, real.width), high = Math.max(size, real.height), bounds = { x: Math.round(ball.x - wide / 2), y: Math.round(ball.y - high), width: size, height: size }, turn = Math.round(ball.angle * 6) / 6, key = `${bounds.x},${bounds.y},${wide},${high},${turn},${live},${ball.scale}`; if (key === this.look) return; this.look = key;
    t.setBounds(bounds);
    // With a display scale such as 125% the system rounds, and the ball would float a little above the floor.
    const now = t.getBounds(), off = Math.round(ball.y) - now.y - now.height; if (off && Math.abs(off) < 3) t.setBounds({ ...bounds, y: bounds.y + off });
    this.windows.emit('ball.look', { live, angle: turn, scale: ball.scale });
  }
  private spot = '';
  /** Moving a see-through window is what costs most, so a step too small to see is not taken. `always` also repairs what the system changed. */
  private place(always = true): void {
    const win = this.win; if (!win || win.isDestroyed()) return; const b = this.behaviour, sprite = this.sprite, middle = b.x - WIDTH / 2, w = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y - 20) }).workArea; let x = middle;
    // At the edge of the screen the window stays inside it and the otter moves within the window, so its words are never cut off.
    if (this.bubble || this.tools) x = Math.max(w.x, Math.min(w.x + w.width - WIDTH, middle));
    // High up there is no room above it, so its words go below.
    const up = b.y - sprite - w.y, below = up < LEAST, room = Math.floor(below ? w.y + w.height - b.y : up), beside = room >= ABOVE ? ABOVE : this.bubble || this.tools ? Math.max(LEAST, room) : LEAST, height = Math.round(sprite) + beside, top = below ? b.y - sprite : b.y - height;
    // The size is repeated each time because fractional display scaling otherwise makes the window creep larger.
    const spot = `${Math.round(x)},${Math.round(top)},${height},${Math.round(middle)},${below},${b.side},${b.flying}`; if (!always && spot === this.spot) return; this.spot = spot;
    win.setBounds({ x: Math.round(x), y: Math.round(top), width: WIDTH, height });
    // The same rounding as for the ball: its feet must stand on the floor, not a dot below it.
    if (!this.moving && !below) { const now = win.getBounds(), off = Math.round(b.y) - now.y - now.height; if (off && Math.abs(off) < 3) win.setBounds({ x: Math.round(x), y: Math.round(top) + off, width: WIDTH, height }); }
    const offset = Math.round(middle) - Math.round(x), key = `${offset}${below}`; if (key !== this.offset) { this.offset = key; this.windows.emit('pet.place', { x: offset, below }); }
    const size = Math.ceil(this.sprite), wide = size + LEAN * SCALE[this.settings().size], headroom = Math.ceil(ABOVE_HEAD * SCALE[this.settings().size]); shape(win, this.bubble || this.tools || b.side === 'top' || b.flying ? [{ x: 0, y: 0, width: WIDTH, height }] : [{ x: Math.max(0, Math.round((WIDTH - wide) / 2)), y: below ? 0 : beside - headroom, width: wide, height: size + (below ? 0 : headroom) }]);
  }
}
