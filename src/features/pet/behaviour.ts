/**
 * The otter's own mind: what it needs, how it feels, and so what it does next.
 * Nothing here is a script. Five needs rise and fall with time and with how it is treated, every possible action is
 * scored against them, and one is picked by weighted chance. Pure logic with an injected random source, so it can be tested.
 * Feelings turn slowly and big moods settle before the next one. Only being touched, spoken to or reminded changes it at once.
 * It can be on all four edges of the screen, and each has its own actions, because down is always down: it climbs, clings and slips on a wall,
 * and at the top it hangs, goes hand over hand and swings. `x` and `y` are always the bottom middle of its box; `side` says what it holds on to.
 * It has weight: it speeds up, slows down, bounces after a fall, and tires while holding on.
 * Priority: being held, falling, a reminder, a tap, conversation, a reaction, then free time.
 */
import { GRAVITY } from '../../shared/body.ts';
import { BallGame, type Seen } from './game.ts';
import type { Feeling, PetMood, Settings, Side, VoiceState } from '../../shared/types.ts';

export interface Ledge { left: number; right: number; y: number }
/** Where the otter's feet may be, in screen points. `ledge` is the top of Quibbit's own window, which it can sit on. */
export interface Area { left: number; right: number; floor: number; top: number; ledge?: Ledge | null; /** Where its ball lies on this screen, and how far in front of itself it plays with it. */ ball?: { x: number; reach: number } | null }
export interface Situation { held: { x: number; y: number } | null; alert: boolean; voice: VoiceState; busy: boolean; quiet: boolean; still: boolean; away: boolean; night: boolean; /** The person is working hard, so it keeps them quiet company. */ focused: boolean; /** Running on battery: fewer big movements. */ battery: boolean; pointer: number | null; activity: Settings['activity']; /** Which edges it may use. */ roam?: Settings['roam']; /** The toys of the look it wears now, by id. */ toys?: string[]; /** Its ball, when the two can play. */ ball?: Seen | null }
export interface Needs { energy: number; boredom: number; loneliness: number; curiosity: number; annoyance: number }

interface Step { mood: PetMood; left: number; target?: number; /** The edge this happens on. The floor when left out. */ side?: Side; /** Lets go of a wall or the top. */ leap?: boolean; /** Going to the ball, wherever that rolls meanwhile. */ fetch?: boolean; /** The toy, for `play`. */ thing?: string }
interface Air { vx: number; vy: number; mood: PetMood; land: PetMood | null; /** It fell from high up. */ hard?: boolean; /** Getting down from the window, so it must not land on it again. */ off?: boolean }
const SPEED: Partial<Record<PetMood, number>> = { walk: 42, run: 190, crawl: 20, slide: 230, climb: 56 };
/** How quickly it gets going and stops, in points per second per second. Sliding has nothing but friction to stop it. */
const EFFORT: Partial<Record<PetMood, number>> = { walk: 170, run: 620, crawl: 90, slide: 115, climb: 260 };
/** A landing gives back this much of the speed. A jump down is slowed by its spread paws. A slow hand puts it on an edge this close. */
const BOUNCE = 0.28, GLIDE = 900, HURRY = 2.6, GENTLE = 260, NEAR = 26;
const LASTS: Partial<Record<PetMood, [number, number]>> = { idle: [8, 20], sit: [14, 40], sleep: [90, 240], yawn: [2, 3], groom: [6, 12], roll: [1.4, 2.6], juggle: [6, 11], eat: [6, 10], dance: [5, 9], swim: [12, 24], swing: [8, 14], curious: [3.5, 7], work: [25, 70], drink: [5, 8], stretch: [4, 6], wave: [2, 3], happy: [1.6, 2.6], love: [2, 3], grumpy: [4, 7], ball: [7, 13], sing: [6, 10], read: [18, 40], cool: [5, 9], bored: [6, 12], peek: [5, 9], hang: [6, 14], sad: [4, 7], /** One story from start to end, see SNOW in otter.ts. */ snow: [22, 22], /** PLAY in otter.ts. */ play: [13, 13] };
const SNOWMAN = 'winter.snowman';
const LIVELY: PetMood[] = ['run', 'jump', 'slide', 'swing', 'climb', 'roll', 'dance', 'juggle', 'ball', 'snow', 'play', 'hold', 'reach'], TRICKS: PetMood[] = ['run', 'crawl', 'climb', 'jump', 'slide', 'swing', 'walk', 'ball', 'snow', 'play'];
/** After these it settles for a moment first, so one mood never snaps into another. */
const BIG = new Set<PetMood>([...LIVELY, 'happy', 'love', 'giggle', 'wave', 'grumpy', 'dizzy', 'celebrate', 'encourage', 'eat', 'swim', 'excited', 'surprised', 'proud', 'hug', 'cool', 'sing']);
const flat = (s: Side) => s === 'floor' || s === 'top';
const between = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

