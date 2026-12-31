/**
 * Looks after the person at the desk: water, moving, eyes, posture, hands, a walk, lunch and sleep.
 * It only knows how long the keyboard and mouse have been still. It never sees what is typed, opened or looked at.
 * Time counts only while someone is there, so coming back from lunch never starts with a pile of reminders.
 */
import type { CareToday, Settings } from '../../shared/types.ts';
import type { HistoryService } from '../history/service.ts';

export type Nudge = 'water' | 'move' | 'both' | 'eyes' | 'late' | 'posture' | 'hands' | 'walk' | 'lunch';
export type CareSettings = Pick<Settings, 'water' | 'waterGoal' | 'move' | 'eyes' | 'lateNudge'> & Partial<Pick<Settings, 'posture' | 'hands' | 'walk' | 'lunch'>>;
export interface Moment { focused: boolean; away: boolean; nudge: Nudge | null; /** Minutes away, said once when the person returns. */ back: number | null }

/** Still for this long means the person left the desk. Shorter gaps are reading or thinking. */
export const BREAK = 4 * 60;
const PATIENCE = 10 * 60, AGAIN = 15 * 60, APART = 5 * 60, TRIES = 3, MIN = 60;
type Clock = 'water' | 'move' | 'eyes' | 'posture' | 'hands' | 'walk';
const CLOCKS: Clock[] = ['water', 'move', 'eyes', 'posture', 'hands', 'walk'], zero = (): Record<Clock, number> => ({ water: 0, move: 0, eyes: 0, posture: 0, hands: 0, walk: 0 });
/** Small ones that take a few seconds. They are said once per round, and need no answer. */
const SMALL = new Set<Clock>(['eyes', 'posture', 'hands']);

/** Learns which reminders come too often. 1 is exactly as set. */
export interface Pace { pace: (what: 'water' | 'move') => number; answered: (what: 'water' | 'move', yes: boolean) => void }

export class CareService {
  private learns: Pace | null;
  private history: HistoryService; private last = 0; private clock = zero(); private wait = zero(); private tries = zero();
  private left = 0; private satBefore = 0; private busyness = 0; private since = APART; private lateOn = ''; private lunchOn = ''; private patience = 0; private refused: Record<'water' | 'move', number> = { water: 0, move: 0 };
  constructor(history: HistoryService, learns: Pace | null = null) { this.history = history; this.learns = learns; }
  /** The seconds between two of them: what was set, or a bit longer when the person usually puts it off. */
  private every(k: Clock, s: CareSettings): number { return (s[k] ?? 0) * MIN * (k === 'water' || k === 'move' ? this.learns?.pace(k) ?? 1 : 1); }

  /** Call about twice a minute. `hold` keeps a due reminder back, for example during a conversation. */
  tick(now: number, idle: number, s: CareSettings, hold = false, typing = false): Moment {
    const gap = this.last ? Math.max(0, (now - this.last) / 1000) : 0; this.last = now;
    // A long gap means the laptop slept. That is time away, whatever the idle counter says.
    const slept = gap > BREAK, gone = slept ? gap : idle;
    if (slept && !this.left) this.leave(now - gone * 1000);
    if (!slept && idle >= BREAK) { if (!this.left) this.leave(now - idle * 1000); return { focused: false, away: true, nudge: null, back: null }; }
    let back: number | null = null;
    if (this.left) {
      const away = (now - this.left) / 1000; this.left = 0; back = Math.round(away / MIN); if (away > 3600) this.reset('water');
      if (this.satBefore >= 20 * MIN) this.history.add('care', 'Took a break', back < 90 ? `${back} minutes away from the desk` : 'A long one');
    } else if (!slept) { const t = Math.min(gap, 120); for (const k of CLOCKS) { this.clock[k] += t; this.wait[k] = Math.max(0, this.wait[k] - t); } this.since += t; this.busyness += ((idle < 25 ? 1 : 0) - this.busyness) * Math.min(1, t / 300); }
    const focused = this.clock.move > 8 * MIN && this.busyness > 0.6;
    // In the middle of typing, a reminder waits for a pause, but not longer than ten minutes.
    if (typing && !hold && back === null && this.patience < PATIENCE && this.waiting(now, s)) { this.patience += gap; return { focused, away: false, nudge: null, back }; }
    if (!hold) this.patience = 0; return { focused, away: false, nudge: hold || back !== null ? null : this.due(now, s), back };
  }
  private waiting(now: number, s: CareSettings): boolean { return CLOCKS.some((k) => (s[k] ?? 0) > 0 && this.clock[k] >= this.every(k, s) && this.wait[k] <= 0 && (k !== 'water' || this.water(now) < s.waterGoal)); }
  private leave(at: number): void { this.left = at; this.satBefore = this.clock.move; for (const k of CLOCKS) if (k !== 'water') this.reset(k); this.busyness = 0; }
  private reset(k: Clock): void { this.clock[k] = 0; this.wait[k] = 0; this.tries[k] = 0; }

