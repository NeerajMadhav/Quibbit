/** The vine it swings on. Pure numbers, no drawing, so it can be tested. */
import { GRAVITY } from '../../shared/body.ts';

/** The vine is a real pendulum: a longer one swings slower. It pumps with its legs until it swings nicely, and comes to rest by itself. */
export class Swing {
  angle = 0; private speed = 0;
  step(seconds: number, length: number, pumping: boolean, most = 0.32): void {
    for (let left = Math.min(seconds, 0.2); left > 0; left -= 0.016) {
      const t = Math.min(left, 0.016), pull = GRAVITY / Math.max(1, length), energy = this.speed ** 2 / 2 + pull * (1 - Math.cos(this.angle)), full = pull * (1 - Math.cos(most));
      if (pumping && energy < full) this.speed += (Math.sign(this.speed) || 1) * 0.9 * t;
      this.speed -= (pull * Math.sin(this.angle) + this.speed * (pumping ? 0.05 : 2.4)) * t; this.angle += this.speed * t;
    }
    if (!pumping && Math.abs(this.angle) < 0.01 && Math.abs(this.speed) < 0.03) this.angle = this.speed = 0;
  }
  get still(): boolean { return this.angle === 0 && this.speed === 0; }
}