export class Behaviour {
  x = 0; y = 0; facing: 1 | -1 = 1; mood: PetMood = 'idle'; side: Side = 'floor'; readonly needs: Needs = { energy: 0.85, boredom: 0.35, loneliness: 0.2, curiosity: 0.6, annoyance: 0 };
  private air: Air | null = null; private reaction: { mood: PetMood; left: number; strong: boolean } | null = null; private steps: Step[] = [{ mood: 'idle', left: 2 }]; private recent: string[] = []; /** The toy it has now, and the ones it had last. */ private toy: string | null = null; private had: string[] = []; /** Its speed along the edge, and how long it has been holding on. */ private pace = 0; private aloft = 0; private ledge = false; private taps = 0; private calm = 0; /** Doing something on request, which conversation must not interrupt. */ private asked = false; private random: () => number;
  readonly game = new BallGame(); /** Told when it caught the ball. */ onCatch: (() => void) | null = null;
  private felt: Feeling = 'calm'; private turning: { to: Feeling; for: number } | null = null; private easing: { to: PetMood; via: PetMood; left: number } | null = null;
  constructor(random: () => number = Math.random) { this.random = random; this.felt = this.leaning(); }

  /** How it feels. A feeling has to last a while before it shows, as with people. Being annoyed shows sooner, because it has a clear cause. */
  get feeling(): Feeling { return this.felt; }
  private feel(s: number): void { const to = this.leaning(); if (to === this.felt) { this.turning = null; return; } if (this.turning?.to !== to) this.turning = { to, for: 0 }; this.turning.for += s; if (this.turning.for >= (to === 'grumpy' ? 2 : 45)) { this.felt = to; this.turning = null; } }
  private leaning(): Feeling {
    const n = this.needs;
    if (n.annoyance > 0.6) return 'grumpy'; if (n.energy < 0.28) return 'sleepy'; if (n.loneliness > 0.7) return 'lonely'; if (n.boredom > 0.6 && n.energy > 0.45) return 'playful'; if (n.curiosity > 0.75) return 'curious';
    return n.loneliness < 0.25 && n.energy > 0.5 ? 'happy' : 'calm';
  }

  /** A short reaction, such as celebrating a finished to-do. A strong one also shows during a conversation. */
  react(mood: PetMood, seconds: number, strong = false): void { this.reaction = { mood, left: seconds, strong }; }
  /** Company makes it less lonely, whatever form it takes. */
  company(amount = 0.12): void { this.needs.loneliness = between(this.needs.loneliness - amount); }

