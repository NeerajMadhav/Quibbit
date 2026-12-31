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
import { beside, type Box, type Ledge, type Wall } from './edges.ts';
import { one } from '../../shared/words.ts';
import { LEVELS, type Level } from './levels.ts';
import type { Feeling, Look, PetMood, Settings, Side, VoiceState } from '../../shared/types.ts';

/** Where the otter's feet may be, in screen points. `ledge` is the top of Quibbit's own window, which it can sit on. */
export interface Area { left: number; right: number; floor: number; top: number; ledge?: Ledge | null; /** Tops and sides of the other windows. */ ledges?: Ledge[]; walls?: Wall[]; /** Half its size. */ half?: number; /** The window side it holds on to now, and whether that reaches the top of the screen. */ wall?: Wall; sky?: boolean; /** Where its ball lies on this screen, and how far in front of itself it plays with it. */ ball?: { x: number; reach: number } | null }
export interface Situation { held: { x: number; y: number } | null; alert: boolean; voice: VoiceState; busy: boolean; quiet: boolean; still: boolean; away: boolean; night: boolean; /** The person is working hard, so it keeps them quiet company. */ focused: boolean; /** The hour on the clock, for meals, mornings and film evenings. */ hour?: number; /** Running on battery: fewer big movements. */ battery: boolean; pointer: number | null; activity: Level; /** Which edges it may use. */ roam?: Settings['roam']; /** The toys of the look it wears now, by id. */ toys?: string[]; look?: Look | null; /** Its ball, when the two can play. */ ball?: Seen | null; /** Someone is typing, and works in this part of the screen. `placed`: they put the otter where it is, so it stays. */ typing?: { box: Box; placed: boolean } | null }
export interface Needs { energy: number; boredom: number; loneliness: number; curiosity: number; annoyance: number }

interface Step { mood: PetMood; left: number; target?: number; /** The edge this happens on. The floor when left out. */ side?: Side; /** Lets go of a wall or the top. */ leap?: boolean; /** Going to the ball, wherever that rolls meanwhile. */ fetch?: boolean; /** The toy, for `play`. */ thing?: string; /** Getting out of the way of someone who types. */ aside?: boolean; /** The window side it climbs. */ wall?: string; /** Where a jump comes down: on top of a window, or holding on to the side `wall`. */ to?: { x: number; y: number } }
interface Air { vx: number; vy: number; mood: PetMood; land: PetMood | null; /** It fell from high up. */ hard?: boolean; /** Getting down from the window, so it must not land on it again. */ off?: boolean; /** Where this jump should end, and the side it grabs there. */ to?: { x: number; y: number }; grab?: string }
const SPEED: Partial<Record<PetMood, number>> = { walk: 42, run: 190, crawl: 20, slide: 230, climb: 56 };
/** How quickly it gets going and stops, in points per second per second. Sliding has nothing but friction to stop it. */
const EFFORT: Partial<Record<PetMood, number>> = { walk: 170, run: 620, crawl: 90, slide: 115, climb: 260 };
/** A landing gives back this much of the speed. A jump down is slowed by its spread paws. A slow hand puts it on an edge this close. */
const BOUNCE = 0.28, GLIDE = 900, HURRY = 2.6, GENTLE = 260, NEAR = 26;
const LASTS: Partial<Record<PetMood, [number, number]>> = { idle: [8, 20], sit: [20, 60], sleep: [90, 240], yawn: [2, 3], groom: [6, 12], roll: [1.4, 2.6], juggle: [6, 11], eat: [6, 10], dance: [5, 9], swim: [12, 24], swing: [8, 14], curious: [3.5, 7], work: [80, 200], drink: [5, 8], stretch: [4, 6], wave: [2, 3], happy: [1.6, 2.6], love: [2, 3], grumpy: [4, 7], ball: [7, 13], sing: [6, 10], read: [70, 200], cool: [5, 9], bored: [6, 12], peek: [5, 9], hang: [6, 14], sad: [4, 7], /** One story from start to end, see SNOW in otter.ts. */ snow: [22, 22], season: [6, 11], watch: [90, 240], music: [60, 150], phone: [20, 45], write: [50, 130], game: [45, 110], /** PLAY in otter.ts. */ play: [13, 13] };
const SNOWMAN = 'winter.snowman';
/** Things that take a while. Interrupted, it picks them up again, as you would with a book. */
const PASTIMES = new Set<PetMood>(['read', 'work', 'watch', 'music', 'write', 'game']), BACK = 90;
const LIVELY: PetMood[] = ['run', 'jump', 'slide', 'swing', 'climb', 'roll', 'dance', 'juggle', 'ball', 'snow', 'play', 'hold', 'reach'], TRICKS: PetMood[] = ['run', 'crawl', 'climb', 'jump', 'slide', 'swing', 'walk', 'ball', 'snow', 'play'];
/** Said only to someone it knows well. */
const CLOSE = ['My favourite human!', 'I was just thinking of you.', 'Everything is better with you here.', 'Hey you! Ready for anything.'];
/** What it says when you tap it in the middle of something. */
const ABOUT_NOW: Partial<Record<PetMood, string[]>> = { groom: ['One moment, my fur!', 'Do I look tidy?'], read: ['Shh, it’s getting exciting. What is it?', 'I lost my page! Hello anyway.'], walk: ['I was on my way to you!', 'Walk with me?'], run: ['Can’t stop, too fast! Okay, stopped.'], climb: ['Look how high I am!'], hang: ['Everything is upside down. Hi!'], eat: ['Mmf… want some fish?'], swim: ['Splash! Come in, the water is nice.'], work: ['Busy, busy. What do you need?'], dance: ['Dance with me!'], ball: ['Pass it here!'], sing: ['Did you like my song?'], watch: ['Shh, best scene! Popcorn?', 'Don’t tell me the ending!'], music: ['Oh! I didn’t hear you. What’s up?', 'This song is so good.'], phone: ['Just one more otter video…', 'Oh, hi! I was only checking the time.'], write: ['Dear diary… oh, hello!', 'I’m writing about you. Nice things!'], game: ['Wait, wait… almost… okay, hi!', 'Level three! Did you see that?'] };
/** Quiet moments. How long they last depends on how active it should be. */
const RESTING = new Set<PetMood>(['idle', 'sit', 'groom', 'read', 'curious', 'bored', 'work', 'yawn', 'watch', 'music', 'phone', 'write', 'game']);
/** After these it settles for a moment first, so one mood never snaps into another. */
const BIG = new Set<PetMood>([...LIVELY, 'happy', 'love', 'giggle', 'wave', 'grumpy', 'dizzy', 'celebrate', 'encourage', 'eat', 'swim', 'excited', 'surprised', 'proud', 'hug', 'cool', 'sing']);
/** What it does beside someone who types: small things that keep still. */
/** Seconds it must be in the way before it gets up, and seconds it stays after that whatever happens. */
const NOTICE = 3, CALM = 45;
/** Seconds between two trips over the windows, so they stay something special. */
const TRIPS = 90;
const COMPANY: PetMood[] = ['work', 'write', 'sit', 'read', 'music', 'idle'], STILL = new Set<PetMood>([...COMPANY, 'sleep', 'yawn', 'groom', 'curious']);
const flat = (s: Side) => s === 'floor' || s === 'top';
const between = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