  private due(now: number, s: CareSettings): Nudge | null {
    if (this.since < APART) return null;
    const over = (k: Clock, early = 0) => (s[k] ?? 0) > 0 && this.clock[k] >= this.every(k, s) - early && this.wait[k] <= 0, thirsty = this.water(now) < s.waterGoal, d = new Date(now), hour = d.getHours();
    const night = new Date(now - 6 * 3_600_000).toDateString(); if (s.lateNudge && (hour >= 23 || hour < 4) && this.clock.move > 15 * MIN && this.lateOn !== night) { this.lateOn = night; this.since = 0; return 'late'; }
    // Lunch once a day, within two hours of its time, and only for someone who has been working for a while.
    const day = d.toDateString(); if (s.lunch && hour >= s.lunch && hour < s.lunch + 2 && this.lunchOn !== day && this.clock.move > 15 * MIN) { this.lunchOn = day; this.since = 0; return 'lunch'; }
    const water = thirsty && over('water'), move = over('move'); if (over('walk')) { this.reset('move'); return this.asked('walk', 'walk'); }
    // Close together, they become one interruption instead of two.
    if ((water && over('move', 10 * MIN)) || (move && thirsty && over('water', 10 * MIN))) return this.asked('both', 'water', 'move');
    return move ? this.asked('move', 'move') : water ? this.asked('water', 'water') : over('eyes') ? this.asked('eyes', 'eyes') : over('posture') ? this.asked('posture', 'posture') : over('hands') ? this.asked('hands', 'hands') : null;
  }
  /** Asks again after a while, but gives up after three times. Nagging helps nobody. */
  private asked(n: Nudge, ...clocks: Clock[]): Nudge { this.since = 0; for (const k of clocks) { this.wait[k] = AGAIN; if (++this.tries[k] >= TRIES || SMALL.has(k)) { if (k === 'water' || k === 'move') this.learns?.answered(k, false); this.reset(k); } } return n; }

  /** Three times "later" in a row means it asks too often. Returns the reminder that could come less often. */
  later(): 'water' | 'move' | null { let often: 'water' | 'move' | null = null; for (const k of ['water', 'move'] as const) { const asked = this.wait[k] > 0; if (asked) this.learns?.answered(k, false); this.wait[k] = Math.max(this.wait[k], AGAIN); if (asked && ++this.refused[k] >= 3) { this.refused[k] = 0; often = k; } } return often; }
  drank(now = Date.now()): number { if (this.tries.water) this.learns?.answered('water', true); this.reset('water'); this.refused.water = 0; this.history.add('care', DRANK, '', now); return this.water(now); }
  moved(how = ''): void { if (this.tries.move) this.learns?.answered('move', true); this.refused.move = 0; for (const k of CLOCKS) if (k !== 'water') this.reset(k); this.history.add('care', 'Moved around', how); }
  ate(): void { this.lunchOn = new Date().toDateString(); this.history.add('care', 'Had lunch'); }
  water(now = Date.now()): number { return this.history.count('care', DRANK, new Date(now).setHours(0, 0, 0, 0)); }
  today(now: number, s: CareSettings): CareToday { const from = new Date(now).setHours(0, 0, 0, 0); return { water: this.water(now), goal: s.waterGoal, breaks: this.history.count('care', 'Took a break', from) + this.history.count('care', 'Moved around', from), sitting: Math.round(this.clock.move / MIN) }; }
}
const DRANK = 'Drank water';