  /** Each tap in a row gets a stronger answer. How many it enjoys depends on how rested and patient it is. */
  tap(): { mood: PetMood; line: string } {
    const n = this.needs, woke = this.mood === 'sleep', pick = <T>(list: T[]) => list[Math.floor(this.random() * list.length)]!; this.taps++; this.calm = 5; this.company(); this.steps = [];
    const patience = 5 + Math.round(n.energy * 4); if (this.taps > 3) n.annoyance = between(n.annoyance + 0.09);
    let mood: PetMood, line: string;
    if (woke) { mood = 'yawn'; line = pick(['Mmm… five more minutes?', 'Oh! I was dreaming about fish.', 'I’m awake, I’m awake!']); }
    else if (this.taps === 1) { mood = n.loneliness > 0.6 ? 'love' : pick<PetMood>(['wave', 'happy', 'curious']); line = pick(n.loneliness > 0.6 ? ['There you are! I missed you.', 'Yay, you’re back!'] : ['Hi there!', 'Hello, friend!', 'Hm? What’s up?', 'You called?']); }
    else if (this.taps <= 3) { mood = 'giggle'; line = pick(['Hehe, that tickles!', 'Hihi! My tummy!', 'Again, again!']); }
    else if (this.taps <= 5) { mood = pick<PetMood>(['roll', 'dance', 'juggle']); line = pick(['Wheee!', 'Watch this!', 'Look what I can do!']); }
    else if (this.taps <= patience) { mood = 'dizzy'; line = pick(['Whoa… everything is spinning.', 'So many taps…', 'I see little stars!']); }
    else if (this.taps <= patience + 2) { mood = 'grumpy'; line = pick(['Hey! Enough poking.', 'Hmph.', 'I need a little break.']); }
    else { this.taps = 0; this.reaction = null; this.steps = [...this.letGo(), this.flee()]; this.asked = true; n.annoyance = 0.5; return { mood: 'run', line: pick(['Can’t catch me!', 'Bye bye!', 'Catch me if you can!']) }; }
    if (mood === 'roll' || mood === 'dance') n.boredom = between(n.boredom - 0.15);
    this.react(mood, mood === 'grumpy' ? 3 : 2.2, true); return { mood, line };
  }
  /** Stroking it gently, without clicking. */
  stroke(): void { this.company(0.2); this.needs.annoyance = between(this.needs.annoyance - 0.3); this.react(this.mood === 'sleep' ? 'sleep' : 'love', 2.4, true); }
  /** Asked to do something, by voice or text. Tired otters still try. */
  perform(mood: PetMood, area: Area, thing?: string): void { if (thing === SNOWMAN) mood = 'snow'; if (mood === 'play') { if (!thing) return; this.toy = thing; } this.company(); this.reaction = null; if (TRICKS.includes(mood)) { this.steps = this.trick(mood, area); this.asked = true; } else { this.steps = []; this.react(mood, mood === 'sleep' ? 20 : 4, true); } }
  /** Called over: to the ball, where it listens, or to a place. Returns null when it comes, and its words when it would rather not. */
  come(area: Area, to?: number): string | null {
    const x = to ?? area.ball?.x; if (x === undefined || Math.abs(x - this.x) <= (area.ball?.reach ?? 60) * 1.5) return null;
    const no = this.refuses(); if (no) { this.steps = []; this.react(no.mood, 2.4, true); return no.line; }
    this.reaction = null; this.steps = [...this.letGo(), { mood: 'run', left: 12, ...(to === undefined ? { fetch: true } : { target: to }) }]; this.asked = true; return null;
  }
  private calls = 0; private refused = false;
  /** It has a will of its own, more so when poked or tired. Never the first time, and never twice in a row, so it stays a joke and not a fault. */
  private refuses(): { mood: PetMood; line: string } | null {
    const { annoyance: a, energy: e } = this.needs, tired = e < 0.28; if (this.calls++ === 0 || this.refused || this.random() >= 0.15 + a * 0.4 + (tired ? 0.25 : 0)) { this.refused = false; return null; }
    this.refused = true; const pick = (list: string[]) => list[Math.floor(this.random() * list.length)]!;
    if (tired) return { mood: 'yawn', line: pick(['Too sleepy to walk… carry me?', 'Mmm, my feet are asleep. Pick me up?']) }; if (a > 0.4) return { mood: 'grumpy', line: pick(['Hmph. Not after all that poking.', 'No. I’m still a bit cross.']) };
    return { mood: pick(['cool', 'shy']) as PetMood, line: pick(['Nope! You come to me.', 'I like it here. Carry me if you want!', 'Not now, this is my spot.', 'Hehe, no. Come and get me!']) };
  }
  /** Where it stands to have the ball right in front of it, on the side it comes from when there is room. */
  private beside(area: Area): number { const { x, reach } = area.ball!, way = Math.sign(x - this.x) || this.facing, t = x - way * reach; return t < area.left || t > area.right ? x + way * reach : t; }
  /** Let go of in mid-air, with the speed of the hand. Put down gently against an edge, it holds on there. */
  toss(vx: number, vy: number, area?: Area, climbs = false): void {
    this.ledge = false; this.side = 'floor';
    if (area && climbs && Math.hypot(vx, vy) < GENTLE && this.y < area.floor - 60) { const s: Side | null = this.y < area.top + NEAR ? 'top' : this.x < area.left + NEAR ? 'left' : this.x > area.right - NEAR ? 'right' : null; if (s) { this.hold(s, area); return; } }
    this.air = { vx: between(vx, -1400, 1400), vy: between(vy, -1300, 900), mood: 'fall', land: 'happy' };
  }
  private hold(side: Side, area: Area, slip = 0): void { this.air = null; this.side = side; this.y = between(this.y, area.top, area.floor); this.x = between(this.x, area.left, area.right); this.steps = [...(slip ? [{ mood: 'slide' as const, side, target: this.y + slip, left: 6 }] : []), { mood: side === 'top' ? 'hang' : 'idle', side, left: 4 + this.random() * 4 }]; }

