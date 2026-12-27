/**
 * The ball game between the person and the otter. It notices the ball in your hand, runs after it, reaches and jumps for it,
 * catches it, holds it in both paws, and throws it back to you. Real otters handle things between their front paws and love a chase.
 * Pure rules without a screen, so they can be tested. behaviour.ts decides when there is time to play; this decides how.
 */
import { GRAVITY } from '../../shared/body.ts';
import type { PetMood } from '../../shared/types.ts';

/** The ball as the otter sees it. `y` is its lowest point. */
export interface Seen { x: number; y: number; vx: number; vy: number; /** In the person's hand. */ held: boolean; /** The pointer is on it. */ over: boolean; /** How tall the otter's drawing is, in screen points. */ size: number }
export interface Me { x: number; y: number; energy: number; left: number; right: number; pointer: number | null; /** Asked for less movement, so it only looks and reaches. */ calm: boolean; random: () => number }
/** What the otter does in this step. `leap` is the speed upwards of a jump. */
export interface Move { mood: PetMood; x: number; facing?: 1 | -1; moving: boolean; leap?: number; caught?: boolean }

/** In otter sizes: how far it notices the ball, how high it reaches standing, how high it can jump, and how near is close enough. */
const NOTICE = 7, REACH = 0.92, JUMP = 2.6, CLOSE = 0.42;
/** It plays this long without a catch before it needs a breath, and rests this long. */
const STAMINA = 22, PANT = 3;
const RUN = 330, WALK = 95, EFFORT = 900;

export class BallGame {
  /** It has the ball in its paws. */ holding = false; private left = 0; private pace = 0; private tired = 0; private pant = 0; private wait = 0; private was = false; private hovered = 0;
  /** How much longer it goes for a ball that was let go. */ private keen = 0; private mine = false; private missed = false; private throwing: { vx: number; vy: number } | null = null;

  /** It has the ball or is after it. */
  get on(): boolean { return this.holding || this.keen > 0; }
  /** It would like to play by itself, so it gets the ball and brings you into the game. */
  want(): void { this.keen = 12; this.mine = false; this.missed = false; }
  /** Something more important came up. The ball falls where it is. */
  drop(): void { this.holding = false; this.pace = 0; this.keen = 0; this.was = false; }
  /** The throw it just made, once. */
  thrown(): { vx: number; vy: number } | null { const t = this.throwing; this.throwing = null; return t; }
  /** Touches the ball while it jumps, runs or stands. */
  touches(b: Seen, x: number, y: number): boolean { const up = (y - b.y) / b.size; return Math.abs(b.x - x) < b.size * CLOSE && up > -0.1 && up < REACH; }
  private grab(me: Me, b: Seen): Move { this.holding = true; this.keen = 0; this.tired = 0; this.missed = false; this.left = 1.8 + me.random() * 2; this.pace = 0; return { mood: 'hold', x: me.x, facing: b.x < me.x ? -1 : 1, moving: true, caught: true }; }