export class Behaviour {
  x = 0; y = 0; facing: 1 | -1 = 1; mood: PetMood = 'idle'; side: Side = 'floor'; readonly needs: Needs = { energy: 0.85, boredom: 0.35, loneliness: 0.2, curiosity: 0.6, annoyance: 0 };
  private air: Air | null = null; private reaction: { mood: PetMood; left: number; strong: boolean; how: string | null } | null = null; private steps: Step[] = [{ mood: 'idle', left: 2 }]; private recent: string[] = []; /** The toy it has now, and the ones it had last. */ private toy: string | null = null; private had: string[] = []; /** Its speed along the edge, and how long it has been holding on. */ private pace = 0; private aloft = 0; private ledge = false; /** Which window it stands on, and which side of one it holds. */ private perch: string | null = null; private wall: string | null = null; private taps = 0; private calm = 0; /** Doing something on request, which conversation must not interrupt. */ private asked = false; private random: () => number;
  readonly game = new BallGame(); /** Told when it caught the ball. */ onCatch: (() => void) | null = null;
  private pastime: { mood: PetMood; left: number; ago: number } | null = null;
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
  react(mood: PetMood, seconds: number, strong = false, how: string | null = null): void { this.reaction = { mood, left: seconds, strong, how }; }
  /** What it likes more because this person likes it, and how close they are. Set by the core from features/growth/bond.ts. */
  favour: Record<string, number> = {}; bond = 0;
  /** Company makes it less lonely, whatever form it takes. */
  company(amount = 0.12): void { this.needs.loneliness = between(this.needs.loneliness - amount); }