  /** Moves time forward. Returns true while the window has to move smoothly. */
  tick(seconds: number, area: Area, now: Situation): boolean {
    this.played = false; const moving = this.advance(seconds, area, now); if (!this.played) this.game.drop(); return moving;
  }
  private played = false; private nudged = 0; /** You held the ball out, so this game is your wish, and goes on until it ends. */ private invited = false; private hush = false; private offered = false;
  /** Holding the ball near it always means "play with me", also in quiet mode, in a focus session or during a trick. Quiet that starts later ends the game. */
  private invite(now: Situation): void {
    const b = now.ball, hush = now.quiet || now.focused; if (b?.held) { this.invited = true; if (this.asked && Math.hypot(b.x - this.x, b.y - this.y) < b.size * 4) { this.asked = false; this.steps = []; } }
    // Let go of just now, the game itself decides whether it runs after the ball.
    else if (!b || (!this.game.on && !this.offered) || (hush && !this.hush)) this.invited = false; this.hush = hush; this.offered = Boolean(b?.held);
  }
  /** Asleep, it notices a ball that is held close to it for a moment, and wakes up to play. */
  private stir(s: number, b: Seen): boolean {
    if (Math.hypot(b.x - this.x, b.y - this.y) > b.size * 3.5) { this.nudged = 0; return false; } if ((this.nudged += s) < 0.6) return false;
    this.nudged = 0; this.steps = []; this.company(); this.needs.energy = Math.max(this.needs.energy, 0.45); this.react('yawn', 1.1); return this.rest('yawn');
  }
  /** Playing ball together. Returns null when there is no ball game now. */
  private together(s: number, area: Area, now: Situation): boolean | null {
    const b = now.ball, g = this.game; if (!b || (now.focused && !this.invited) || this.mood === 'sleep' || (now.still && !this.invited && !g.holding)) return null; const n = this.needs, l = this.ledge && area.ledge ? area.ledge : area;
    if (this.side !== 'floor') { if (!b.held || Math.hypot(b.x - this.x, b.y - this.y) > b.size * 4) return null; this.steps = this.letGo(); return this.act(s, area, now); }
    const m = g.play(s, b, { x: this.x, y: this.y, energy: n.energy, left: l.left, right: l.right, pointer: now.pointer, calm: now.activity === 'calm', random: this.random }); this.played = true; if (!m) return null;
    this.steps = []; this.pace = 0; this.easing = null; this.x = m.x; this.mood = m.mood; if (m.facing) this.facing = m.facing; n.boredom = between(n.boredom - s * 0.03); n.loneliness = between(n.loneliness - s * 0.02); n.energy = between(n.energy - s * (m.moving ? 0.004 : 0.001));
    if (m.caught) this.onCatch?.(); if (m.leap) { this.air = { vx: between((b.x - this.x) * 2, -160, 160), vy: -m.leap, mood: 'reach', land: null }; return true; } return m.moving;
  }
  private advance(seconds: number, area: Area, now: Situation): boolean {
    this.live(seconds, now);
    if (now.held) { if (Math.abs(now.held.x - this.x) > 2) this.facing = now.held.x > this.x ? 1 : -1; this.x = now.held.x; this.y = now.held.y; this.air = null; this.ledge = false; this.side = 'floor'; this.pace = 0; this.steps = []; this.asked = false; this.reaction = null; this.mood = 'drag'; return true; }
    this.x = between(this.x, area.left, area.right);
    if (!this.steps.length && !this.air) this.asked = false; this.invite(now);
    const attention = now.alert || !this.asked && (now.still || now.quiet || now.voice !== 'off' || now.busy), ground = this.ground(area);
    if (this.air) { this.aloft = 0; this.played = this.air.mood === 'reach'; return this.fly(seconds, area, now); }
    if (this.side === 'floor' && (this.y > area.floor || (this.ledge && this.y !== ground))) { this.y = this.ledge ? ground : area.floor; }
    if (this.side === 'floor') {
      if (this.y < ground - 0.5) { this.drop('fall'); return true; }
      if (attention && this.ledge) { this.drop('jump'); return true; }
    } else {
      if (now.roam === 'floor' && !this.asked) { this.steps = this.letGo(); return this.act(seconds, area, now); }
      // A tap or a short message is answered right where it is. For a real conversation, a reminder or a rest it comes down.
      if (now.alert || !this.asked && (now.away || now.quiet || now.voice !== 'off' || now.busy)) { this.steps = this.letGo(); return this.act(seconds, area, now); }
      if (this.side === 'top') this.y = area.top; else { this.x = this.side === 'left' ? area.left : area.right; this.y = between(this.y, area.top, area.floor); }
    }

    if (this.reaction && (this.reaction.left -= seconds) <= 0) this.reaction = null;
    const talk: PetMood | null = now.voice === 'speaking' ? 'talk' : now.voice === 'thinking' || now.busy ? 'think' : now.voice === 'listening' ? 'listen' : null;
    if (now.alert) return this.rest('alert');
    // Before everything it was told to do: "go to sleep" is a strong wish, but a ball held out to it is a newer one.
    if (this.mood === 'sleep' && now.ball?.held) { if (this.stir(seconds, now.ball)) return true; } else this.nudged = 0;
    if (this.reaction?.strong) return this.rest(this.reaction.mood);
    if (this.asked) return this.act(seconds, area, now);
    if (talk) return this.rest(talk); if (this.reaction) return this.rest(this.reaction.mood);
    if (now.away) return this.ease('sleep', seconds);
    const game = now.quiet && !this.invited ? null : this.together(seconds, area, now); if (game !== null) return game;
    if (now.quiet) return this.ease(this.needs.energy < 0.3 ? 'sleep' : 'sit', seconds);
    if (now.still) { this.steps = []; if (this.side === 'top') return this.ease('hang', seconds); return this.ease(now.pointer === null ? 'sit' : 'idle', seconds); }
    if (!this.steps.length) { if (!flat(this.side) && this.y >= area.floor) this.side = 'floor'; this.choose(area, now); }
    return this.act(seconds, area, now);
  }

