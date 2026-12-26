/**
 * Keeps requests to an online service within its limits, so it is never asked again before it said it is ready.
 * OpenRouter's free models allow 20 requests a minute, and refused requests count towards the day (openrouter.ai/docs/api_reference/limits, read 2026-12-26).
 */
import { ModelError } from '../provider.ts';

const MINUTE = 60_000, FREE_PER_MINUTE = 18, DAY = 86_400_000;
const words = (ms: number): string => { const s = Math.ceil(ms / 1000); if (s < 60) return s === 1 ? 'a second' : `${s} seconds`; const m = Math.ceil(s / 60); if (m < 60) return m === 1 ? 'a minute' : `${m} minutes`; const h = Math.ceil(m / 60); return h === 1 ? 'an hour' : `${h} hours`; };

/** When the service is ready again, from its own answer. Without a usable answer, a short pause. */
export function waitFrom(headers: Headers, now = Date.now()): number {
  const after = headers.get('retry-after'), reset = Number(headers.get('x-ratelimit-reset')); let ms = NaN;
  if (after) ms = /^\s*\d+(?:\.\d+)?\s*$/.test(after) ? Number(after) * 1000 : Date.parse(after) - now;
  // Milliseconds since 1970 at OpenRouter. Some other services send seconds.
  if (!(ms > 0) && reset > 0) ms = (reset < 1e11 ? reset * 1000 : reset) - now;
  return ms > 0 ? Math.min(ms, DAY) : 20_000;
}

export class Pace {
  private sent: number[] = []; private blocked = new Map<string, number>(); private now: () => number;
  constructor(now: () => number = Date.now) { this.now = now; }
  /** Throws when it is too early, before anything is sent. */
  ask(model: string, free: boolean): void {
    const now = this.now(), until = this.blocked.get(model) ?? 0; if (until > now) throw tooEarly(until - now);
    this.sent = this.sent.filter((t) => now - t < MINUTE && t <= now); if (free && this.sent.length >= FREE_PER_MINUTE) throw tooEarly(MINUTE - (now - this.sent[0]!));
    this.sent.push(now);
  }
  refused(model: string, wait: number): ModelError { this.blocked.set(model, this.now() + wait); return tooEarly(wait); }
}
const tooEarly = (ms: number) => new ModelError('limit', `The online model needs a rest. Try again in ${words(ms)}, or switch to “On this laptop” in Settings.`);

const all = new Map<string, Pace>();
/** One account shares one pace, whatever asks. */
export function paceFor(account: string): Pace { let p = all.get(account); if (!p) all.set(account, (p = new Pace())); return p; }