  /** Each tap in a row gets a stronger answer. How many it enjoys depends on how rested and patient it is. */
  tap(): { mood: PetMood; line: string } {
    const n = this.needs, woke = this.mood === 'sleep', pick = <T>(list: T[]) => list[Math.floor(this.random() * list.length)]!, tell = (list: string[]) => one(list, Math.floor(this.random() * list.length)); this.taps++; this.calm = 5; this.company(); this.steps = [];
    const patience = 5 + Math.round(n.energy * 4); if (this.taps > 3) n.annoyance = between(n.annoyance + 0.09);
    let mood: PetMood, line: string;
    if (woke) { mood = 'yawn'; line = tell(['Mmm… five more minutes?', 'Oh! I was dreaming about fish.', 'I’m awake, I’m awake!', 'Huh? Is it breakfast?', 'I was only resting my eyes.', 'Yaaawn… hello you.']); }
    else if (this.taps === 1) { mood = n.loneliness > 0.6 ? 'love' : pick<PetMood>(['wave', 'happy', 'curious']); line = tell(n.loneliness > 0.6 ? ['There you are! I missed you.', 'Yay, you’re back!', 'I kept looking for you!', 'Finally! Tell me everything.'] : [...ABOUT_NOW[this.mood] ?? [], ...(n.energy < 0.35 ? ['Bit sleepy, but hi.', 'Hello… yawn… hello!'] : n.boredom > 0.6 ? ['Perfect timing, I was bored!', 'Ooh, are we doing something?'] : []), ...(this.bond >= 1 ? CLOSE : []), 'Hello, friend!', 'Hm? What’s up?', 'You called?', 'Oh, it’s you! Good.', 'What are we up to?', 'I’m listening!', 'Need a paw?']); }
    else if (this.taps <= 3) { mood = 'giggle'; line = tell(['Hehe, that tickles!', 'Hihi! My tummy!', 'Again, again!', 'Ticklish! Ticklish!', 'Hihihi, stop! No, don’t stop!']); }
    else if (this.taps <= 5) { mood = pick<PetMood>(['roll', 'dance', 'juggle']); line = tell(['Wheee!', 'Watch this!', 'Look what I can do!', 'Ta-daaa!', 'Are you watching?']); }
    else if (this.taps <= patience) { mood = 'dizzy'; line = tell(['Whoa… everything is spinning.', 'So many taps…', 'I see little stars!', 'Which one of you is real?']); }
    else if (this.taps <= patience + 2) { mood = 'grumpy'; line = tell(['Hey! Enough poking.', 'Hmph.', 'I need a little break.', 'My fur is all messy now.']); }
    else { this.taps = 0; this.reaction = null; this.steps = [...this.letGo(), this.flee()]; this.asked = true; n.annoyance = 0.5; return { mood: 'run', line: tell(['Can’t catch me!', 'Bye bye!', 'Catch me if you can!', 'Too slow!']) }; }
    if (mood === 'roll' || mood === 'dance') n.boredom = between(n.boredom - 0.15);
    this.react(mood, mood === 'grumpy' ? 3 : 2.2, true); return { mood, line };
  }
  /** Stroking it gently, without clicking. */
  stroke(): void { this.company(0.2); this.needs.annoyance = between(this.needs.annoyance - 0.3); this.react(this.mood === 'sleep' ? 'sleep' : 'love', 2.4, true); }
  /** Asked to do something, by voice or text. Tired otters still try. */
  perform(mood: PetMood, area: Area, thing?: string): void { if (thing === SNOWMAN) mood = 'snow'; if (mood === 'play') { if (!thing) return; this.toy = thing; } this.company(); this.reaction = null; if (TRICKS.includes(mood)) { this.steps = this.trick(mood, this.wall === null ? this.here(area) ?? area : area); this.asked = true; } else { this.steps = []; this.react(mood, mood === 'sleep' ? 20 : 4, true); } }
  /** Called over: to the ball, where it listens, or to a place. Returns null when it comes, and its words when it would rather not. */
  come(area: Area, to?: number): string | null {
    const x = to ?? area.ball?.x; if (x === undefined || Math.abs(x - this.x) <= (area.ball?.reach ?? 60) * 1.5) return null;
    const no = this.refuses(); if (no) { this.steps = []; this.react(no.mood, 2.4, true); return no.line; }
    this.reaction = null; this.steps = [...this.letGo(), { mood: 'run', left: 12, ...(to === undefined ? { fetch: true } : { target: to }) }]; this.asked = true; return null;
  }
  private calls = 0; private refused = false; private roam: Settings['roam'] = 'all';
  /** It has a will of its own, more so when poked or tired. Never the first time, and never twice in a row, so it stays a joke and not a fault. */
  private refuses(): { mood: PetMood; line: string } | null {
    const { annoyance: a, energy: e } = this.needs, tired = e < 0.28; if (this.calls++ === 0 || this.refused || this.random() >= 0.15 + a * 0.4 + (tired ? 0.25 : 0)) { this.refused = false; return null; }
    this.refused = true; const pick = (list: string[]) => one(list, Math.floor(this.random() * list.length));
    if (tired) return { mood: 'yawn', line: pick(['Too sleepy to walk… carry me?', 'Mmm, my feet are asleep. Pick me up?']) }; if (a > 0.4) return { mood: 'grumpy', line: pick(['Hmph. Not after all that poking.', 'No. I’m still a bit cross.']) };
    return { mood: pick(['cool', 'shy']) as PetMood, line: pick(['Nope! You come to me.', 'I like it here. Carry me if you want!', 'Not now, this is my spot.', 'Hehe, no. Come and get me!']) };
  }
  /** Where it stands to have the ball right in front of it, on the side it comes from when there is room. */
  private beside(area: Area): number { const { x, reach } = area.ball!, way = Math.sign(x - this.x) || this.facing, t = x - way * reach; return t < area.left || t > area.right ? x + way * reach : t; }
  /** Let go of in mid-air, with the speed of the hand. Put down gently against an edge, it holds on there. */
  toss(vx: number, vy: number, area?: Area, climbs = false, top = climbs): void {
    this.ledge = false; this.side = 'floor';
    if (area && climbs && Math.hypot(vx, vy) < GENTLE && this.y < area.floor - 60) { const w = area.walls?.find((x) => Math.abs(x.at - this.x) < NEAR && this.y > x.top + 2 * (area.half ?? 0) && this.y < x.bottom); if (w) { this.hold(w.side, area); this.wall = w.id; this.steps[0]!.wall = w.id; this.x = w.at; return; } const s: Side | null = top && this.y < area.top + NEAR ? 'top' : this.x < area.left + NEAR ? 'left' : this.x > area.right - NEAR ? 'right' : null; if (s) { this.hold(s, area); return; } }
    this.air = { vx: between(vx, -1400, 1400), vy: between(vy, -1300, 900), mood: 'fall', land: 'happy' };
  }
  private hold(side: Side, area: Area, slip = 0): void { this.air = null; this.side = side; this.y = between(this.y, area.top, area.floor); this.x = between(this.x, area.left, area.right); this.steps = [...(slip ? [{ mood: 'slide' as const, side, target: this.y + slip, left: 6 }] : []), { mood: side === 'top' ? 'hang' : 'idle', side, left: 4 + this.random() * 4 }]; }

  /** Moves time forward. Returns true while the window has to move smoothly. */
  tick(seconds: number, area: Area, now: Situation): boolean {
    this.roam = now.roam ?? 'all'; this.played = false; const moving = this.advance(seconds, area, now); if (!this.played) this.game.drop(); return moving;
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
    const m = g.play(s, b, { x: this.x, y: this.y, energy: n.energy, left: l.left, right: l.right, pointer: now.pointer, calm: LEVELS[now.activity].gentle, random: this.random }); this.played = true; if (!m) return null;
    this.steps = []; this.pace = 0; this.easing = null; this.x = m.x; this.mood = m.mood; if (m.facing) this.facing = m.facing; n.boredom = between(n.boredom - s * 0.03); n.loneliness = between(n.loneliness - s * 0.02); n.energy = between(n.energy - s * (m.moving ? 0.004 : 0.001));
    if (m.caught) this.onCatch?.(); if (m.leap) { this.air = { vx: between((b.x - this.x) * 2, -160, 160), vy: -m.leap, mood: 'reach', land: null }; return true; } return m.moving;
  }
  /** The world as it is where it holds on: a window side is a wall of its own, with its own height. Null when that window is gone, moved or covered. */
  private here(area: Area): Area | null {
    const all = [...(area.ledge ? [area.ledge] : []), ...(area.ledges ?? [])]; if (!this.ledge) this.perch = null; if (flat(this.side)) this.wall = null;
    // Its own window carries it along. From another one that was pulled away it falls, as anybody would.
    if (this.ledge) { const l = all.find((x) => (x.id ?? null) === this.perch) ?? null; area = { ...area, ledge: l && (l.id === undefined || Math.abs(l.y - this.y) < 40) ? l : null, ledges: area.ledges ?? [] }; }
    if (this.wall === null) return area; const w = area.walls?.find((x) => x.id === this.wall); if (!w || Math.abs(w.at - this.x) > 40 || this.y - (area.half ?? 0) < w.top || this.y > w.bottom + 40) return null;
    return { ...area, [w.side]: w.at, top: Math.max(area.top, w.top + 2 * (area.half ?? 0)), floor: Math.min(area.floor, w.bottom), wall: w, sky: w.top + 2 * (area.half ?? 0) <= area.top + 3 };
  }
  private advance(seconds: number, whole: Area, now: Situation): boolean {
    let area = this.here(whole)!; if (!area) { area = whole; this.wall = null; if (!now.held) { this.side = 'floor'; this.asked = false; if (this.y < whole.floor - 1) { this.drop('fall'); return true; } } }
    this.live(seconds, now); this.look = now.look ?? null;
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
      if ((now.roam === 'floor' || (now.roam === 'sides' && this.side === 'top')) && !this.asked) { this.steps = this.letGo(); return this.act(seconds, area, now); }
      // A tap or a short message is answered right where it is. For a real conversation, a reminder or a rest it comes down.
      if (now.alert || !this.asked && (now.away || now.quiet || now.voice !== 'off' || now.busy)) { this.steps = this.letGo(); return this.act(seconds, area, now); }
      if (this.side === 'top') this.y = area.top; else { this.x = this.side === 'left' ? area.left : area.right; this.y = between(this.y, area.top, area.floor); }
    }