  /** Needs change slowly on their own, and faster with what it is doing. */
  private live(s: number, now: Situation): void {
    const n = this.needs, lively = LIVELY.includes(this.mood), asleep = this.mood === 'sleep';
    // Holding on is work, so it comes down before it gets worn out.
    this.aloft = this.side === 'floor' ? 0 : this.aloft + s; if (this.side !== 'floor') n.energy = between(n.energy - s * 0.002);
    n.energy = between(n.energy + s * (asleep ? 0.005 : lively ? -0.009 : this.mood === 'walk' ? -0.0015 : now.night ? -0.0006 : 0.0009));
    n.boredom = between(n.boredom + s * (lively ? -0.028 : asleep ? 0 : 0.004)); n.curiosity = between(n.curiosity + s * (['walk', 'curious', 'climb', 'crawl'].includes(this.mood) ? -0.012 : 0.004));
    n.loneliness = between(n.loneliness + s * (now.voice !== 'off' || now.busy || now.held ? -0.03 : now.away ? 0 : 0.0004)); n.annoyance = between(n.annoyance - s * 0.012); this.feel(s);
    if (this.taps && (this.calm -= s) <= 0) this.taps = 0;
  }
  private rest(mood: PetMood): false { this.mood = mood; this.easing = null; return false; }
  /** Changes slowly: it yawns before sleeping and after waking, and calms down before sitting. */
  private ease(to: PetMood, s: number): false {
    if (this.mood === to) { this.easing = null; return false; }
    if (this.easing?.to !== to) { const via: PetMood | null = to === 'sleep' ? (this.mood === 'yawn' ? null : 'yawn') : this.mood === 'sleep' ? 'yawn' : BIG.has(this.mood) ? 'idle' : null; if (!via) return this.rest(to); this.easing = { to, via, left: 2.2 }; }
    if ((this.easing.left -= s) <= 0) return this.rest(to); this.mood = this.easing.via; return false;
  }
  private ground(a: Area): number { const l = a.ledge; if (this.ledge && l && this.x >= l.left && this.x <= l.right) return l.y; this.ledge = false; return a.floor; }
  private drop(mood: PetMood): void { this.steps = []; this.side = 'floor'; this.ledge = false; this.air = { vx: 0, vy: mood === 'jump' ? -260 : 0, mood, land: mood === 'jump' ? null : 'happy', off: mood === 'jump' }; this.mood = mood; }

  private fly(s: number, area: Area, now: Situation): true {
    const a = this.air!, before = this.y; a.vy += GRAVITY * s; if (a.mood === 'jump') a.vy = Math.min(a.vy, GLIDE); a.vx *= Math.exp(-0.35 * s); this.x += a.vx * s; this.y += a.vy * s; this.mood = a.mood; if (Math.abs(a.vx) > 20) this.facing = a.vx > 0 ? 1 : -1;
    if (this.x < area.left || this.x > area.right) {
      // Thrown against a wall, an awake otter sometimes grabs hold, slips a little and looks surprised.
      const may = now.roam !== 'floor' && !now.quiet && !now.alert && !now.away && !now.busy && now.voice === 'off', side: Side = this.x < area.left ? 'left' : 'right';
      if (may && a.mood === 'fall' && Math.abs(a.vx) > 300 && this.y < area.floor - 160 && this.random() < this.needs.energy * 0.6) { this.hold(side, area, 50 + this.random() * 90); this.react('surprised', 1.2); return true; }
      this.x = between(this.x, area.left, area.right); a.vx *= -0.45;
    }
    if (this.y < area.top) { this.y = area.top; a.vy = Math.max(0, a.vy); }
    const l = a.off ? null : area.ledge, onto = l && a.vy > 0 && before <= l.y && this.y >= l.y && this.x >= l.left && this.x <= l.right;
    if (onto || this.y >= area.floor) {
      this.y = onto ? l.y : area.floor; a.hard ||= a.vy > 1500 && a.mood === 'fall';
      if (a.mood === 'fall' && a.vy > 520) { a.vy *= -BOUNCE; a.vx *= 0.6; return true; }
      this.ledge = Boolean(onto); this.air = null; this.pace = 0; if (a.hard) this.react('dizzy', 2.2); else if (a.land) this.react(a.land, 1.2);
    }
    return true;
  }

