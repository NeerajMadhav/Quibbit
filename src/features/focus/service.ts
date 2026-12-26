/**
 * Leaves the person alone when they need it: a focus session with a timer, or simply "don't disturb me".
 * While either runs, the otter stays still and silent. Only reminders the person set themselves still appear, without sound.
 */
export type FocusRequest = { do: 'focus'; minutes: number; on: string } | { do: 'hush'; minutes: number } | { do: 'end' } | { do: 'left' };
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, half: 0.5, 'half an': 0.5, five: 5, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, 'twenty-five': 25, thirty: 30, forty: 40, 'forty five': 45, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 };
const LONG = new RegExp(`\\b(\\d{1,3}|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')}) ?(minutes?|mins?|hours?|hrs?|h)\\b`);
const minutesIn = (t: string, other: number) => { const m = LONG.exec(t); return m ? Math.max(1, Math.min(480, Math.round((NUM[m[1]!] ?? Number(m[1])) * (/^h/.test(m[2]!) ? 60 : 1)))) : other; };

export function focusRequest(text: string): FocusRequest | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.split(' ').length > 18 || /\b(?:remind|yesterday|last (?:week|night))\b/.test(t)) return null;
  if (/^(?:(?:ok|okay|hey|please) )*(?:(?:stop|end|finish|cancel) (?:the |my )?(?:focus(?: (?:session|time|mode|timer))?|timer|quiet time|do not disturb)|you can (?:talk|speak|move|disturb me)(?: (?:now|again|to me))*|i'm (?:done focusing|out of the meeting|free now)|(?:my|the) meeting is over)$/.test(t)) return { do: 'end' };
  if (/\bhow (?:much time|long|many minutes) (?:is |are |do i have )?(?:left|remaining)\b/.test(t)) return { do: 'left' };
  if (/^(?:(?:ok|okay|hey|please|now|sorry) )*(?:do not|don't|dont) disturb(?: me)?\b|\b(?:leave me alone|be quiet|stay quiet|no interruptions|keep quiet)\b(?: (?:for|until|now|please)|$)|^(?:(?:ok|sorry|hey) )*i'm (?:in|joining|starting|going into) (?:a|my|the|an) (?:\w+ )?(?:meeting|call|interview|class|presentation)\b/.test(t)) return { do: 'hush', minutes: minutesIn(t, 60) };
  if (!/^(?:(?:ok|okay|hey|please|let's|lets|let me|i want to|i need to|help me|can we|start|begin|set|do|a|an) |\d+ |minutes? |hours? |(?:twenty|thirty|forty|fifty|ten|five|fifteen)[ -]?)*(?:focus|pomodoro|deep work|concentrate)\b(?! (?:is|was|group|area|point|more|better|less|harder|issues|problems))/.test(t)) return null;
  return { do: 'focus', minutes: minutesIn(t, 25), on: (/\b(?:on|for) (?!\d|an? |half|the next|now|(?:one|two|ten|fifteen|twenty|thirty|forty|fifty)\b)(.+?)(?= for (?:\d|an? |half|the next|one|two|ten|fifteen|twenty|thirty|forty|fifty)|$)/.exec(t)?.[1] ?? '').slice(0, 60) };
}

export interface Session { kind: 'focus' | 'hush'; until: number; minutes: number; on: string }
export class FocusService {
  private now: Session | null = null; private timer: ReturnType<typeof setTimeout> | null = null; private over: (s: Session) => void;
  /** `over` is called when the time is up, not when the person ends it early. */
  constructor(over: (s: Session) => void) { this.over = over; }
  get session(): Session | null { return this.now; }
  start(kind: Session['kind'], minutes: number, on = '', at = Date.now()): Session {
    this.end(); const s: Session = { kind, minutes, on, until: at + minutes * 60_000 }; this.now = s;
    this.timer = setTimeout(() => this.check(), minutes * 60_000); return s;
  }
  /** Also called after the laptop wakes up, because timers stand still while it sleeps. */
  check(at = Date.now()): void { const s = this.now; if (s && at >= s.until - 500) { this.end(); this.over(s); } }
  end(): Session | null { const s = this.now; this.now = null; if (this.timer) clearTimeout(this.timer); this.timer = null; return s; }
  left(at = Date.now()): number { return this.now ? Math.max(1, Math.ceil((this.now.until - at) / 60_000)) : 0; }
}