    if (this.reaction && (this.reaction.left -= seconds) <= 0) this.reaction = null;
    const talk: PetMood | null = now.voice === 'speaking' ? 'talk' : now.voice === 'thinking' || now.busy ? 'think' : now.voice === 'listening' ? 'listen' : null;
    // A reminder rings from beside the work too, because it stays until it is answered and must not cover what is being written.
    if (!this.asked && !this.reaction?.strong) { const tucked = this.aside(seconds, area, now, whole); if (tucked !== null) return tucked; }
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

  /** While someone types it steps just beside their work, not on it, and keeps them quiet company there. Returns null when it need not do anything about it. */
  private inWay = 0; private stayed = CALM; private rested = TRIPS; private focused = false;
  private aside(s: number, area: Area, now: Situation, whole: Area): boolean | null {
    this.stayed += s; const t = now.typing; if (!t) { this.inWay = 0; return null; } const size = 2 * (area.half ?? 0), clear = (x: number) => beside(x, this.y, size, t.box, whole.left, whole.right), going = this.steps.find((x) => x.aside)?.target;
    if (!t.placed) {
      if (going !== undefined && clear(going) === null && Math.abs(going - this.x) > 3) return this.act(s, area, now);
      // One calm walk, and then it stays. It does not react to every movement, or it would run from side to side and draw the eye.
      const to = clear(this.x), far = to === null ? 0 : Math.abs(to - this.x); this.inWay = to !== null && far > 30 ? this.inWay + s : 0;
      if (to !== null && this.inWay >= NOTICE && this.stayed >= CALM) {
        this.stayed = 0; this.inWay = 0;
        if (this.ledge) { this.drop('jump'); return true; } if (!flat(this.side)) { this.steps = this.letGo(); return this.act(s, area, now); }
        this.steps = [{ mood: this.mood === 'sleep' ? 'yawn' : 'curious', left: this.mood === 'sleep' ? 2 : 1.4 }, { mood: this.side === 'top' ? 'climb' : 'walk', side: this.side, target: to, left: 60, aside: true }]; return this.act(s, area, now);
      }
    }
    if (this.steps.some((x) => x.aside)) this.steps = []; if (now.alert || now.quiet || now.still || now.away || now.busy || now.voice !== 'off') return null;
    if (!this.steps.length || !STILL.has(this.steps[0]!.mood)) { const mood = this.side === 'top' ? 'hang' : !flat(this.side) ? 'idle' : this.needs.energy < 0.28 ? 'sleep' : COMPANY[Math.floor(this.random() * COMPANY.length)]!, [low, high] = LASTS[mood]!; if (this.steps[0]?.mood !== mood) this.steps = [{ mood, side: this.side, left: low + this.random() * (high - low), ...(this.wall ? { wall: this.wall } : {}) }]; }
    return this.act(s, area, now);
  }

  /** Needs change slowly on their own, and faster with what it is doing. */
  private live(s: number, now: Situation): void {
    this.rested += s; this.focused = now.focused; if (this.pastime && (this.pastime.ago += s) > BACK) this.pastime = null;
    const n = this.needs, lively = LIVELY.includes(this.mood), asleep = this.mood === 'sleep';
    // Holding on is work, so it comes down before it gets worn out.
    this.aloft = this.side === 'floor' ? 0 : this.aloft + s; if (this.side !== 'floor') n.energy = between(n.energy - s * 0.002);
    const level = LEVELS[now.activity];
    n.energy = between(n.energy + s * (asleep ? 0.005 : lively ? -0.009 * level.tires : this.mood === 'walk' ? -0.0015 : now.night ? -0.0006 : 0.0009));
    n.boredom = between(n.boredom + s * (lively ? -0.028 / level.itch : asleep ? 0 : 0.004 * level.itch)); n.curiosity = between(n.curiosity + s * (['walk', 'curious', 'climb', 'crawl'].includes(this.mood) ? -0.012 : 0.004));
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
    // A jump with a goal ends exactly there, even when a long fall takes more time than planned.
    if (a.to && a.vx && (this.x - a.to.x) * Math.sign(a.vx) >= 0) { this.x = a.to.x; a.vx = 0; }
    if (a.grab && a.vy > 0 && this.y >= a.to!.y && Math.abs(this.x - a.to!.x) < 12) { const w = area.walls?.find((x) => x.id === a.grab && Math.abs(x.at - a.to!.x) < 12); a.grab = undefined; if (w && this.y < w.bottom) { this.x = w.at; this.side = w.side; this.wall = w.id; this.air = null; this.pace = 0; this.mood = 'climb'; return true; } }
    const l = a.off || a.grab || a.vy <= 0 ? null : [...(area.ledge ? [area.ledge] : []), ...(area.ledges ?? [])].find((q) => before <= q.y && this.y >= q.y && this.x >= q.left && this.x <= q.right), onto = Boolean(l);
    if (onto || this.y >= area.floor) {
      this.y = l ? l.y : area.floor; a.hard ||= a.vy > 1500 && a.mood === 'fall';
      if (a.mood === 'fall' && a.vy > 520) { a.vy *= -BOUNCE; a.vx *= 0.6; return true; }
      this.ledge = onto; this.perch = l?.id ?? null; this.air = null; this.pace = 0; if (a.hard) this.react('dizzy', 2.2); else if (a.land) this.react(a.land, 1.2);
    }
    return true;
  }

