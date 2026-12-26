/** Small exact answers. A small model guesses at these, so they are never left to it. */
const NUM = "(-?\\d{1,9}(?:\\.\\d{1,6})?)", OPS: [RegExp, (a: number, b: number) => number][] = [[/^(?:\+|plus|and)$/, (a, b) => a + b], [/^(?:-|minus)$/, (a, b) => a - b], [/^(?:\*|x|×|times|multiplied by)$/, (a, b) => a * b], [/^(?:\/|÷|divided by|over)$/, (a, b) => a / b]];
const neat = (n: number) => Number(n.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 });
import * as chrono from 'chrono-node';
export function fact(text: string, now: number): string | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!]+|\.(?=\s|$)|,(?=\d{3})/g, '').replace(/\s+/g, ' ').trim(), d = new Date(now); if (t.split(' ').length > 12) return null;
  if (/^(?:(?:hey|so|please|can you tell me|could you tell me|do you know|tell me) )*(?:what(?:'s| is)? (?:the )?time(?: is it)?(?: now)?|what time is it(?: now)?|the time)$/.test(t)) return `It's ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`;
  if (/^(?:(?:hey|so|can you tell me|do you know|tell me) )*what(?:'s| is)? (?:(?:the|today's) )?(?:date|day)(?: is it)?(?: today)?$|^what day is (?:it|today)(?: today)?$/.test(t)) return `Today is ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.`;
  const far = /^(?:how (?:many days|long)(?: are there| is it| left)?|days) (?:until|till|to|before) (.{3,30})$/.exec(t); if (far) { const day = chrono.parseDate(far[1]!.replace(/^(?:christmas|xmas)(?: day)?$/, 'december 25').replace(/^(?:the )?new year(?:'?s)?(?: day)?$/, 'january 1'), d, { forwardDate: true }); if (day) { const n = Math.round((new Date(day).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000); if (n >= 0) return n === 0 ? 'That is today!' : n === 1 ? 'Just one more day. It’s tomorrow!' : `${n} days to go!`; } }
  const pre = "^(?:(?:hey|so|can you|please|tell me|calculate|what's|what is|how much is) )*", pc = new RegExp(`${pre}${NUM} ?(?:%|percent) of ${NUM}$`).exec(t); if (pc) return `That's ${neat((Number(pc[1]) / 100) * Number(pc[2]))}.`;
  const m = new RegExp(`${pre}${NUM} ?(\\+|-|\\*|x|×|/|÷|plus|minus|times|multiplied by|divided by|over) ?${NUM}(?: equals?| =)?$`).exec(t); if (!m) return null;
  const b = Number(m[3]); if (/\/|÷|divided|over/.test(m[2]!) && b === 0) return "You can't divide by zero, not even with four paws."; return `That's ${neat(OPS.find(([r]) => r.test(m[2]!))![1](Number(m[1]), b))}.`;
}
/** Mostly written in another script, such as Hindi or Japanese. */
export const otherScript = (text: string): boolean => { const l = text.match(/\p{L}/gu) ?? []; return l.length >= 6 && l.filter((c) => !/\p{Script=Latin}/u.test(c)).length > l.length * 0.6; };