  /** The step that takes it back to the floor. Nothing when it is already there. */
  private letGo(): Step[] { return this.side === 'floor' ? [] : [{ mood: 'jump', left: 1, side: this.side, leap: true }]; }
  private act(s: number, area: Area, now: Situation): boolean {
    const step = this.steps[0]!, speed = SPEED[step.mood]; step.left -= s;
    if (step.leap) { this.steps.shift(); const from = this.side; this.side = 'floor'; this.pace = 0; if (this.y >= area.floor) return true; this.air = { vx: from === 'top' ? 0 : (from === 'left' ? 1 : -1) * (120 + this.random() * 160), vy: from === 'top' ? 0 : -260, mood: 'jump', land: 'happy' }; this.mood = 'jump'; return true; }
    if (!this.ledge) this.side = step.side ?? 'floor';
    if (step.mood === 'ball' || step.fetch) {
      // The ball is on the floor, so it gets down from the window first.
      if (this.ledge && area.ball) { this.ledge = false; this.pace = 0; this.air = { vx: 0, vy: -260, mood: 'jump', land: null, off: true }; this.mood = 'jump'; return true; }
      if (step.fetch) { if (!area.ball) { this.steps.shift(); return false; } step.target = this.beside(area); }
      else if (area.ball) { const gap = Math.abs(this.beside(area) - this.x); if (gap > area.ball.reach * 0.6) { step.left += s; this.steps.unshift({ mood: gap > 150 ? 'run' : 'walk', left: 12, fetch: true }); return this.act(s, area, now); } this.facing = area.ball.x > this.x ? 1 : -1; }
    }
    if (step.mood === 'jump') { this.steps.shift(); this.pace = 0; const l = area.ledge, up = step.target === undefined ? null : l; const vy = up ? -Math.sqrt(2 * GRAVITY * (this.y - up.y + 46)) : -(520 + this.random() * 260), flight = up ? -vy / GRAVITY + Math.sqrt((2 * 46) / GRAVITY) : (-2 * vy) / GRAVITY; const vx = up ? (step.target! - this.x) / flight : this.facing * (60 + this.random() * 160); this.air = { vx, vy, mood: 'jump', land: null }; this.mood = 'jump'; return true; }
    if (speed && step.target !== undefined) {
      const level = flat(this.side), low = level ? area.left : area.top, high = level ? area.right : area.floor, at = level ? this.x : this.y, target = between(step.target, low, high), gap = target - at, way = Math.sign(gap);
      // It needs a moment to get going, and slows down before it arrives.
      const most = speed * (now.activity === 'calm' ? 0.75 : now.activity === 'playful' ? 1.2 : 1) * (this.asked && step.mood === 'climb' ? HURRY : 1), effort = EFFORT[step.mood] ?? 200; if (way * this.pace < 0) this.pace = 0;
      const going = Math.min(most, Math.abs(this.pace) + effort * s, Math.sqrt(2 * effort * Math.abs(gap)) + 5), move = going * s, done = Math.abs(gap) <= move, to = done ? target : between(at + way * move, low, high); this.mood = step.mood; this.pace = way * going;
      if (level) { if (way) this.facing = way as 1 | -1; this.x = to; } else { this.facing = this.side === 'left' ? 1 : -1; this.y = to; }
      if (done || step.left <= 0) { this.steps.shift(); const next = this.steps[0]; if (next?.target === undefined || next.side !== step.side) this.pace = 0; if (step.fetch && area.ball) this.facing = area.ball.x > this.x ? 1 : -1; } return true;
    }
    if (step.thing) this.toy = step.thing; this.pace = 0; this.mood = step.mood; if (now.pointer !== null && flat(this.side) && ['idle', 'sit', 'curious', 'wave'].includes(step.mood) && Math.abs(now.pointer - this.x) > 30) this.facing = now.pointer > this.x ? 1 : -1;
    if (step.left <= 0) this.steps.shift(); return false;
  }
  /** How fast it runs or slides along the floor, which pushes a ball in its way. Walking, it simply goes past. */
  get stride(): number { return this.side === 'floor' && !this.air && !this.ledge && !this.steps[0]?.fetch && (this.mood === 'run' || this.mood === 'slide') ? this.pace : 0; }
  /** What it plays with right now. */
  get thing(): string | null { return this.mood === 'play' ? this.toy : null; }
  get flying(): boolean { return this.air !== null; }

  /** Scores everything it could do right now, then picks by weighted chance, avoiding what it just did. */
  private choose(area: Area, now: Situation): void {
    if (this.side !== 'floor') { this.steps = this.aloftNext(area, now); return; }
    const { energy: e, boredom: b, loneliness: l, curiosity: c, annoyance: a } = this.needs, tired = 1 - e, play = b * e, sleepy = e < 0.28 || (now.night && e < 0.6), life = { calm: 0.25, normal: 1, playful: 1.7 }[now.activity] * (now.focused ? 0.25 : 1) * (now.battery ? 0.6 : 1);
    const score: [PetMood, number][] = [
      ['work', now.focused && !sleepy ? 1.8 : 0], ['drink', 0.05], ['stretch', 0.06 + tired * 0.1], ['idle', 0.3], ['sit', 0.25 + tired * 0.8], ['sleep', sleepy ? 1.6 : 0], ['yawn', tired * 0.35], ['groom', 0.3 * (1 - b)], ['eat', 0.14 + tired * 0.15], ['swim', 0.12 + b * 0.15], ['walk', 0.35 + c * 0.6], ['crawl', 0.14 + c * 0.2 + tired * 0.15],
      ['curious', c * 0.4 + (now.pointer !== null ? 0.4 : 0)], ['wave', l * 0.3], ['love', now.pointer !== null && l > 0.5 ? 0.5 : 0], ['grumpy', a > 0.5 ? 1 : 0],
      ['run', play * 1.1 * life], ['jump', (play * 0.9 + (area.ledge ? c * 0.7 : 0)) * life], ['slide', play * 0.8 * life], ['roll', play * 0.7 * life], ['juggle', play * 0.7 * life], ['dance', play * 0.6 * life], ['ball', area.ball ? play * 0.9 * life : 0], ['hold', now.ball && now.pointer !== null && now.activity !== 'calm' ? (play * 0.7 + l * 0.5) * life : 0], ['sing', play * 0.35 * life], ['cool', play * 0.3 * life], ['read', 0.16 * (1 - b)], ['bored', b > 0.6 ? tired * 0.7 : 0], ['sad', l > 0.85 && !now.focused ? 0.25 : 0],
      ['snow', now.toys?.includes(SNOWMAN) ? (0.04 + play * 0.4) * life : 0], ['play', now.toys?.some((t) => t !== SNOWMAN) ? (0.12 + play * 1.1) * life : 0],
      ['climb', now.roam === 'floor' ? 0 : (0.12 + c * 0.9) * e * life * (now.battery ? 0.3 : 1)],
    ];
    const mood = this.pick(score), from = this.mood, r = this.random, settle: Step[] = [];
    if (from === 'sleep' && mood !== 'sleep') settle.push({ mood: 'yawn', left: 2.2 }, { mood: 'stretch', left: 2.5 }); else if (BIG.has(from)) settle.push({ mood: 'idle', left: 4 + r() * 6 });
    // It takes another toy than the last few times, as long as it has more of them.
    // It gets its ball and throws it to you. If you throw it back, that is a game.
    if (mood === 'hold') { this.game.want(); this.steps = [{ mood: 'curious', left: 0.4 }]; return; }
    if (mood === 'play') { const all = now.toys!.filter((t) => t !== SNOWMAN), fresh = all.filter((t) => !this.had.includes(t)), from = fresh.length ? fresh : all; this.toy = from[Math.floor(r() * from.length)]!; this.had = [this.toy, ...this.had].slice(0, 4); }
    if (mood === 'sleep' && from !== 'sleep') settle.push({ mood: 'yawn', left: 2.4 }, { mood: 'sit', left: 2 + r() * 2 });
    this.steps = [...settle, ...this.moves(mood, area)];
  }