const LINES: Record<Nudge, string[]> = {
  water: ['Time for some water! I’ll have a sip too.', 'Sip break? Your brain will thank you.', 'Otters love water. You need some too!'],
  move: ['Shall we stretch a little? Your back will like it.', 'You’ve been sitting for {n} minutes. Shall we stretch?', '{n} minutes in one spot! Even a short walk helps.', 'My legs are sleepy after {n} minutes. Are yours? Let’s get up!'],
  both: ['Let’s stand up and get some water.', '{n} minutes at the desk! Let’s stand up and get some water.', 'Two birds, one walk: stretch your legs and fill your glass.'],
  eyes: ['Rest your eyes. Look at something far away for 20 seconds.', 'Eye break! Find the furthest thing you can see, and look at it for 20 seconds.'],
  posture: ['Quick check: shoulders down, back straight, feet on the floor.', 'Are you turning into a shrimp? Sit up tall for a moment!', 'Unclench your jaw and drop your shoulders. Better?'],
  hands: ['Shake out your hands for ten seconds. Your wrists work hard!', 'Hand stretch! Open your fingers wide, then make a fist, five times.'],
  walk: ['How about a short walk outside? Ten minutes of daylight will wake you up.', 'Fresh air time! Even once around the house helps.', 'Let’s stretch our legs outside. I’ll guard your desk.'],
  lunch: ['It’s lunchtime! Have you eaten yet?', 'My tummy says lunch. What does yours say?', 'Lunch away from the screen tastes better. Go on!'],
  late: ['It’s getting late. Shall we finish up and get some rest?', 'I’m yawning already. How about sleep soon?'],
};
const pick = (l: string[], n: number) => l[Math.abs(n) % l.length]!;
export const nudgeLine = (n: Nudge, sitting: number, turn: number): string => pick(LINES[n].filter((l) => sitting > 0 || !l.includes('{n}')), turn).replace('{n}', String(sitting));
export const welcomeBack = (minutes: number, turn: number): string => minutes >= 180 ? pick(['You’re back! I kept your spot warm.', 'There you are! I had a long nap.'], turn) : pick(['Welcome back! That break was good for you.', 'You’re back! Ready when you are.', 'Hello again! Feeling fresher?'], turn);

/** Things people say about water and breaks. All rules, so they work with any model or none. */
export type CareRequest = { do: 'drank' } | { do: 'moved' } | { do: 'today' } | { do: 'set'; what: Clock; minutes: number };
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, half: 0.5, 'half an': 0.5, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, 'forty-five': 45, sixty: 60, ninety: 90 };
const WHAT: [RegExp, Clock][] = [[/\b(?:posture|sit(?:ting)? (?:up )?straight|sit up|straighten my back)\b/, 'posture'], [/\b(?:(?:stretch|shake|rest) (?:out )?my (?:hands?|wrists?|fingers)|(?:hand|wrist) (?:stretch(?:es)?|breaks?|exercises?))\b/, 'hands'], [/\b(?:(?:go|going) (?:for|on) a (?:short )?walk|take a (?:short )?walk|(?:go|walk) outside|fresh air)\b/, 'walk'], [/\b(?:drink(?:ing)?|water reminders?|(?<!the )water(?! (?:the|my)\b)|hydrat\w+)\b/, 'water'], [/\b(?:rest my eyes|eye breaks?|eyes|look away)\b/, 'eyes'], [/\b(?:stretch(?:ing)?|stand(?:ing)? up|get(?:ting)? up|mov(?:e|ing)(?! (?:the|my|to)\b)|walk(?:ing)?(?! (?:the|my)\b)|(?:take|taking) (?:a )?breaks?|breaks|break reminders?|sitting)\b/, 'move']];
export function careRequest(text: string): CareRequest | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.split(' ').length > 18) return null; const what = WHAT.find(([r]) => r.test(t))?.[1];
  if (what && /\b(?:stop|don't|do not|no more|turn off|disable)\b.*\b(?:remind|reminders?|telling|asking|nudg)/.test(t)) return { do: 'set', what, minutes: 0 };
  const every = /\b(?:remind|tell|nudge|ask) me\b.*\b(?:every|each) (?:(\d{1,3}|half an|half|an?|one|two|three|fifteen|twenty|thirty|forty[- ]five|forty|sixty|ninety) )?(minutes?|mins?|hours?)\b/.exec(t);
  if (what && every) { const n = every[1] ? NUM[every[1]] ?? Number(every[1]) : 1, minutes = Math.round(n * (/^h/.test(every[2]!) ? 60 : 1)); if (minutes >= 10 && minutes <= 240) return { do: 'set', what, minutes }; }
  if (/^(?:ok |okay |yes |done )?(?:i )?(?:just |already |have |'ve )*(?:drank|had|finished|drunk)(?: (?:some|a|an|my|one|another|the))?(?: (?:glass|bottle|cup|sip)(?: of)?)?(?: water)?$/.test(t) && /drank|drunk|water/.test(t)) return { do: 'drank' };
  if (/^(?:i )?(?:just |have |'ve )*(?:stretched|took a (?:break|walk)|went for a walk|walked around|moved around)$/.test(t)) return { do: 'moved' };
  if (/\bhow (?:much water|many (?:glasses|breaks))\b|\bhow long (?:have i|did i) (?:been |be )?(?:sit|work)|\bhow long was i sitting\b/.test(t)) return { do: 'today' }; return null;
}
