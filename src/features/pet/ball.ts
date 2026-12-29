/**
 * The ball as a real thing in the otter's world. It lies where it was left, and only moves when something moves it: gravity, a kick, a bump or your hand.
 * Pure numbers in screen points, no drawing, so every rule can be tested. `x` is its middle, `y` its lowest point.
 */
import { BALL, FRAME_W, GRAVITY, SIZE } from '../../shared/body.ts';

/** Where the ball may be: the screen it is on. */
export interface Room { left: number; right: number; floor: number; top: number }
/** What acts on it now. */
export interface Touch {
  /** The otter playing with it: where the ball should come down, and which way the otter looks. */ play?: { x: number; way: 1 | -1 } | null;
  /** The otter running or sliding along the floor. */ bump?: { x: number; speed: number } | null;
  /** The otter resting on the floor. `room` is how far from its middle the ball should lie, in drawn pixels, so neither hides the other. */ rest?: { x: number; room: number } | null;
  /** How loud the person speaks while the microphone is on, from 0 to 1. */ loud?: number;
}
const BOUNCE = 0.6, FRICTION = 190, AWAY = 0.16, between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
/** How far in front of the otter it plays with the ball, in drawn pixels. */
export const REACH = SIZE / 2 + BALL * 0.4;
/** Beside its tail, and beside the largest toy. */
export const BESIDE = REACH + 1, CLEAR = (FRAME_W + BALL) / 2;

export class Ball {
  x = 0; y = 0; vx = 0; vy = 0; angle = 0; scale = 2; /** Moving by itself, so it has to be watched closely. */ moving = false; /** Counts the kicks. */ kicks = 0; private rested = 0; private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; }
  private get radius(): number { return (BALL * this.scale) / 2; }
  /** In a hand it goes where the hand goes. */
  hold(x: number, y: number): void { this.angle += (x - this.x) / this.radius; this.x = x; this.y = y; this.vx = this.vy = 0; this.moving = true; }
  toss(vx: number, vy: number): void { this.vx = between(vx, -1500, 1500); this.vy = between(vy, -1400, 1000); this.moving = true; }
  /** A small jump, so you see that it noticed you. */
  hop(height = 9 * this.scale): void { if (this.vy === 0) { this.vy = -Math.sqrt(2 * GRAVITY * height); this.moving = true; } }
  /** Slows this roll down less than the floor does, so a long way needs no hard push. */ private drag = FRICTION;
  /** Rolls to a place on the floor and stops there, never faster than `most`. */
  roll(to: number, most = 1500): void { const way = to - this.x, v = Math.min(most, Math.sqrt(2 * FRICTION * Math.abs(way))); if (!way) return; this.drag = (v * v) / (2 * Math.abs(way)); this.vx = Math.sign(way) * v; this.moving = true; }
  /** Straight to the floor, for people who asked their computer for less movement. */
  settle(room: Room): void { this.x = between(this.x, room.left + this.radius, room.right - this.radius); this.y = room.floor; this.vx = this.vy = 0; this.moving = false; }

  step(seconds: number, room: Room, touch: Touch = {}): void { for (let left = Math.min(seconds, 0.2); left > 0; left -= 0.016) this.move(Math.min(left, 0.016), room, touch); }
  private move(t: number, room: Room, { play, bump, rest, loud = 0 }: Touch): void {
    const r = this.radius, was = this.x; if (!this.vx || bump || play || this.vy) this.drag = FRICTION;
    if (this.y < room.floor || this.vy < 0) {
      this.vy += GRAVITY * t; this.y += this.vy * t; this.rested = 0; if (this.y - 2 * r < room.top) { this.y = room.top + 2 * r; this.vy = Math.max(0, this.vy); }
      if (this.y >= room.floor) { this.y = room.floor; this.vy = this.vy > 90 ? -this.vy * BOUNCE : 0; this.vx *= 0.92; }
    } else {
      this.y = room.floor; this.vy = 0; this.rested += t; this.vx = Math.abs(this.vx) <= this.drag * t ? 0 : this.vx - Math.sign(this.vx) * this.drag * t;
      // Running into it pushes it along, faster than the otter, so it rolls ahead.
      const ahead = bump ? (this.x - bump.x) * Math.sign(bump.speed) : -1;
      if (bump && ahead > 0 && ahead < REACH * this.scale && Math.abs(this.vx) < Math.abs(bump.speed)) { this.vx = bump.speed * 1.35; this.vy = -120; }
      else if (play && this.rested > 0.12 && Math.abs(this.x - play.x) < REACH * this.scale * 0.6) {
        this.kicks++;
        // Mostly it keeps the ball up. Now and then a kick goes too far, and then it has to run after it.
        if (this.random() < AWAY) { this.vx = play.way * (230 + this.random() * 260); this.vy = -(150 + this.random() * 250); }
        else { const up = Math.sqrt(2 * GRAVITY * this.scale * (13 + this.random() * 17)); this.vy = -up; this.vx = (play.x - this.x) / ((2 * up) / GRAVITY); }
      } else if (rest && !this.vx && Math.abs(this.x - rest.x) < rest.room * this.scale - 1.5) {
        // It rolls to its place beside the otter, with just enough speed to stop there. Without room on that side it goes to the other.
        const far = rest.room * this.scale, side = this.x < rest.x ? -1 : 1, fits = (s: number) => rest.x + s * far >= room.left + r && rest.x + s * far <= room.right - r, to = rest.x + (fits(side) || !fits(-side) ? side : -side) * far;
        const goal = between(to, room.left + r, room.right - r) - this.x; if (Math.abs(goal) > 1) this.vx = Math.sign(goal) * Math.sqrt(2 * FRICTION * Math.abs(goal));
      } else if (loud > 0.12 && this.rested > 0.05) this.vy = -Math.sqrt(2 * GRAVITY * this.scale * (1 + loud * 7));
    }
    this.x += this.vx * t; if (this.x < room.left + r || this.x > room.right - r) { this.x = between(this.x, room.left + r, room.right - r); this.vx *= -BOUNCE; }
    this.angle += (this.x - was) / r; this.moving = this.y < room.floor || this.vy !== 0 || this.vx !== 0 || Boolean(play);
  }
}