  /** Weighted chance, avoiding what it just did. */
  private pick<T extends string>(score: [T, number][]): T {
    const weighed = score.map(([m, v]) => [m, Math.max(0, v) * (this.recent.includes(m) ? 0.15 : 1)] as const); let n = this.random() * weighed.reduce((sum, [, v]) => sum + v, 0), found = score[0]![0];
    for (const [m, v] of weighed) if ((n -= v) < 0) { found = m; break; } this.recent = [found, ...this.recent].slice(0, 3); return found;
  }
  /** What it does next while holding on. Needs decide here too, and the longer it hangs there, the more it wants to come down. */
  private aloftNext(area: Area, now: Situation): Step[] {
    const { energy: e, boredom: b, curiosity: c, loneliness: l } = this.needs, r = this.random, side = this.side, top = side === 'top', tall = area.floor - area.top, wide = area.right - area.left, play = b * e, late = Math.min(2, this.aloft / 90) + (e < 0.35 ? 1 : 0) + (now.night ? 0.3 : 0), life = { calm: 0.5, normal: 1, playful: 1.5 }[now.activity] * (now.focused ? 0.4 : 1);
    const stay = (mood: PetMood): Step => { const [low, high] = LASTS[mood] ?? [4, 8]; return { mood, side, left: Math.min(14, low + r() * (high - low)) }; }, up = (y: number, s: Side = side, mood: PetMood = 'climb'): Step => ({ mood, side: s, target: y, left: 300 }), along = (x: number): Step => ({ mood: 'climb', side: 'top', target: x, left: 300 });
    if (top) {
      const edge: Side = this.x - area.left < area.right - this.x ? 'left' : 'right', far = (0.12 + r() * 0.4) * wide, t = this.x + far > area.right || (this.x - far >= area.left && r() < 0.5) ? this.x - far : this.x + far;
      switch (this.pick([['top:hang', 0.35 + (1 - e) * 0.3], ['top:along', (0.4 + c * 0.7) * life], ['top:swing', (0.35 + play * 1.3) * life], ['top:peek', c * 0.35], ['top:look', c * 0.4], ['top:wave', l * 0.3 + (now.pointer !== null ? 0.3 : 0)], ['top:down', 0.1 + late * 0.5], ['top:drop', 0.05 + play * 0.2 * life + late * 0.5]])) {
        case 'top:along': return [along(t)]; case 'top:swing': return this.vine(area); case 'top:peek': return [stay('peek')]; case 'top:look': return [stay('curious')]; case 'top:wave': return [stay('wave'), stay('hang')];
        case 'top:down': return [along(edge === 'left' ? area.left : area.right), up(area.top + tall * (0.3 + r() * 0.7), edge)]; case 'top:drop': return this.letGo(); default: return [stay('hang')];
      }
    }
    const down = this.y - area.top, low = area.floor - this.y;
    switch (this.pick([['wall:rest', 0.35], ['wall:up', down > 40 ? (0.35 + c * 0.6) * e * life : 0], ['wall:over', (0.3 + c * 0.8) * e * life], ['wall:down', 0.15 + late * 0.8], ['wall:slip', low > 90 ? 0.06 + play * 0.8 * life : 0], ['wall:look', c * 0.5], ['wall:peek', c * 0.35 + b * 0.15], ['wall:wave', l * 0.3 + (now.pointer !== null ? 0.3 : 0)], ['wall:leap', 0.06 + play * 0.4 * life + late * 0.3]])) {
      case 'wall:up': return [up(this.y - down * (0.3 + r() * 0.7))]; case 'wall:over': return [up(area.top), along(side === 'left' ? area.left + wide * (0.12 + r() * 0.4) : area.right - wide * (0.12 + r() * 0.4))]; case 'wall:down': return [up(area.floor)];
      case 'wall:slip': return [up(this.y + Math.min(low, 80 + r() * 240), side, 'slide'), stay('idle')]; case 'wall:look': return [stay('curious')]; case 'wall:peek': return [stay('peek')]; case 'wall:wave': return [stay('wave')]; case 'wall:leap': return this.letGo(); default: return [stay('idle')];
    }
  }
  /** A vine needs something to hang from, so it swings only from the top, with room on both sides. */
  private vine(area: Area): Step[] { const room = Math.min(190, (area.right - area.left) / 2), x = between(this.x, area.left + room, area.right - room), [low, high] = LASTS.swing!; return [...(Math.abs(x - this.x) > 4 ? [{ mood: 'climb' as const, side: 'top' as const, target: x, left: 300 }] : []), { mood: 'swing', side: 'top', left: low + this.random() * (high - low) }, { mood: 'hang', side: 'top', left: 3 }]; }
  /** Asked for a trick. If this side allows it, it happens right here. Otherwise it goes to where it makes sense. */
  private trick(mood: PetMood, area: Area): Step[] {
    const side = this.side, wall = side === 'left' || side === 'right', r = this.random, near: Side = this.x - area.left < area.right - this.x ? 'left' : 'right', edge = near === 'left' ? area.left : area.right;
    const climb = (): Step[] => [...(side === 'floor' && !this.ledge ? this.moves('climb', area) : side === 'floor' ? [{ mood: 'run' as const, target: edge, left: 30 }] : []), { mood: 'climb', side: wall ? side : near, target: area.top, left: 300 }];
    if (mood === 'climb') return side === 'top' ? [{ mood: 'climb', side, target: area.left + (area.right - area.left) * (0.2 + r() * 0.6), left: 300 }] : [...climb(), { mood: 'hang', side: 'top', left: 6 }];
    if (mood === 'swing') { if (side === 'top') return this.vine(area); const room = Math.min(190, (area.right - area.left) / 2), from = wall ? side : near; return [...climb(), { mood: 'climb', side: 'top', target: from === 'left' ? area.left + room : area.right - room, left: 300 }, { mood: 'swing', side: 'top', left: 11 }, { mood: 'hang', side: 'top', left: 3 }]; }
    if (mood === 'slide' && wall && this.y < area.floor - 60) return [{ mood: 'slide', side, target: area.floor, left: 30 }];
    return [...this.letGo(), ...this.moves(mood, area)];
  }