  /** The step that takes it back to the floor. Nothing when it is already there. */
  private letGo(): Step[] { return this.side === 'floor' ? [] : [{ mood: 'jump', left: 1, side: this.side, leap: true }]; }
  private act(s: number, area: Area, now: Situation): boolean {
    const step = this.steps[0]!, speed = SPEED[step.mood]; step.left -= s;
    if (step.leap) { this.steps.shift(); const from = this.side; this.side = 'floor'; this.pace = 0; if (this.y >= area.floor) return true; this.air = { vx: from === 'top' ? 0 : (from === 'left' ? 1 : -1) * (120 + this.random() * 160), vy: from === 'top' ? 0 : -260, mood: 'jump', land: 'happy' }; this.mood = 'jump'; return true; }
    if (!this.ledge) { this.side = step.side ?? 'floor'; this.wall = flat(this.side) ? null : step.wall ?? null; }
    if (step.mood === 'jump' && step.to) {
      // High enough for the goal and a little more, wherever that is, and exactly as fast sideways as the flight takes.
      this.steps.shift(); this.pace = 0; const rise = this.y - step.to.y, peak = Math.max(rise, 0) + 40, vy = -Math.sqrt(2 * GRAVITY * peak), time = -vy / GRAVITY + Math.sqrt((2 * (peak - rise)) / GRAVITY); this.side = 'floor'; this.ledge = false; this.wall = null;
      this.air = { vx: (step.to.x - this.x) / time, vy, mood: 'jump', land: null, to: step.to, ...(step.wall ? { grab: step.wall } : {}) }; this.mood = 'jump'; return true;
    }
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
      const most = speed * LEVELS[now.activity].speed * (this.asked && step.mood === 'climb' ? HURRY : 1), effort = EFFORT[step.mood] ?? 200; if (way * this.pace < 0) this.pace = 0;
      const going = Math.min(most, Math.abs(this.pace) + effort * s, Math.sqrt(2 * effort * Math.abs(gap)) + 5), move = going * s, done = Math.abs(gap) <= move, to = done ? target : between(at + way * move, low, high); this.mood = step.mood; this.pace = way * going;
      if (level) { if (way) this.facing = way as 1 | -1; this.x = to; } else { this.facing = this.side === 'left' ? 1 : -1; this.y = to; }
      if (done || step.left <= 0) { this.steps.shift(); const next = this.steps[0]; if (next?.target === undefined || next.side !== step.side) this.pace = 0; if (step.fetch && area.ball) this.facing = area.ball.x > this.x ? 1 : -1; } return true;
    }
    if (PASTIMES.has(step.mood) && this.side === 'floor') this.pastime = step.left > 15 ? { mood: step.mood, left: step.left, ago: 0 } : null;
    if (step.thing) this.toy = step.thing; this.pace = 0; this.mood = step.mood; if (now.pointer !== null && flat(this.side) && ['idle', 'sit', 'curious', 'wave'].includes(step.mood) && Math.abs(now.pointer - this.x) > 30) this.facing = now.pointer > this.x ? 1 : -1;
    if (step.left <= 0) this.steps.shift(); return false;
  }
  /** How fast it runs or slides along the floor, which pushes a ball in its way. Walking, it simply goes past. */
  get stride(): number { return this.side === 'floor' && !this.air && !this.ledge && !this.steps[0]?.fetch && (this.mood === 'run' || this.mood === 'slide') ? this.pace : 0; }
  /** What it plays with right now, or what it celebrates, or the season whose habit it shows. */
  get thing(): string | null { return this.mood === 'play' ? this.toy : this.mood === 'celebrate' ? this.reaction?.how ?? null : this.mood === 'season' ? this.look : null; }
  private look: Look | null = null;
  /** Standing on another window or holding its side, so it matters where that is right now. */
  get onWindow(): boolean { return this.wall !== null || (this.ledge && this.perch !== null) || Boolean(this.air?.to); }
  get flying(): boolean { return this.air !== null; }

  /** Scores everything it could do right now, then picks by weighted chance, avoiding what it just did. */
  private choose(area: Area, now: Situation): void {
    if (this.side !== 'floor') { this.steps = this.aloftNext(area, now); return; }
    const { energy: e, boredom: b, loneliness: l, curiosity: c, annoyance: a } = this.needs, tired = 1 - e, play = b * e, level = LEVELS[now.activity], sleepy = e < level.naps || (now.night && e < 0.85), life = level.life * (now.focused ? 0.25 : 1) * (now.battery ? 0.6 : 1);
    const back = this.pastime; this.pastime = null; if (back && !sleepy && !(now.focused && (back.mood === 'watch' || back.mood === 'game')) && this.random() < 0.8) { this.recent = [back.mood, ...this.recent.filter((m) => m !== back.mood)].slice(0, 3); this.steps = [...(BIG.has(this.mood) ? [{ mood: 'idle' as const, left: 3 + this.random() * 3 }] : []), { mood: back.mood, left: back.left }]; return; }
    // Its day has a shape: breakfast, lunch and dinner, a wash and a stretch in the morning, and a film in the evening.
    const h = now.hour, meal = h === undefined ? 1 : [7, 8, 12, 13, 19].includes(h) ? 2 : 0.3, morning = h !== undefined && h >= 6 && h < 10 ? 2 : 1, evening = h !== undefined && h >= 19 && h < 23 ? 2 : 1;
    const score: [PetMood, number][] = [
      ['work', now.focused && !sleepy ? 1.8 : 0], ['drink', 0.05], ['stretch', (0.06 + tired * 0.1) * morning], ['idle', 0.3], ['sit', 0.25 + tired * 0.8], ['sleep', sleepy ? (now.night ? 9 : 1.6) : 0], ['yawn', tired * 0.35], ['groom', 0.3 * (1 - b) * morning], ['eat', (0.14 + tired * 0.15) * meal], ['swim', 0.12 + b * 0.15], ['walk', 0.35 + c * 0.6], ['crawl', 0.14 + c * 0.2 + tired * 0.15],
      ['curious', c * 0.4 + (now.pointer !== null ? 0.4 : 0)], ['wave', l * 0.3], ['love', now.pointer !== null && l > 0.5 ? 0.5 : 0], ['grumpy', a > 0.5 ? 1 : 0],
      ['run', play * 1.1 * life], ['jump', (play * 0.9 + (area.ledge || area.ledges?.length ? c * 0.7 : 0)) * life], ['slide', play * 0.8 * life], ['roll', play * 0.7 * life], ['juggle', play * 0.7 * life], ['dance', play * 0.6 * life], ['ball', area.ball ? play * 0.9 * life : 0], ['hold', now.ball && now.pointer !== null && !level.gentle ? (play * 0.7 + l * 0.5) * life : 0], ['sing', play * 0.35 * life], ['cool', play * 0.3 * life], ['read', 0.3 * (1 - b) + tired * 0.1], ['bored', b > 0.6 ? tired * 0.7 : 0], ['sad', l > 0.85 && !now.focused ? 0.25 : 0],
      ['snow', now.toys?.includes(SNOWMAN) ? (0.04 + play * 0.4) * life : 0], ['play', now.toys?.some((t) => t !== SNOWMAN) ? (0.12 + play * 1.1) * life : 0],
      ['season', now.look ? 0.35 : 0],
      // What people do in between. While you work it writes or listens quietly, and films are for the evening and for lazy moments.
      ['watch', now.focused ? 0 : (0.05 + tired * 0.12) * evening], ['music', now.focused ? 0.6 : 0.2], ['phone', now.focused ? 0 : 0.1 + b * 0.15], ['write', now.focused ? 0.7 : 0.1], ['game', now.focused ? 0 : 0.08 + b * 0.25],
      ['climb', now.roam === 'floor' ? 0 : (0.12 + c * 0.9) * e * life * (now.battery ? 0.3 : 1)],
    ];
    // Close friends come to play and cuddle more, and what you like, it likes too.
    for (const s of score) s[1] *= (1 + (this.favour[s[0]] ?? 0)) * (this.bond >= 3 && (s[0] === 'hold' || s[0] === 'love') ? 1.6 : 1);
    const mood = this.pick(score), from = this.mood, r = this.random, settle: Step[] = [];
    if (from === 'sleep' && mood !== 'sleep') settle.push({ mood: 'yawn', left: 2.2 }, { mood: 'stretch', left: 2.5 }); else if (BIG.has(from)) settle.push({ mood: 'idle', left: 4 + r() * 6 });
    // It takes another toy than the last few times, as long as it has more of them.
    // It gets its ball and throws it to you. If you throw it back, that is a game.
    if (mood === 'hold') { this.game.want(); this.steps = [{ mood: 'curious', left: 0.4 }]; return; }
    if (mood === 'play') { const all = now.toys!.filter((t) => t !== SNOWMAN), fresh = all.filter((t) => !this.had.includes(t)), from = fresh.length ? fresh : all; const loved = from.filter((t) => this.favour[t]); this.toy = loved.length && r() < 0.4 ? loved[Math.floor(r() * loved.length)]! : from[Math.floor(r() * from.length)]!; this.had = [this.toy, ...this.had].slice(0, 4); }
    if (mood === 'sleep' && from !== 'sleep') settle.push({ mood: 'yawn', left: 2.4 }, { mood: 'sit', left: 2 + r() * 2 });
    this.steps = [...settle, ...this.moves(mood, area)]; /* A night is one long sleep, not many naps. */ if (mood === 'sleep' && now.night) this.steps.at(-1)!.left *= 5; if (level.rests !== 1) for (const st of this.steps) if (RESTING.has(st.mood)) st.left *= level.rests;
  }

  /** Weighted chance, avoiding what it just did. */
  private pick<T extends string>(score: [T, number][]): T {
    const weighed = score.map(([m, v]) => [m, Math.max(0, v) * (this.recent.includes(m) ? 0.15 : 1)] as const); let n = this.random() * weighed.reduce((sum, [, v]) => sum + v, 0), found = score[0]![0];
    for (const [m, v] of weighed) if ((n -= v) < 0) { found = m; break; } this.recent = [found, ...this.recent].slice(0, 3); return found;
  }
  /** What it does next while holding on. Needs decide here too, and the longer it hangs there, the more it wants to come down. */
  private aloftNext(area: Area, now: Situation): Step[] {
    const { energy: e, boredom: b, curiosity: c, loneliness: l } = this.needs, r = this.random, side = this.side, wall = area.wall, hold = wall ? { wall: wall.id } : {}, half = area.half ?? 0, top = side === 'top', tall = area.floor - area.top, wide = area.right - area.left, play = b * e, late = Math.min(2, this.aloft / 90) + (e < 0.35 ? 1 : 0) + (now.night ? 0.3 : 0), life = Math.sqrt(LEVELS[now.activity].life) * (now.focused ? 0.4 : 1);
    const stay = (mood: PetMood): Step => { const [low, high] = LASTS[mood] ?? [4, 8]; return { mood, side, left: Math.min(14, low + r() * (high - low)), ...hold }; }, up = (y: number, s: Side = side, mood: PetMood = 'climb', on: { wall?: string } = hold): Step => ({ mood, side: s, target: y, left: 300, ...on }), along = (x: number): Step => ({ mood: 'climb', side: 'top', target: x, left: 300 });
    if (top) {
      const edge: Side = this.x - area.left < area.right - this.x ? 'left' : 'right', far = (0.12 + r() * 0.4) * wide, t = this.x + far > area.right || (this.x - far >= area.left && r() < 0.5) ? this.x - far : this.x + far;
      switch (this.pick([['top:hang', 0.35 + (1 - e) * 0.3], ['top:along', (0.4 + c * 0.7) * life], ['top:swing', (0.35 + play * 1.3) * life], ['top:peek', c * 0.35], ['top:look', c * 0.4], ['top:wave', l * 0.3 + (now.pointer !== null ? 0.3 : 0)], ['top:down', 0.1 + late * 0.5], ['top:drop', 0.05 + play * 0.2 * life + late * 0.5]])) {
        case 'top:along': return [along(t)]; case 'top:swing': return this.vine(area); case 'top:peek': return [stay('peek')]; case 'top:look': return [stay('curious')]; case 'top:wave': return [stay('wave'), stay('hang')];
        case 'top:down': { const line = this.one((area.walls ?? []).filter((w) => w.top + 2 * half <= area.top + 3)); /* Down the line between two windows. */ if (line && r() < 0.65) return [along(line.at), up(line.top + 2 * half + (line.bottom - line.top - 2 * half) * (0.3 + r() * 0.7), line.side, 'climb', { wall: line.id })]; return [along(edge === 'left' ? area.left : area.right), up(area.top + tall * (0.3 + r() * 0.7), edge, 'climb', {})]; } case 'top:drop': return this.letGo(); default: return [stay('hang')];
      }
    }
    const down = this.y - area.top, low = area.floor - this.y, roof = wall && area.ledges?.find((q) => q.id === wall.pane), sky = !wall || Boolean(area.sky);
    // Another side across the gap, facing this one: it jumps over, from window to window.
    const across = this.one((area.walls ?? []).filter((w) => w.id !== wall?.id && w.side !== side && (w.at - this.x) * (side === 'left' ? 1 : -1) > half && Math.abs(w.at - this.x) < 700 && this.y > w.top + 2 * half + 10 && this.y < w.bottom - 10));
    switch (this.pick([['wall:rest', 0.35], ['wall:up', down > 40 ? (0.35 + c * 0.6) * e * life : 0], ['wall:over', roof || (sky && now.roam !== 'sides') ? (0.3 + c * 0.8) * e * life : 0], ['wall:across', across ? (0.3 + c * 0.6 + play) * e * life : 0], ['wall:down', 0.15 + late * 0.8], ['wall:slip', low > 90 ? 0.06 + play * 0.8 * life : 0], ['wall:look', c * 0.5], ['wall:peek', c * 0.35 + b * 0.15], ['wall:wave', l * 0.3 + (now.pointer !== null ? 0.3 : 0)], ['wall:leap', 0.06 + play * 0.4 * life + late * 0.3]])) {
      case 'wall:up': return [up(this.y - down * (0.3 + r() * 0.7))]; case 'wall:across': return [{ mood: 'jump', left: 1, to: { x: across!.at, y: this.y }, wall: across!.id }, { mood: 'idle', side: across!.side, wall: across!.id, left: 2 + r() * 3 }];
      case 'wall:over': if (roof) return [up(area.top), { mood: 'jump', left: 1, to: { x: side === 'right' ? roof.left + 6 : roof.right - 6, y: roof.y } }, { mood: 'idle', left: 4 + r() * 6 }]; if (wall) return [up(area.top), along(between(this.x + (r() < 0.5 ? -1 : 1) * (120 + r() * 300), area.left, area.right))]; return [up(area.top), along(side === 'left' ? area.left + wide * (0.12 + r() * 0.4) : area.right - wide * (0.12 + r() * 0.4))]; case 'wall:down': return [up(area.floor)];
      case 'wall:slip': return [up(this.y + Math.min(low, 80 + r() * 240), side, 'slide'), stay('idle')]; case 'wall:look': return [stay('curious')]; case 'wall:peek': return [stay('peek')]; case 'wall:wave': return [stay('wave')]; case 'wall:leap': return this.letGo(); default: return [stay('idle')];
    }
  }
  private one<T>(list: T[]): T | undefined { return list[Math.floor(this.random() * list.length)]; }
  /** A vine needs something to hang from, so it swings only from the top, with room on both sides. */
  private vine(area: Area): Step[] { const room = Math.min(190, (area.right - area.left) / 2), x = between(this.x, area.left + room, area.right - room), [low, high] = LASTS.swing!; return [...(Math.abs(x - this.x) > 4 ? [{ mood: 'climb' as const, side: 'top' as const, target: x, left: 300 }] : []), { mood: 'swing', side: 'top', left: low + this.random() * (high - low) }, { mood: 'hang', side: 'top', left: 3 }]; }
  /** Asked for a trick. If this side allows it, it happens right here. Otherwise it goes to where it makes sense. */
  private trick(mood: PetMood, area: Area): Step[] {
    const w = this.wall === null ? undefined : area.walls?.find((x) => x.id === this.wall), half = area.half ?? 0;
    if (w && mood === 'climb') return [{ mood, side: w.side, wall: w.id, target: Math.max(area.top, w.top + 2 * half), left: 300 }, { mood: 'idle', side: w.side, wall: w.id, left: 5 }];
    if (w && mood === 'slide' && this.y < w.bottom - 60) return [{ mood, side: w.side, wall: w.id, target: w.bottom, left: 30 }];
    // The line between two windows, or the side of one, is more fun than the edge of the screen.
    const trip = mood === 'climb' ? this.hop(mood, area) : null; if (trip) { const last = trip.at(-1)!; return [...trip, { mood: 'idle', side: last.side, wall: last.wall, left: 5 }]; }
    // From the side of a window it gets down first, and then does the same as from the floor.
    const side: Side = w ? 'floor' : this.side, wall = side === 'left' || side === 'right', r = this.random, near: Side = this.x - area.left < area.right - this.x ? 'left' : 'right', edge = near === 'left' ? area.left : area.right;
    const climb = (): Step[] => [...(w ? this.letGo() : []), ...(side === 'floor' && !this.ledge ? this.moves('climb', area, true) : side === 'floor' ? [{ mood: 'run' as const, target: edge, left: 30 }] : []), { mood: 'climb', side: wall ? side : near, target: area.top, left: 300 }];
    // Without the top edge, climbing ends on the wall.
    if (mood === 'climb' && this.roam === 'sides' && side !== 'top') return [...(wall ? [{ mood: 'climb' as const, side, target: area.top + (area.floor - area.top) * r() * 0.6, left: 300 }] : this.moves('climb', area, true)), { mood: 'idle', side: wall ? side : this.x - area.left > area.right - this.x ? 'right' : 'left', left: 5 }];
    if (mood === 'climb') return side === 'top' ? [{ mood: 'climb', side, target: area.left + (area.right - area.left) * (0.2 + r() * 0.6), left: 300 }] : [...climb(), { mood: 'hang', side: 'top', left: 6 }];
    if (mood === 'swing') { if (side === 'top') return this.vine(area); const room = Math.min(190, (area.right - area.left) / 2), from = wall ? side : near; return [...climb(), { mood: 'climb', side: 'top', target: from === 'left' ? area.left + room : area.right - room, left: 300 }, { mood: 'swing', side: 'top', left: 11 }, { mood: 'hang', side: 'top', left: 3 }]; }
    if (mood === 'slide' && wall && this.y < area.floor - 60) return [{ mood: 'slide', side, target: area.floor, left: 30 }];
    return [...this.letGo(), ...this.moves(mood, area, true)];
  }

  /** Turns a wish into real movement in the space there is. */
  private moves(mood: PetMood, area: Area, plain = false): Step[] {
    // Not while someone concentrates, and not one after the other.
    const hop = !plain && this.rested >= TRIPS && !this.focused ? this.hop(mood, area) : null; if (hop) { this.rested = 0; return hop; }
    // It does not live up there. After a while it jumps down beside the window.
    if (mood === 'jump' && this.ledge && this.perch !== null && area.ledge) { const g = area.ledge, out = (area.half ?? 0) + 70, way = this.x - g.left < g.right - this.x ? -1 : 1, end = way < 0 ? g.left : g.right, x = end + way * out; if (x > area.left && x < area.right) return [{ mood: 'walk', target: end, left: 40 }, { mood: 'jump', left: 1, to: { x, y: area.floor } }]; }
    const l = this.ledge && area.ledge ? area.ledge : area, r = this.random, go = (m: PetMood, target: number): Step => ({ mood: m, target: between(target, l.left, l.right), left: 30 });
    const away = (low: number, high: number) => { const far = low + r() * (high - low), way = r() < 0.5 ? -1 : 1, t = this.x + way * far; return t < l.left || t > l.right ? this.x - way * far : t; };
    // A stroll: often it stops on the way, looks around and walks on.
    if (mood === 'walk') return [go('walk', away(150, 520)), ...(r() < 0.5 ? [{ mood: 'curious' as const, left: 2 + r() * 3 }, go('walk', away(150, 520))] : [])]; if (mood === 'crawl') return [go('crawl', away(40, 160))]; if (mood === 'run') return [go('run', away(250, 900)), ...(r() < 0.4 ? [go('run', away(200, 600))] : [])];
    if (mood === 'slide') { const t = away(260, 480), start = this.x + (t - this.x) * 0.4; return [go('run', start), go('slide', t)]; }
    if (mood === 'jump') { const g = area.ledge; if (g && !this.ledge && this.y - g.y < 1200 && r() < 0.6) { const t = g.left + 30 + r() * Math.max(0, g.right - g.left - 60); return [go('run', between(t + (r() < 0.5 ? -90 : 90), area.left, area.right)), { mood: 'jump', left: 1, target: t }]; } return [{ mood: 'jump', left: 1 }]; }
    if (mood === 'climb' && !this.ledge) { const right = this.x - area.left > area.right - this.x, edge = right ? area.right : area.left; return [go(Math.abs(edge - this.x) > 300 ? 'run' : 'walk', edge), { mood: 'climb', side: right ? 'right' : 'left', target: area.floor - (area.floor - area.top) * (0.25 + r() * 0.75), left: 300 }]; }
    if (mood === 'play') return [{ mood, left: LASTS.play![0], ...(this.toy ? { thing: this.toy } : {}) }];
    const [low, high] = LASTS[mood] ?? [3, 6]; return [{ mood: mood === 'climb' ? 'idle' : mood, left: low + r() * (high - low) }];
  }
  /** Uses the windows on the screen: up on one, from one to the next, and up or down their sides. Null when there is nothing in reach, or it does something else this time. */
  private hop(mood: PetMood, area: Area): Step[] | null {
    const r = this.random, half = area.half ?? 0; if (this.side !== 'floor' || this.roam === 'floor' || (mood !== 'jump' && mood !== 'climb')) return null; const here = this.ledge ? area.ledge : null;
    if (mood === 'climb') {
      // From the top of a window it goes over the end and holds on to its side.
      if (here) { const w = this.one((area.walls ?? []).filter((x) => x.pane === here.id && x.top <= here.y + 20)); if (!w) return null; const y = w.top + 2 * half + 12; return [{ mood: 'walk', target: w.side === 'right' ? here.left : here.right, left: 40 }, { mood: 'jump', left: 1, to: { x: w.at, y }, wall: w.id }, { mood: 'climb', side: w.side, wall: w.id, target: y + (w.bottom - y) * r(), left: 300 }]; }
      const w = this.one((area.walls ?? []).filter((x) => x.bottom >= area.floor - 24 && Math.abs(x.at - this.x) < 1100)); if (!w || r() < 0.25) return null; const top = Math.max(area.top, w.top + 2 * half);
      return [{ mood: Math.abs(w.at - this.x) > 300 ? 'run' : 'walk', target: w.at, left: 40 }, { mood: 'climb', side: w.side, wall: w.id, target: area.floor - (area.floor - top) * (0.35 + r() * 0.65), left: 300 }];
    }
    const goal = this.one((area.ledges ?? []).filter((q) => q.id !== here?.id && this.y - q.y < 420 && q.right > this.x - 900 && q.left < this.x + 900)); if (!goal || r() < 0.25) return null;
    const x = between(this.x, goal.left + 12, goal.right - 12) + (r() - 0.5) * Math.min(160, goal.right - goal.left - 24), to = between(x, goal.left + 10, goal.right - 10), from = between(to + (this.x < to ? -1 : 1) * (60 + r() * 120), here?.left ?? area.left, here?.right ?? area.right);
    return Math.abs(to - from) > 520 ? null : [{ mood: Math.abs(from - this.x) > 250 ? 'run' : 'walk', target: from, left: 40 }, { mood: 'jump', left: 1, to: { x: to, y: goal.y } }, { mood: 'idle', left: 4 + r() * 6 }];
  }
  private flee(): Step { return { mood: 'run', left: 4, target: this.x + (this.random() < 0.5 ? -1 : 1) * 700 }; }
}