  /** Returns what to do now, or null when there is nothing to play. */
  play(s: number, b: Seen, me: Me): Move | null {
    const dx = b.x - me.x, far = Math.abs(dx) / b.size, up = (me.y - b.y) / b.size, facing: 1 | -1 | undefined = Math.abs(dx) > 6 ? (dx > 0 ? 1 : -1) : undefined, stand = (mood: PetMood): Move => { this.pace = 0; return { mood, x: me.x, facing, moving: false }; };
    if (b.held) { this.mine = false; this.missed = false; } else if (this.was && !this.holding) this.keen = far < NOTICE * 1.6 && me.random() < 0.35 + me.energy ? 9 : 0;
    this.was = b.held;
    if (this.holding) return this.keep(s, b, me);
    if (this.pant > 0) { this.pant -= s; this.keen = 0; return b.held || b.over ? stand('sit') : null; }
    if (b.held) {
      this.hovered = 0; if (far > NOTICE || up > NOTICE) { this.tired = Math.max(0, this.tired - s); return null; }
      if ((this.tired += s) > STAMINA * (0.5 + me.energy)) { this.tired = 0; this.pant = PANT; return stand('sit'); }
      if (far > CLOSE) return me.calm ? stand('ready') : this.go(s, b.x, b.size, me, far > 1.1 || Math.abs(this.pace) > WALK * 1.1 ? 'run' : 'walk');
      // Right under the ball: pat it when it is low, jump when it is higher, and stretch when even a jump is too short.
      if (up < REACH || me.calm) return stand('reach'); if ((this.wait -= s) > 0) return stand('ready'); if (up > JUMP + REACH) return stand('reach');
      this.wait = 0.45 + me.random() * 0.9; return { mood: 'reach', x: me.x, facing, moving: true, leap: Math.sqrt(2 * GRAVITY * b.size * (up - REACH * 0.6)) };
    }
    if (this.keen > 0) {
      this.keen -= s; if (me.calm) return null; if (this.mine) { this.keen = 0; return null; }
      if (this.touches(b, me.x, me.y)) {
        // A fast ball sometimes slips through its paws. That is part of the fun, and it goes on trying.
        if (Math.hypot(b.vx, b.vy) < 420 || (!this.missed && me.random() < 0.55 + me.energy * 0.35)) return this.grab(me, b); this.missed = true;
      } else this.missed = false;
      const h = Math.max(0, me.y - b.y), t = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * GRAVITY * h))) / GRAVITY, land = h > 4 ? b.x + b.vx * t : b.x + b.vx * 0.25, to = Math.max(me.left, Math.min(me.right, land)), gap = Math.abs(to - me.x);
      if (gap > b.size * CLOSE * 0.7) return this.go(s, to, b.size, me, 'run'); return stand(h > b.size * 0.3 ? 'reach' : 'ready');
    }
    if (b.over && far < NOTICE && up < 1.5) {
      // Your hand on the ball means that something is about to happen. After a while with nothing, it loses interest.
      this.hovered += s; if (this.hovered > 9 || this.hovered < 0.15) return null; return far > 1.6 && !me.calm ? this.go(s, b.x - Math.sign(dx) * b.size * 1.3, b.size, me, 'walk') : stand('ready');
    }
    if (!b.over) this.hovered = 0; this.pace = 0; return null;
  }

  /** Proud of its catch. Then it throws the ball to where your pointer is, or keeps it to play with. */
  private keep(s: number, b: Seen, me: Me): Move {
    const to = me.pointer === null ? null : me.pointer - me.x; this.left -= s; const facing: 1 | -1 | undefined = to !== null && Math.abs(to) > 20 ? (to > 0 ? 1 : -1) : undefined;
    if (b.held) { this.holding = false; return { mood: 'surprised', x: me.x, facing, moving: true }; }
    if (this.left > 0) return { mood: 'hold', x: me.x, ...(facing ? { facing } : {}), moving: true };
    this.holding = false; this.mine = true; this.keen = 0; const way = facing ?? (me.x - me.left > me.right - me.x ? -1 : 1), height = b.size * (1.3 + me.random() * 0.8), wide = Math.max(b.size * 1.5, Math.min(b.size * 5, Math.abs(to ?? b.size * 2.5))), vy = Math.sqrt(2 * GRAVITY * height);
    this.throwing = { vx: (way * wide * GRAVITY) / (2 * vy), vy: -vy }; return { mood: 'reach', x: me.x, facing: way, moving: true };
  }
  /** Speeds up and slows down like everything else it does. */
  private go(s: number, to: number, size: number, me: Me, mood: 'run' | 'walk'): Move {
    const gap = to - me.x, way = Math.sign(gap), most = mood === 'run' ? RUN * (0.7 + me.energy * 0.5) * (size / 104) : WALK * (size / 104); if (way * this.pace < 0) this.pace = 0;
    const speed = Math.min(most, Math.abs(this.pace) + EFFORT * s, Math.sqrt(2 * EFFORT * Math.abs(gap)) + 5); this.pace = way * speed; const x = Math.max(me.left, Math.min(me.right, Math.abs(gap) <= speed * s ? to : me.x + this.pace * s));
    return Math.abs(x - me.x) < 0.01 ? { mood: 'ready', x, facing: way < 0 ? -1 : 1, moving: false } : { mood, x, facing: way < 0 ? -1 : 1, moving: true };
  }
}
