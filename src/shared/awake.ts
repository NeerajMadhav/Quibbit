/** How long No sleep stays on. Used by the menu, Settings and what you say, so all three mean the same. */
export type AwakeChoice = 'off' | 'hour' | 'four' | 'morning' | 'on';
export interface Awake { keepAwake: boolean; /** When it ends by itself, 0 is never. */ awakeUntil: number }
const HOUR = 3_600_000, /** Nobody means longer than this. */ LONGEST = 72 * HOUR;
export const AWAKE: [AwakeChoice, string][] = [['off', 'Off'], ['hour', 'For 1 hour'], ['four', 'For 4 hours'], ['morning', 'Until 7 in the morning'], ['on', 'Until I turn it off']];

/** The next 7 AM. Early in the morning people already mean the next day. */
const morning = (now: number): number => { const d = new Date(now); if (d.getHours() >= 6) d.setDate(d.getDate() + 1); return d.setHours(7, 0, 0, 0); };
export const awakeFor = (choice: AwakeChoice, now = Date.now()): Awake => ({ keepAwake: choice !== 'off', awakeUntil: choice === 'hour' ? now + HOUR : choice === 'four' ? now + 4 * HOUR : choice === 'morning' ? morning(now) : 0 });

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, thirty: 30 };
/** The end in "for 2 hours", "until 6 am" or "tonight". 0 when none is named. */
export function untilIn(text: string, now = Date.now()): number {
  const t = text.toLowerCase(), long = /\bfor (?:the next )?(half an|\d{1,3}|[a-z]+) (minutes?|mins?|hours?|hrs?)\b/.exec(t);
  if (long) { const n = long[1] === 'half an' ? 0.5 : Number(long[1]) || NUMBERS[long[1]!] || 0; return n ? now + Math.min(LONGEST, n * (/^h/.test(long[2]!) ? HOUR : 60_000)) : 0; }
  const at = /\b(?:until|till) (\d{1,2})(?::(\d\d))? ?(am|pm|a m|p m)\b/.exec(t);
  if (at && +at[1]! >= 1 && +at[1]! <= 12) { const d = new Date(now); d.setHours((+at[1]! % 12) + (at[3]![0] === 'p' ? 12 : 0), Math.min(59, Number(at[2] ?? 0)), 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); }
  return /\b(?:tonight|overnight|(?:until|till) (?:the |tomorrow )?(?:morning|tomorrow))\b/.test(t) ? morning(now) : 0;
}
/** "5:30 PM", with the day when it is not today. */
export const clock = (at: number, now = Date.now()): string => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(new Date(at).toDateString() === new Date(now).toDateString() ? {} : { weekday: 'short' }) });
