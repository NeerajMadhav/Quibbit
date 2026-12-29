/**
 * Registers the keyboard shortcuts that work in every app. A new one is tried before it is saved, so Settings never shows keys that do nothing.
 * While someone presses new keys in Settings, the old ones pause. Otherwise they would act instead of being read.
 */
import type { KeyName, KeyState } from '../shared/types.ts';
import { log } from './log.ts';

export interface Register { register(keys: string, act: () => void): boolean; unregister(keys: string): void }
/** Settings could close in the middle of choosing, so a pause always ends by itself. */
const PAUSE = 20_000;

export class Keys {
  private now: Record<KeyName, string> = { openKeys: '', talkKeys: '' }; private works: KeyState = { openKeys: false, talkKeys: false }; private timer: ReturnType<typeof setTimeout> | null = null; private to: Register; private acts: Record<KeyName, () => void>;
  constructor(to: Register, acts: Record<KeyName, () => void>) { this.to = to; this.acts = acts; }
  get state(): KeyState { return { ...this.works }; }

  private put(name: KeyName, keys: string): boolean {
    // Some systems throw for keys they cannot use, instead of saying no.
    let ok = false; try { ok = Boolean(keys) && this.to.register(keys, () => this.acts[name]()); } catch { ok = false; } this.now[name] = keys; this.works[name] = ok; return ok;
  }
  private drop(name: KeyName): void { if (this.works[name]) this.to.unregister(this.now[name]); this.works[name] = false; }
  /** At the start. Keys that another program has stay chosen, and Settings says that they do not work. */
  begin(chosen: Record<KeyName, string>): void { for (const name of ['openKeys', 'talkKeys'] as const) if (!this.put(name, chosen[name]) && chosen[name]) log('warn', 'shortcut-taken', { name }); }
  /** Tries keys again that another program had. After a start or sleep that program may be gone. */
  retry(): void { if (this.timer) return; for (const name of ['openKeys', 'talkKeys'] as const) if (!this.works[name] && this.now[name]) this.put(name, this.now[name]); }
  /** Throws with a reason when the new keys cannot be used, and then the old ones keep working. */
  change(next: Partial<Record<KeyName, string>>): void {
    this.pause(false); for (const name of ['openKeys', 'talkKeys'] as const) {
      const keys = next[name], old = this.now[name]; if (keys === undefined || keys === old) continue;
      if (keys && keys === this.now[name === 'openKeys' ? 'talkKeys' : 'openKeys']) throw new Error('I already use those keys for something else. Try others.');
      this.drop(name); if (!this.put(name, keys) && keys) { this.put(name, old); throw new Error('Another program already uses those keys. Try others.'); }
    }
  }
  pause(on: boolean): void {
    if (this.timer) clearTimeout(this.timer); else if (!on) return; const names = ['openKeys', 'talkKeys'] as const;
    if (on) { for (const n of names) this.drop(n); this.timer = setTimeout(() => this.pause(false), PAUSE); } else { this.timer = null; for (const n of names) this.put(n, this.now[n]); }
  }
}
