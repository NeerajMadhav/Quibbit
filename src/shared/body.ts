/**
 * The one place for the otter's measurements and the laws of its small world, shared by the main process, its window and the tests.
 * Lengths are in drawn pixels unless said otherwise. Everything else (window size, ball, rope, click area) is worked out from these.
 */
import type { PetMood, Side } from './types.ts';

/** The square the otter is drawn in. */
export const SIZE = 52;
/** Room around that square for what stands or flies beside it, in drawn pixels, so nothing is cut off. It grows with the chosen size. Nothing is ever drawn below its feet. */
export const SPARE = 14, ABOVE_HEAD = 12, FRAME_W = SIZE + 2 * SPARE, FRAME_H = SIZE + ABOVE_HEAD;
/** Where a point of the square lies in the whole picture. */
export const spotOf = (x: number, y: number): number => (y + ABOVE_HEAD) * FRAME_W + x + SPARE;
/** About a quarter of the otter's height: small enough to kick, big enough to see and click. Odd, so it has a middle. */
export const BALL = 11;
/** Nobody should have to aim for the microphone, so the clickable area never gets smaller than this, in screen points. */
export const EASY_CLICK = 28;
/** Screen points per second, per second. The otter, its ball and its swing all fall the same way. */
export const GRAVITY = 2200;
/** The vine it lets down from the top. */
export const ROPE = SIZE * 1.3;

/** On a wall it holds on with its arm, and at the top it hangs from one. Only what can be done with the other arm works there. */
const ONE_HANDED = new Set<PetMood>(['idle', 'curious', 'wave', 'love', 'giggle', 'happy', 'grumpy', 'dizzy', 'confused', 'listen', 'think', 'talk', 'celebrate', 'encourage', 'alert', 'proud', 'surprised', 'excited', 'sad']);
const OWN: Record<Side, PetMood[]> = { floor: [], left: ['climb', 'slide', 'peek'], right: ['climb', 'slide', 'peek'], top: ['climb', 'swing', 'peek', 'hang'] };
/** What it can really show on this side. Juggling with one hand on the ceiling makes no sense, so there it just holds on. */
export const fits = (mood: PetMood, side: Side): PetMood => (side === 'floor' || ['jump', 'fall', 'drag', 'reach'].includes(mood) || ONE_HANDED.has(mood) || OWN[side].includes(mood) ? mood : side === 'top' ? 'hang' : 'idle');

/** Its own voice, after the ten human ones: a warm voice made as small as an otter. Smaller means a higher pitch with a smaller mouth, at a calm speed. Checked by measuring: it stays as clear as a human one. */
export const OTTER_VOICE = 11, OTTER = { of: 1, small: 1.14, calm: 0.92 };