  /** Turns a wish into real movement in the space there is. */
  private moves(mood: PetMood, area: Area): Step[] {
    const l = this.ledge && area.ledge ? area.ledge : area, r = this.random, go = (m: PetMood, target: number): Step => ({ mood: m, target: between(target, l.left, l.right), left: 30 });
    const away = (low: number, high: number) => { const far = low + r() * (high - low), way = r() < 0.5 ? -1 : 1, t = this.x + way * far; return t < l.left || t > l.right ? this.x - way * far : t; };
    if (mood === 'walk') return [go('walk', away(80, 420))]; if (mood === 'crawl') return [go('crawl', away(40, 160))]; if (mood === 'run') return [go('run', away(250, 900)), ...(r() < 0.4 ? [go('run', away(200, 600))] : [])];
    if (mood === 'slide') { const t = away(260, 480), start = this.x + (t - this.x) * 0.4; return [go('run', start), go('slide', t)]; }
    if (mood === 'jump') { const g = area.ledge; if (g && !this.ledge && this.y - g.y < 1200 && r() < 0.6) { const t = g.left + 30 + r() * Math.max(0, g.right - g.left - 60); return [go('run', between(t + (r() < 0.5 ? -90 : 90), area.left, area.right)), { mood: 'jump', left: 1, target: t }]; } return [{ mood: 'jump', left: 1 }]; }
    if (mood === 'climb' && !this.ledge) { const right = this.x - area.left > area.right - this.x, edge = right ? area.right : area.left; return [go(Math.abs(edge - this.x) > 300 ? 'run' : 'walk', edge), { mood: 'climb', side: right ? 'right' : 'left', target: area.floor - (area.floor - area.top) * (0.25 + r() * 0.75), left: 300 }]; }
    if (mood === 'play') return [{ mood, left: LASTS.play![0], ...(this.toy ? { thing: this.toy } : {}) }];
    const [low, high] = LASTS[mood] ?? [3, 6]; return [{ mood: mood === 'climb' ? 'idle' : mood, left: low + r() * (high - low) }];
  }
  private flee(): Step { return { mood: 'run', left: 4, target: this.x + (this.random() < 0.5 ? -1 : 1) * 700 }; }
}
