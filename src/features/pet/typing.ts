/**
 * Notices that someone is typing or scrolling in any app, so the otter can keep out of the way.
 * It never sees keys, text or which app it is. It only knows two things: how long ago the computer was used at all, and where the pointer is.
 * Used just now while the pointer rests can only be the keyboard, a click or the wheel. Going on for a moment, it is work.
 */
export interface Spot { x: number; y: number }
/** The pointer rests this long before anything counts, it has to go on this long, and a break up to this long still belongs to it. All in milliseconds. */
const RESTS = 1300, STARTS = 1500, GAP = 3000, PAUSE = 40_000;

export class Hands {
  private at: Spot = { x: 0, y: 0 }; private moved = 0; private began = 0; private last = 0; private busy = false;
  /** `idle` is in whole seconds, as the system gives it. Returns true from soon after someone starts until a real break. */
  feel(now: number, pointer: Spot, idle: number): boolean {
    if (Math.hypot(pointer.x - this.at.x, pointer.y - this.at.y) > 2) { this.at = { ...pointer }; this.moved = now; }
    if (idle < 1 && now - this.moved > RESTS) { if (now - this.last > GAP) this.began = now; this.last = now; if (now - this.began >= STARTS) this.busy = true; }
    if (this.busy && now - this.last > PAUSE) this.busy = false; return this.busy;
  }
  /** Called or tapped: now they want it near. */
  forget(): void { this.busy = false; this.began = this.last = 0; }
}
