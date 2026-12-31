/**
 * Who writes down what was said: the first listener that works, best one first. The next one is opened only when it is needed, so it costs no memory before.
 * A caller may name another one to go first, for work it does better. The next one takes over for good when the one before cannot start or breaks, and for one sentence when that one heard nothing in clear speech.
 */
export type Hear = (samples: Float32Array) => string;
export interface Listener { name: string; open: () => Hear }
/** Seconds of speech from which "nothing" is hard to believe. A cough or a click is shorter. */
const SURE = 1.2;

export class Listeners {
  private opened = new Map<string, Hear>(); private broken = new Set<string>(); private list: Listener[]; private tell: (name: string, why: string) => void;
  /** `tell` hears about a problem with a listener. It never gets anything that was said. */
  constructor(list: Listener[], tell: (name: string, why: string) => void) { this.list = list; this.tell = tell; }
  /** Opens the best one that works, so the first sentence need not wait. Throws when none does. */
  begin(first?: string): string { for (const l of this.order(first)) if (this.get(l)) return l.name; throw new Error('No listener could start.'); }
  hear(samples: Float32Array, seconds: number, first?: string): string {
    let heard = false;
    for (const l of this.order(first)) {
      const hear = this.get(l); if (!hear) continue;
      try { const text = hear(samples); heard = true; if (text.trim() || seconds < SURE) return text; } catch (error) { this.drop(l, error); }
    }
    if (!heard) throw new Error('No listener is working.'); return '';
  }
  private order(first?: string): Listener[] { return [...this.list].sort((a, b) => Number(b.name === first) - Number(a.name === first)); }
  private get(l: Listener): Hear | null { if (this.broken.has(l.name)) return null; let h = this.opened.get(l.name); if (!h) try { h = l.open(); this.opened.set(l.name, h); } catch (error) { this.drop(l, error); return null; } return h; }
  private drop(l: Listener, error: unknown): void { this.broken.add(l.name); this.opened.delete(l.name); this.tell(l.name, String(error).slice(0, 160)); }
}
