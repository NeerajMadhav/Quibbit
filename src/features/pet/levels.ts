/**
 * How active the otter is. Each level changes a few plain numbers in its behaviour, so all of them stay the same otter:
 * a hyper one still rests, and a sleepy one still says hello.
 */
import type { Settings } from '../../shared/types.ts';

export type Level = Exclude<Settings['activity'], 'auto'>;
interface Numbers { /** How much it likes to run, jump and play. */ life: number; speed: number; /** How long its quiet moments last. */ rests: number; /** How quickly playing makes it tired. */ tires: number; /** How quickly it gets bored of sitting. */ itch: number; /** It naps when its energy is below this. */ naps: number; /** Never runs after a ball, only looks and reaches. */ gentle: boolean }
export const LEVELS: Record<Level, Numbers> = {
  sleepy: { life: 0.1, speed: 0.6, rests: 1.6, tires: 1.6, itch: 0.6, naps: 0.62, gentle: true },
  calm: { life: 0.25, speed: 0.75, rests: 1, tires: 1, itch: 1, naps: 0.28, gentle: true },
  normal: { life: 1, speed: 1, rests: 1, tires: 1, itch: 1, naps: 0.28, gentle: false },
  playful: { life: 1.7, speed: 1.2, rests: 0.8, tires: 0.8, itch: 1.4, naps: 0.24, gentle: false },
  hyper: { life: 4, speed: 1.5, rests: 0.35, tires: 0.35, itch: 3, naps: 0.12, gentle: false },
};
/** Follows the day: calm company while someone works, lively at lunch and after work, and sleepy at night. */
export function levelNow(activity: Settings['activity'], at: Date, working: boolean): Level {
  if (activity !== 'auto') return activity; const h = at.getHours(); if (h >= 22 || h < 7) return 'sleepy'; if (working) return 'calm'; return h === 12 || h === 13 || (h >= 17 && h < 20) ? 'playful' : 'normal';
}
