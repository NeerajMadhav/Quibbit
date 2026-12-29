/**
 * What makes each thing and each look special: how the otter moves with it, how a friend moves by itself, how it celebrates each kind
 * of success, the little habit of each season, and what it leaves behind when it walks. Only numbers and small shapes; otter.ts draws the otter.
 * To add a toy, add its line to ANTICS. A test checks that every toy has one and that no two move the same.
 */
import type { Look } from '../../shared/types.ts';
import { C, EYE, FOAM, GOLD, Grid, SCARF, WATER, WHITE, type Point } from './grid.ts';

type Eyes = 'open' | 'closed' | 'happy' | 'wide' | 'up' | 'side' | 'sleepy' | 'down' | 'heart' | 'star' | 'puppy';
type Mouth = 'smile' | 'small' | 'open' | 'big' | 'tongue' | 'wavy';
/** What is different from the usual pose. `x` and `y` move the head; `lift` is a jump. */
export interface Pose { l?: Point; r?: Point; lift?: number; kick?: number; x?: number; y?: number; tilt?: number; eyes?: Eyes; mouth?: Mouth }
export interface Antic { /** How far the toy is from its usual place. A held one takes the paws with it. */ toy?: (t: number) => Point; me?: (t: number) => Pose; /** Drawn last, without an outline. */ more?: (g: Grid, t: number) => void }

const sin = Math.sin, up = (t: number, s: number, high: number) => Math.round(Math.abs(sin(t * s)) * high), sway = (t: number, s: number, far: number) => Math.round(sin(t * s) * far);
/** From 0 to 1 and round again, `every` seconds. */
const lap = (t: number, every: number) => (((t % every) + every) % every) / every;
/** One smooth hill inside a lap, between two moments. */
const hill = (q: number, from: number, to: number) => (q < from || q > to ? 0 : sin(((q - from) / (to - from)) * Math.PI));
const puffs = (g: Grid, t: number, x: number, y: number, c: number, way = 1) => { for (let i = 0; i < 3; i++) { const q = lap(t + i * 0.3, 0.9); g.oval(x + way * q * 8, y - q * 2 + (i - 1) * q * 2, 0.4 + q, 0.4 + q * 0.7, c); } };
const heart = (g: Grid, x: number, y: number, c = SCARF) => g.dots([[-1, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]], c, Math.round(x), Math.round(y));
const plus = (g: Grid, x: number, y: number, c: number) => g.dots([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], c, Math.round(x), Math.round(y));

export const ANTICS: Record<string, Antic> = {
  // Winter: warm paws and slippery fun
  'winter.cocoa': { me: (t) => (lap(t, 4) < 0.4 ? { eyes: 'closed', mouth: 'small', y: 1 } : { tilt: sway(t, 1.2, 1) }), more: (g, t) => { if (lap(t, 4) < 0.35) puffs(g, t, 32, 24, WHITE); } },
  'winter.snowball': { toy: (t) => [-sway(t, 5, 2), -up(t, 2.5, 3)], me: (t) => ({ kick: sway(t, 5, 3), tilt: sway(t, 5, 1) }) },
  'winter.sledge': { toy: (t) => [Math.round(-8 * hill(lap(t, 3), 0.1, 0.9)), 0], me: (t) => { const k = hill(lap(t, 3), 0.1, 0.9); return { lift: Math.round(k * 7), l: [12, 24], r: [38, 26], eyes: k > 0.3 ? 'wide' : 'happy', mouth: 'big' }; }, more: (g, t) => { const q = lap(t, 3); if (q > 0.2 && q < 0.9) for (let i = 0; i < 4; i++) g.set(50 - i, 47 - ((t * 20 + i * 3) % 6), WHITE); } },
  'winter.globe': { toy: (t) => (lap(t, 4) < 0.3 ? [sway(t, 26, 2), 0] : [0, -Math.round(2 * hill(lap(t, 4), 0.3, 1))]), me: (t) => (lap(t, 4) < 0.3 ? { eyes: 'happy', mouth: 'big' } : { eyes: 'down', mouth: 'open', y: 1 }) },
  'winter.pine': { me: (t) => { const q = Math.floor(t * 1.4) % 3; return { r: [43, [36, 26, 17][q]!], l: [18, 36 - q * 3], eyes: q === 2 ? 'up' : 'side', mouth: q === 2 ? 'tongue' : 'smile' }; } },
  'winter.penguin': { toy: (t) => { const q = lap(t, 6); return q < 0.55 ? [sway(t, 7, 2), 0] : [Math.round(-9 * hill(q, 0.55, 1)), 0]; }, me: (t) => (lap(t, 6) < 0.55 ? { x: sway(t, 7, 2), tilt: sway(t, 7, 1), kick: sway(t, 7, 3), l: [14, 40], r: [38, 40], mouth: 'smile', lift: 0 } : { l: [13, 25], r: [39, 25], eyes: 'happy', mouth: 'big', lift: up(t, 7, 3) }) },
  'winter.cookie': { toy: (t) => [0, sway(t, 16, 1)], me: (t) => ({ eyes: lap(t, 3) > 0.8 ? 'happy' : 'down', mouth: sin(t * 16) > 0 ? 'open' : 'small' }) },
  // Spring: growing, flying and sniffing
  'spring.can': { toy: (t) => [sway(t, 1.5, 2), up(t, 1.5, 3)], me: (t) => ({ eyes: 'side', mouth: 'smile', x: 1, tilt: sway(t, 1.5, 1) }), more: (g, t) => { const k = Math.min(1, t / 9), y = 50 - Math.round(k * 7); g.line(47, 50, 47, y, C.green); if (k > 0.4) g.dots([[46, y + 2], [48, y + 1]], C.lime); if (k > 0.75) { plus(g, 47, y - 1, C.rose); g.set(47, y - 1, C.yellow); } } },
  'spring.tulip': { me: (t) => { const q = lap(t, 5); return q < 0.55 ? { x: Math.round(5 * hill(q, 0, 0.6)), y: Math.round(4 * hill(q, 0, 0.6)), eyes: 'closed', mouth: 'smile', lift: 0 } : q < 0.7 ? { eyes: 'closed', mouth: 'open', y: -2, lift: 0 } : { y: 3, eyes: 'closed', mouth: 'big', lift: 1 }; }, more: (g, t) => { const q = lap(t, 5); if (q > 0.7 && q < 0.88) puffs(g, t * 2, 26, 26, FOAM); } },
  'spring.kite': { toy: (t) => [sway(t, 1.1, 2), -Math.round(3 * hill(lap(t, 4), 0.4, 0.9))], me: (t) => ({ lift: Math.round(6 * hill(lap(t, 4), 0.4, 0.9)), kick: lap(t, 4) > 0.4 ? sway(t, 14, 3) : 0, eyes: 'up', mouth: lap(t, 4) > 0.4 ? 'open' : 'smile' }) },
  'spring.bubbles': { toy: (t) => [0, sway(t, 1.8, 2)], me: (t) => (lap(t, 3.5) < 0.6 ? {} : { eyes: 'up', mouth: 'big', l: [15, 22], lift: up(t, 8, 2) }) },
  'spring.dandelion': { me: (t) => { const q = lap(t, 5); return q < 0.45 ? { eyes: 'closed', mouth: 'smile', y: -1 } : { eyes: 'closed', mouth: 'small', x: 2, y: 1, tilt: 1 }; }, more: (g, t) => { if (lap(t, 5) < 0.45) heart(g, 10, 9 - up(t, 3, 2), C.pink); } },
  'spring.nest': { toy: (t) => [sway(t, 1.4, 2), 0], me: (t) => ({ x: sway(t, 1.4, 1), eyes: lap(t, 5) > 0.75 ? 'wide' : 'closed', mouth: 'small', tilt: sway(t, 1.4, 1) }), more: (g, t) => { if (lap(t, 5) > 0.75) { g.oval(26, 31, 1.8, 1.8, C.yellow); g.set(25, 31, EYE); g.set(28, 31, C.orange); } } },
  'spring.strawberry': { toy: (t) => [0, -Math.round(20 * hill(lap(t, 3), 0.3, 0.75))], me: (t) => { const q = lap(t, 3); return q > 0.25 && q < 0.78 ? { eyes: 'up', mouth: 'big', y: 2 } : { eyes: 'happy', mouth: sin(t * 9) > 0 ? 'small' : 'smile' }; } },
  'spring.chick': { toy: (t) => { const q = lap(t, 4); return q < 0.5 ? [0, up(t, 12, 2)] : [Math.round(-5 * hill(q, 0.5, 1)), -Math.round(9 * Math.abs(sin((q - 0.5) * 4 * Math.PI)))]; }, me: (t) => (lap(t, 4) < 0.5 ? { r: [42, 45], y: 4, eyes: 'side', mouth: 'smile', lift: 0 } : { eyes: 'happy', mouth: 'big', tilt: 1, lift: 0 }), more: (g, t) => { if (lap(t, 4) < 0.5) g.dots([[36, 50], [34, 50], [38, 49]], C.yellow); } },
  // Summer: heat, sand and waves
  'summer.icecream': { toy: (t) => [0, -up(t, 3, 2)], me: (t) => (lap(t, 5) > 0.78 ? { eyes: 'wide', mouth: 'wavy', x: sway(t, 30, 1) } : { eyes: 'happy', mouth: 'tongue', tilt: sway(t, 3, 1) }), more: (g, t) => { if (lap(t, 5) > 0.78) for (const x of [14, 38]) plus(g, x, 5, C.sky); } },
  'summer.watermelon': { toy: (t) => [sway(t, 3, 5), 0], me: (t) => ({ eyes: 'closed', mouth: 'open', x: -sway(t, 3, 1) }), more: (g, t) => { for (let i = 0; i < 2; i++) { const q = lap(t + i * 0.6, 1.2); g.set(32 + q * 14, 24 - sin(q * Math.PI) * 9 + q * 10, C.black); } } },
  'summer.coconut': { toy: (t) => [sway(t, 2.4, 3), 0], me: (t) => ({ x: sway(t, 2.4, 3), tilt: sway(t, 2.4, 1), kick: sway(t, 2.4, 2), eyes: 'closed', mouth: 'smile' }) },
  'summer.beachball': { toy: (t) => [Math.round(-16 + sin(t * 2.5) * 2), Math.round(-26 + 22 * sin(((t * 0.8) % 1) * Math.PI) - up(t, 3.2, 3))], me: (t) => ({ l: [11, 27], r: [41, 27], eyes: 'up', mouth: 'big', y: 3 + up(t, 3.2, 1), kick: sway(t, 6, 2) }) },
  'summer.castle': { me: (t) => ({ r: [44, 38 + up(t, 6, 5)], l: [34, 43 - up(t, 6, 5)], y: 3, eyes: 'side', mouth: 'tongue', lift: 0 }), more: (g, t) => { for (let i = 0; i < 3; i++) g.set(36 + i * 4, 48 - ((t * 9 + i * 2) % 5), C.sand); } },
  'summer.surfboard': { toy: (t) => [0, -up(t, 1.6, 2)], me: (t) => ({ l: [10, 27 + sway(t, 3, 4)], r: [42, 27 - sway(t, 3, 4)], x: sway(t, 3, 3), tilt: sway(t, 3, 1), lift: 1, eyes: 'open', mouth: 'big' }), more: (g, t) => { for (let x = 0; x < 52; x++) { const y = 50 + Math.round(sin(x * 0.4 - t * 5)); g.set(x, y, WATER); if (y < 50) g.set(x, y, FOAM); } } },
  'summer.fan': { toy: (t) => [sway(t, 9, 2), 0], me: () => ({ eyes: 'closed', mouth: 'tongue', y: 1 }), more: (g, t) => { const q = lap(t, 1.6); g.oval(12, 12 + q * 12, 1, 1.4, WATER); } },
  'summer.crab': { toy: (t) => { const q = lap(t, 4); return q < 0.7 ? [Math.round(-4 + 5 * sin(t * 6)), 0] : [-8, -1]; }, me: (t) => (lap(t, 4) < 0.7 ? { eyes: 'side', mouth: 'smile', r: [38, 30], lift: 0 } : { eyes: 'wide', mouth: 'big', l: [12, 22], r: [39, 21], lift: 5, kick: sway(t, 20, 3) }), more: (g, t) => { if (lap(t, 4) >= 0.7) for (const [x, y] of [[33, 40], [35, 42], [32, 43]] as const) g.set(x, y, GOLD); } },
  // Rainy: splashing and staying dry
  'rainy.umbrella': { toy: (t) => [sway(t, 3, 1), 0], me: (t) => ({ lift: up(t, 3, 3), kick: sway(t, 3, 4), x: sway(t, 3, 1) }), more: (g, t) => { for (let i = 0; i < 6; i++) g.set((i * 9 + 3) % 52, (t * 40 + i * 13) % 50 < 12 ? 50 : (t * 40 + i * 13) % 50, WATER); } },
  'rainy.bigleaf': { toy: (t) => [0, Math.round(3 * hill(lap(t, 4), 0, 0.6))], me: (t) => (lap(t, 4) < 0.6 ? { y: Math.round(3 * hill(lap(t, 4), 0, 0.6)), eyes: 'closed', mouth: 'small', x: sway(t, 28, 1) } : { eyes: 'up', mouth: 'open', x: 2, tilt: 1 }) },
  'rainy.boat': { toy: (t) => [Math.round(-5 + 6 * lap(t, 4)), 0], me: (t) => (lap(t, 4) < 0.5 ? { x: 3, y: 4, eyes: 'closed', mouth: 'small', lift: 0, r: [35, 40] } : { eyes: 'side', mouth: 'big', r: [41, 20], lift: 0 }), more: (g, t) => { if (lap(t, 4) < 0.5) puffs(g, t, 27, 30, FOAM); } },
  'rainy.puddle': { toy: () => [-4, 0], me: (t) => { const h = up(t, 3.4, 9); return { lift: h, kick: h > 4 ? 0 : sway(t, 20, 2), l: [12, 26 - Math.round(h / 3)], r: [40, 26 - Math.round(h / 3)], eyes: h > 3 ? 'happy' : 'closed', mouth: 'big' }; } },
  'rainy.tea': { toy: (t) => [0, -Math.round(sin(t * 0.8))], me: (t) => { const bow = hill(lap(t, 6), 0.7, 1); return bow ? { y: Math.round(5 * bow), eyes: 'closed', mouth: 'smile' } : { eyes: 'closed', mouth: 'small' }; } },
  'rainy.corn': { toy: (t) => { const q = lap(t, 2.4); return [Math.round(q < 0.85 ? 6 - (q / 0.85) * 12 : -6 + ((q - 0.85) / 0.15) * 12), 0]; }, me: (t) => ({ eyes: 'down', mouth: sin(t * 18) > 0 ? 'big' : 'small' }), more: (g, t) => { if (lap(t, 2.4) > 0.85) g.dots([[40, 8], [41, 7], [41, 9], [42, 8]], GOLD); } },
  'rainy.frog': { toy: (t) => { const q = lap(t, 3.2); return [Math.round(-10 * hill(q, 0.1, 0.9)), -Math.round(20 * Math.abs(sin(Math.min(1, q / 0.9) * 2 * Math.PI)))]; }, me: (t) => { const q = lap(t + 0.5, 3.2); return { lift: Math.round(6 * Math.abs(sin(q * 2 * Math.PI))), l: [14, 38], r: [38, 38], eyes: 'happy', mouth: 'big', kick: 2 }; }, more: (g, t) => { const x = 12 + sin(t * 4) * 6, y = 6 + sin(t * 7) * 3; g.set(x, y, EYE); g.set(x + 1, y - 1, FOAM); } },
  'rainy.snail': { toy: (t) => [Math.round(2 - Math.min(1, t / 11) * 9), 0], me: (t) => { const q = lap(t, 6); return q < 0.6 ? { l: [18, 28], y: 2, x: -2, tilt: -1, eyes: 'sleepy', mouth: 'small', lift: 0 } : { l: [15, 24], r: [40, 30], eyes: 'happy', mouth: 'open', lift: 0 }; }, more: (g, t) => { for (let x = 52 - Math.round(Math.min(1, t / 11) * 9); x < 52; x++) g.set(x, 51, C.lilac); } },
  // Autumn: rustling, nibbling and glowing
  'autumn.pumpkin': { me: (t) => (lap(t, 4) < 0.5 ? { y: 6, l: [22, 26], r: [31, 26], eyes: 'closed', mouth: 'small', lift: 0 } : { l: [12, 18], r: [40, 18], eyes: 'wide', mouth: 'big', lift: 4 }), more: (g, t) => { if (lap(t, 4) >= 0.5) for (const x of [6, 46]) { g.line(x, 6, x, 9, SCARF); g.set(x, 11, SCARF); } } },
  'autumn.leafpile': { toy: (t) => [-Math.round(8 * hill(lap(t, 3), 0.3, 1)), 0], me: (t) => { const h = hill(lap(t, 3), 0, 0.5); return { lift: Math.round(h * 10), l: [11, 20], r: [41, 20], eyes: h > 0.2 ? 'happy' : 'closed', mouth: 'big', kick: h > 0.2 ? 3 : 0 }; }, more: (g, t) => { const q = lap(t, 3); if (q > 0.5) for (let i = 0; i < 9; i++) plus(g, 5 + i * 5, 44 - hill(q, 0.5, 1) * (12 + (i % 3) * 8), [C.red, C.amber, C.orange][i % 3]!); } },
  'autumn.apple': { me: (t) => { const q = lap(t, 2.6); return q > 0.5 && q < 0.75 ? { x: sway(t, 24, 2), eyes: 'closed', mouth: 'big' } : { eyes: 'side', mouth: sin(t * 7) > 0 ? 'small' : 'smile' }; }, toy: (t) => (lap(t, 2.6) > 0.75 ? [sway(t, 8, 2), 2] : [0, 0]) },
  'autumn.pie': { toy: (t) => [0, -Math.round(3 * hill(lap(t, 3.5), 0, 0.7))], me: (t) => ({ y: Math.round(3 * hill(lap(t, 3.5), 0, 0.7)), eyes: 'closed', mouth: lap(t, 3.5) > 0.7 ? 'tongue' : 'smile', tilt: sway(t, 2, 1) }) },
  'autumn.squirrel': { toy: (t) => { const q = lap(t, 4.5); return q < 0.5 ? [Math.round(-12 * hill(q, 0, 0.5)), -up(t, 14, 3)] : [-3, 0]; }, me: (t) => { const q = lap(t, 4.5); return q < 0.5 ? { x: Math.round(3 * sin(t * 5)), eyes: 'side', mouth: 'open', l: [17, 31], r: [36, 31], lift: 0 } : { r: [37, 40], eyes: 'happy', mouth: 'smile', y: 2, lift: 0 }; }, more: (g, t) => { if (lap(t, 4.5) > 0.55) { g.oval(35, 38 - up(t, 3, 1), 1.6, 1.8, C.tan); g.line(33, 36, 37, 36, C.bark); } } },
  'autumn.lantern': { toy: (t) => [sway(t, 1.2, 3), sway(t, 2.4, 1)], me: (t) => ({ l: [15, 25], eyes: sin(t * 1.2) > 0 ? 'side' : 'wide', mouth: 'small', x: sway(t, 1.2, 2), kick: sway(t, 4, 2) }) },
  'autumn.mapleleaf': { toy: (t) => [Math.round(sin(t * 2.2) * 4), -2], me: (t) => ({ x: Math.round(sin(t * 2.2) * 3), l: [14 + sway(t, 2.2, 3), 26], r: [37 + sway(t, 2.2, 3), 26], eyes: 'up', mouth: 'open' }) },
  'autumn.cider': { me: (t) => (hill(lap(t, 3), 0.8, 1) > 0.2 ? { lift: 3, y: -2, eyes: 'wide', mouth: 'open' } : {}), more: (g, t) => { if (lap(t, 3) > 0.82) { g.oval(41, 9, 1.6, 1.6, FOAM); g.oval(44, 5, 1, 1, FOAM); } } },
  // Celebration: lights, music and surprises
  'festive.cake': { me: (t) => { const q = lap(t, 5); return q < 0.35 ? { eyes: 'closed', l: [22, 28], r: [30, 28], mouth: 'smile', lift: 0 } : q < 0.6 ? { x: 4, y: 3, eyes: 'closed', mouth: 'small', r: [36, 38], lift: 0 } : { l: [13, 20], r: [39, 20], eyes: 'happy', mouth: 'big', lift: up(t, 8, 4) }; }, more: (g, t) => { const q = lap(t, 5); if (q > 0.35 && q < 0.6) puffs(g, t, 28, 28, WHITE); } },
  'festive.gift': { toy: (t) => (t > 1.4 && t < 3.8 ? [sway(t, 24, 1), -up(t, 5, 3)] : [0, 0]), me: (t) => (t < 3.8 ? { eyes: 'side', mouth: 'tongue', x: 2, tilt: 1, r: [40, 34], l: [31, 36], lift: 0 } : t < 6 ? { eyes: 'wide', mouth: 'big', l: [15, 22], r: [37, 22], lift: 2 } : { eyes: 'happy', l: [21, 28], r: [31, 28], mouth: 'big', lift: 0, x: sway(t, 3, 1) }) },
  'festive.balloon': { toy: (t) => [0, Math.round(sin(t * 0.9))], me: (t) => ({ lift: Math.round(4 + 4 * sin(t * 0.9)), kick: sway(t, 3, 2), eyes: sin(t * 0.9) > 0.3 ? 'wide' : 'happy', mouth: 'open' }) },
  'festive.sparkler': { toy: (t) => [Math.round(Math.cos(t * 5) * 3), Math.round(sin(t * 5) * 3)], me: (t) => ({ eyes: 'happy', mouth: 'big', x: Math.round(Math.cos(t * 5)), lift: up(t, 5, 1) }) },
  'festive.lamp': { me: (t) => { const k = hill(lap(t, 5), 0.5, 1); return { y: Math.round(4 * k), eyes: k > 0.2 ? 'closed' : 'down', mouth: 'smile' }; }, more: (g, t) => { for (let i = 0; i < 5; i++) { const q = lap(t * 0.4 + i * 0.2, 1); g.set(18 + i * 4 + sin(q * 6 + i) * 2, 30 - q * 26, C.yellow); } } },
  'festive.popper': { toy: (t) => [0, lap(t, 2) < 0.2 ? 2 : 0], me: (t) => (lap(t, 2) < 0.2 ? { eyes: 'wide', mouth: 'open', x: -3, lift: 3, tilt: -1 } : { eyes: 'happy', mouth: 'big', l: [14, 24] }) },
  'festive.drum': { me: (t) => { const a = sin(t * 10) > 0; return { l: [35, a ? 28 : 36], r: [45, a ? 36 : 28], x: sway(t, 10, 1), y: a ? 1 : 0, eyes: 'closed', mouth: 'big', kick: a ? 2 : -2, lift: 0 }; }, more: (g, t) => { const q = lap(t, 0.8); g.line(8, 14 - q * 8, 8, 9 - q * 8, C.violet); g.oval(7, 14 - q * 8, 1.2, 1, C.violet); } },
  'festive.sweet': { toy: (t) => [0, -up(t, 1.6, 2)], me: (t) => ({ eyes: 'closed', mouth: lap(t, 2) > 0.5 ? 'smile' : 'small', x: sway(t, 1.6, 2), tilt: sway(t, 1.6, 1) }), more: (g, t) => { for (const [i, x] of [8, 44].entries()) heart(g, x, 18 - lap(t + i * 0.7, 1.4) * 12, C.rose); } },
};

// ---- Each look leaves something of its own behind: when it walks, and when something good happens.
type Bit = (g: Grid, x: number, y: number, i: number, t: number) => void;
const BITS: Record<Look | 'none', Bit> = {
  none: (g, x, y, i) => g.set(x, y, [GOLD, SCARF, WATER][i % 3]!),
  winter: (g, x, y, i) => (i % 3 ? g.set(x, y, WHITE) : g.dots([[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]], C.sky, Math.round(x), Math.round(y))),
  spring: (g, x, y, i) => g.dots([[0, 0], [1, 0], [1, 1]], [C.pink, C.rose, C.lime][i % 3]!, Math.round(x), Math.round(y)),
  summer: (g, x, y, i, t) => (i % 2 ? plus(g, x, y, C.yellow) : g.set(x, y, sin(t * 9 + i) > 0 ? C.amber : C.orange)),
  rainy: (g, x, y, i) => g.line(x, y, x, y + 1 + (i % 2), [WATER, C.blue][i % 2]!),
  autumn: (g, x, y, i, t) => g.dots(sin(t * 5 + i) > 0 ? [[0, 0], [1, 0], [0, 1]] : [[0, 0], [1, 1]], [C.red, C.amber, C.orange][i % 3]!, Math.round(x), Math.round(y)),
  festive: (g, x, y, i, t) => g.dots(sin(t * 8 + i) > 0 ? [[0, 0], [1, 0]] : [[0, 0], [0, 1]], [C.red, C.amber, C.teal, C.rose, C.violet][i % 5]!, Math.round(x), Math.round(y)),
};
export const lookOf = (wear?: readonly string[]): Look | 'none' => { const l = wear?.[0]?.split('.')[0]; return l && l in BITS ? (l as Look) : 'none'; };
/** Behind its feet: puffs of snow, petals, sand, splashes, leaves or glitter. */
export function trail(g: Grid, look: Look | 'none', t: number, fast: boolean): void { if (look !== 'none') for (let i = 0; i < (fast ? 6 : 3); i++) { const q = lap(t * (fast ? 2 : 1.1) + i / (fast ? 6 : 3), 1), x = 9 - q * 9, y = 49 - sin(q * Math.PI) * (fast ? 9 : 4) - (i % 2); if (!g.get(Math.round(x), Math.round(y))) BITS[look](g, x, y, i, t); } }
const shower = (g: Grid, look: Look | 'none', t: number, n = 16) => { for (let i = 0; i < n; i++) { const x = (i * 17 + 3) % 52, y = (i * 23 + t * 22) % 44; if (!g.get(x, Math.round(y))) BITS[look](g, x, y, i, t); } };
const burst = (g: Grid, look: Look | 'none', t: number, x: number, y: number) => { const q = lap(t, 1.1); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = 3 + q * 15, px = x + Math.cos(a) * d, py = y + sin(a) * d + q * q * 5; if (q < 0.85 && !g.get(Math.round(px), Math.round(py))) BITS[look](g, px, py, i, t); } };

export interface Cheer { me: (t: number) => Pose; /** What it holds. It gets the dark outline that the otter has. */ hold?: (g: Grid, t: number) => void; more: (g: Grid, t: number, look: Look | 'none') => void }
const tick = (g: Grid, x: number, y: number, k: number) => { const n = Math.round(k * 9); [[0, 3], [1, 4], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1], [7, 0], [8, -1]].slice(0, n).forEach(([a, b]) => { g.set(x + a!, y + b!, C.green); g.set(x + a!, y + b! + 1, C.green); }); };
/** What it does is as different as what you did. The colours that fly are those of the look. More ways for one kind take turns. */
export const CHEERS: Record<string, Cheer[]> = {
  todo: [
    // Ticks it off on a paper it holds up.
    { me: (t) => (t < 1.2 ? { l: [19, 36], r: [34, 34 - up(t, 9, 2)], eyes: 'down', mouth: 'tongue' } : { l: [17, 13], r: [35, 13], eyes: 'happy', mouth: 'big', lift: up(t, 6, 3), y: 3 }), hold: (g, t) => { const y = t < 1.2 ? 31 : 1; for (let i = 0; i < 11; i++) g.line(19, y + i, 33, y + i, i ? WHITE : C.grey); }, more: (g, t, look) => { const y = t < 1.2 ? 31 : 1; tick(g, 22, y + 5, Math.min(1, t / 1.1)); if (t > 1.2) burst(g, look, t - 1.2, 26, 10); } },
    // A high paw for you.
    { me: (t) => { const k = Math.min(1, t * 3); return { r: [Math.round(31 + k * 10), Math.round(38 - k * 22)], eyes: 'happy', mouth: 'big', lift: Math.round(7 * hill(lap(t, 1.4), 0, 0.5)), x: 1 }; }, more: (g, t, look) => { const q = lap(t, 1.4); if (q > 0.2 && q < 0.7) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.line(43 + Math.cos(a) * 4, 9 + sin(a) * 4, 43 + Math.cos(a) * (5 + q * 6), 9 + sin(a) * (5 + q * 6), GOLD); } shower(g, look, t, 7); } },
    // A little shuffle from foot to foot.
    { me: (t) => { const a = sin(t * 7) > 0; return { l: a ? [14, 24] : [19, 36], r: a ? [33, 36] : [38, 24], x: sway(t, 7, 3), tilt: sway(t, 7, 1), kick: sway(t, 7, 4), lift: up(t, 7, 2), eyes: 'closed', mouth: 'smile' }; }, more: (g, t, look) => { for (const [i, x] of [7, 44].entries()) { const y = 16 - lap(t + i * 0.5, 1) * 10; g.line(x, y, x, y - 5, C.teal); g.oval(x - 1, y, 1.3, 1, C.teal); } shower(g, look, t, 6); } },
  ],
  // The whole list is done: a cup, and fireworks.
  list: [{ me: (t) => ({ l: [14, 22], r: [43, 20], eyes: t % 1.6 < 0.8 ? 'star' : 'happy', mouth: 'big', lift: up(t, 4, 5), x: -2 }), hold: (g, t) => { const y = 8 - up(t, 4, 5); for (let i = 0; i < 7; i++) g.line(39 + i * 0.5, y + i, 48 - i * 0.5, y + i, i === 1 ? C.yellow : C.amber); g.line(43, y + 7, 44, y + 9, C.amber, 2); g.line(41, y + 10, 46, y + 10, C.orange); g.set(38, y + 1, C.amber); g.set(38, y + 2, C.amber); g.set(49, y + 1, C.amber); g.set(49, y + 2, C.amber); }, more: (g, t, look) => { burst(g, look, t, 9, 14); burst(g, look, t + 0.55, 43, 16); shower(g, look, t, 8); } }],
  reminder: [
    // Quiets its bell, wipes its forehead and salutes.
    { me: (t) => (t < 1 ? { r: [38, 30], eyes: 'closed', mouth: 'smile' } : { r: [36, 15], l: [19, 38], eyes: 'open', mouth: 'smile', lift: Math.round(2 * hill(lap(t, 2), 0, 0.3)), y: -1 }), hold: (g, t) => { const s = t < 0.5 ? sway(t, 30, 1) : 0; g.oval(43 + s, 24, 3.4, 3.6, GOLD); g.line(39 + s, 28, 47 + s, 28, GOLD); g.set(43 + s, 30, SCARF); }, more: (g, t, look) => { if (t > 1) { tick(g, 39, 23, Math.min(1, (t - 1) * 2)); shower(g, look, t, 6); } } },
    // Tears the page off the calendar and lets it fly.
    { me: (t) => ({ l: [20, 34], r: t < 0.8 ? [32, 32] : [40, 18], eyes: t < 0.8 ? 'down' : 'up', mouth: 'big', x: t < 0.8 ? 0 : 1 }), hold: (g, t) => { for (let i = 0; i < 9; i++) g.line(17, 34 + i, 29, 34 + i, i < 2 ? SCARF : WHITE); const q = Math.max(0, Math.min(1, (t - 0.8) / 1.8)); if (q < 1) { const x = 30 + q * 16 + sin(q * 9) * 3, y = 32 - q * 28; for (let i = 0; i < 6; i++) g.line(x - 4, y + i, x + 4, y + i + sin(q * 12), i < 1 ? SCARF : WHITE); } }, more: (g, t, look) => { if (t > 1.2) shower(g, look, t, 7); } },
  ],
  // You spoke well: a microphone, a bow and applause.
  practice: [{ me: (t) => { const k = hill(lap(t, 3.4), 0.45, 0.9); return k > 0.1 ? { l: [20, 38], r: [30, 36], y: Math.round(6 * k), eyes: 'closed', mouth: 'smile' } : { l: [22, 30], r: [40, 22], eyes: 'happy', mouth: 'big' }; }, hold: (g) => { g.line(22, 30, 22, 35, C.grey, 1.6); g.oval(22, 27, 2.2, 2.2, C.ink); g.set(21, 26, WHITE); }, more: (g, t, look) => { for (let i = 0; i < 4; i++) { const q = lap(t + i * 0.4, 1.6), x = [4, 48, 9, 43][i]!; plus(g, x, 40 - q * 34, i % 2 ? C.rose : GOLD); } shower(g, look, t, 5); } }],
  // A lesson passed: its hat goes up in the air.
  lesson: [{ me: (t) => { const h = hill(lap(t, 1.8), 0.15, 0.85); return { l: [15, 20], r: [37, 20], eyes: 'up', mouth: 'big', y: h ? 2 : 0, lift: h ? 1 : 3 }; }, hold: (g, t) => { const y = 7 - Math.round(6 * hill(lap(t, 1.8), 0.15, 0.85)); g.line(21, y + 2, 31, y + 2, C.navy, 2); g.line(17, y, 35, y, C.navy, 1.6); g.line(34, y, 35 + sway(t, 9, 1), y + 5, GOLD); }, more: (g, t, look) => { shower(g, look, t, 8); } }],
  // Right answer: a lamp lights up.
  quiz: [{ me: (t) => ({ r: [38, 12], l: [18, 38], eyes: 'wide', mouth: 'big', lift: Math.round(4 * hill(lap(t, 1.6), 0, 0.4)), x: -1 }), hold: (g, t) => { g.oval(44, 7, 3.4, 3.6, t > 0.3 ? C.yellow : C.grey); g.oval(43, 6, 1, 1, WHITE); g.line(43, 12, 45, 12, C.grey, 2); }, more: (g, t) => { const on = t > 0.3, y = 7; if (on) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t; const d = 6 + (Math.floor(t * 5) % 2); g.set(44 + Math.cos(a) * d, y + sin(a) * d, GOLD); } } }],
  // Focus time is over: the sun comes up while it stretches.
  focus: [{ me: (t) => { const k = Math.min(1, t / 1.4); return { l: [Math.round(20 - k * 6), Math.round(36 - k * 22)], r: [Math.round(32 + k * 6), Math.round(36 - k * 22)], eyes: k < 1 ? 'closed' : 'happy', mouth: k < 1 ? 'open' : 'smile', y: Math.round(-k), lift: Math.round(k * 2) }; }, more: (g, t, look) => { const y = 24 - Math.min(1, t / 1.6) * 16; for (let a = 0; a < 40; a++) for (let d = 0; d < 6; d++) { const x = 45 + Math.cos(a / 6) * d, v = y + sin(a / 6) * d; if (!g.get(Math.round(x), Math.round(v))) g.set(x, v, d > 4 ? C.amber : C.yellow); } for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 0.8, x = 45 + Math.cos(a) * 8, v = y + sin(a) * 8; if (!g.get(Math.round(x), Math.round(v))) g.set(x, v, C.orange); } if (t > 1.6) shower(g, look, t, 6); } }],
  // Water goal reached: it splashes itself.
  water: [{ me: (t) => ({ l: [12, 28 - up(t, 6, 8)], r: [40, 28 - up(t, 6, 8)], eyes: 'closed', mouth: 'big', lift: up(t, 6, 3), kick: sway(t, 12, 3) }), more: (g, t) => { for (let i = 0; i < 16; i++) { const q = lap(t * 0.9 + i / 16, 1), s = i % 2 ? 1 : -1, x = 26 + s * (6 + q * (10 + (i % 4) * 3)), y = 44 - sin(q * Math.PI) * (22 + (i % 5) * 4); if (!g.get(Math.round(x), Math.round(y))) g.oval(x, y, 0.6, 1, i % 3 ? WATER : FOAM); } } }],
  // Closer friends: a hug and hearts.
  growth: [{ me: (t) => ({ l: [30, 33], r: [22, 34], x: sway(t, 3, 2), tilt: sway(t, 3, 1), eyes: lap(t, 3) < 0.5 ? 'heart' : 'closed', mouth: 'smile' }), more: (g, t) => { for (let i = 0; i < 5; i++) heart(g, [6, 46, 12, 40, 26][i]! + sin(t * 3 + i) * 2, 34 - lap(t * 0.6 + i * 0.2, 1) * 32, i % 2 ? C.rose : SCARF); } }],
  // Good news from you: the classic, jumping under everything that flies.
  news: [{ me: (t) => ({ l: [12, 19], r: [40, 19], lift: up(t, 6, 5), eyes: 'happy', mouth: 'big' }), more: (g, t, look) => shower(g, look, t, 18) }],
};
export const cheerOf = (name?: string | null): Cheer => { const [kind, n] = (name ?? '').split('.'), all = CHEERS[kind ?? ''] ?? CHEERS.news!; return all[Number(n ?? 0) % all.length] ?? all[0]!; };

/** The small habit of each season, which it does by itself now and then. */
export const HABITS: Record<Look, Cheer> = {
  // Shivers, rubs its paws and blows on them.
  winter: { me: (t) => (lap(t, 4) < 0.5 ? { l: [23 + sway(t, 14, 1), 33], r: [29 - sway(t, 14, 1), 33], x: sway(t, 30, 1), eyes: 'closed', mouth: 'wavy' } : { l: [23, 27], r: [29, 27], eyes: 'happy', mouth: 'small', y: 1 }), more: (g, t) => { if (lap(t, 4) > 0.5) puffs(g, t, 32, 25, WHITE); } },
  // A butterfly lands on its nose. It holds its breath, and sneezes.
  spring: { me: (t) => { const q = lap(t, 6); return q < 0.35 ? { eyes: 'up', mouth: 'open', r: [38, 20 + sway(t, 3, 3)], x: sway(t, 2, 2) } : q < 0.8 ? { eyes: 'down', mouth: 'small' } : { eyes: 'closed', mouth: 'big', y: 3, lift: 2 }; }, more: (g, t) => { const q = lap(t, 6), k = Math.min(1, q / 0.35), gone = Math.max(0, (q - 0.8) / 0.2), x = 44 - 18 * k + sin(q * 30) * 3 * (1 - k) + gone * 18, y = 4 + 13 * k - gone * 16, w = sin(t * (k < 1 || gone ? 24 : 4)) > 0 ? 2 : 1; for (const s of [-1, 1]) { g.oval(x + s * w, y - 1, 1.2, 1.4, C.violet); g.oval(x + s * w, y + 1, 0.8, 0.8, C.pink); } g.line(x, y - 1, x, y + 1, C.ink); } },
  // Wipes its forehead and fans itself with a paw.
  summer: { me: (t) => (lap(t, 4) < 0.45 ? { r: [28 + Math.round(12 * lap(t, 4) * 2), 11], eyes: 'closed', mouth: 'open' } : { r: [37, 22 + sway(t, 16, 3)], eyes: 'sleepy', mouth: 'tongue', tilt: -1 }), more: (g, t) => { for (let i = 0; i < 2; i++) { const q = lap(t + i * 0.8, 1.6); g.oval(i ? 11 : 41, 10 + q * 16, 0.8, 1.2, WATER); } } },
  // Shakes itself dry from head to tail.
  rainy: { me: (t) => (lap(t, 4) < 0.35 ? { eyes: 'up', mouth: 'small', l: [17, 30] } : lap(t, 4) < 0.75 ? { x: sway(t, 34, 3), tilt: sway(t, 34, 1), kick: sway(t, 34, 2), eyes: 'closed', mouth: 'wavy', l: [16, 36], r: [36, 36] } : { eyes: 'happy', mouth: 'big' }), more: (g, t) => { const q = lap(t, 4); if (q > 0.35 && q < 0.75) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = 14 + lap(t * 2 + i * 0.13, 1) * 12; g.set(26 + Math.cos(a) * d, 24 + sin(a) * d, i % 2 ? WATER : C.blue); } } },
  // Waits for a falling leaf and catches it.
  autumn: { me: (t) => { const q = lap(t, 5); return q < 0.7 ? { eyes: 'up', mouth: 'open', l: [18, 27], r: [34, 27], x: Math.round(sin(q * 14) * 3) } : { l: [22, 31], r: [30, 31], eyes: 'happy', mouth: 'smile', y: 1 }; }, more: (g, t) => { const q = Math.min(1, lap(t, 5) / 0.7), x = 26 + sin(q * 14) * 12 * (1 - q), y = -2 + q * 32; g.dots([[0, -2], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, -1], [1, -1], [0, -1], [0, 1], [0, 2]], q > 0.99 ? C.red : C.orange, Math.round(x), Math.round(y)); } },
  // Turns round with a ribbon.
  festive: { me: (t) => ({ r: [Math.round(33 + Math.cos(t * 4) * 7), Math.round(17 + sin(t * 4) * 4)], l: [16, 32], x: sway(t, 4, 2), tilt: sway(t, 4, 1), kick: sway(t, 4, 4), lift: up(t, 4, 2), eyes: 'closed', mouth: 'smile' }), more: (g, t) => { for (let i = 0; i < 22; i++) { const a = t * 4 - i * 0.22, r = 7 + i * 0.35; g.set(33 + Math.cos(a) * r + i * 0.3, 14 + sin(a) * (4 + i * 0.4) - i * 0.2, i % 6 < 3 ? C.rose : C.amber); } } },
};

/** The small things a real otter does while it does nothing. Each takes under three seconds. Between them it only breathes. */
export const MANNERS: ((q: number) => Pose)[] = [
  /* sniffs the air */ (q) => ({ y: -Math.round(2 * hill(q, 0, 1)), x: Math.round(2 * sin(q * 7)), eyes: 'closed', mouth: sin(q * 60) > 0 ? 'small' : 'smile' }),
  /* washes its cheeks */ (q) => { const s = Math.round(sin(q * 40) * 2); return { l: [18, 23 - s], r: [34, 23 + s], y: 1, eyes: 'closed', mouth: 'tongue' }; },
  /* scratches behind its ear */ (q) => ({ r: [38 + (sin(q * 70) > 0 ? 1 : 0), 14], tilt: 2, x: 1, eyes: 'happy', mouth: 'small' }),
  /* looks left, then right */ (q) => ({ x: q < 0.45 ? -3 : q < 0.9 ? 3 : 0, eyes: q < 0.45 ? 'open' : 'side', tilt: q < 0.45 ? -1 : 1 }),
  /* rubs its tummy */ (q) => ({ l: [23 + Math.round(sin(q * 22) * 2), 38 + Math.round(Math.cos(q * 22) * 2)], r: [32, 38], eyes: 'happy', mouth: 'smile', y: 1 }),
  /* a small sneeze */ (q) => (q < 0.5 ? { eyes: 'closed', mouth: 'open', y: -Math.round(q * 4) } : q < 0.65 ? { eyes: 'closed', mouth: 'big', y: 3, lift: 1 } : { r: [31, 24], eyes: 'open', mouth: 'small', tilt: 1 }),
  /* notices you and tilts its head */ (q) => ({ tilt: Math.round(2 * hill(q, 0, 1)), x: Math.round(hill(q, 0, 1)), eyes: 'wide', mouth: 'small' }),
  /* rocks on its toes */ (q) => ({ lift: Math.round(2 * Math.abs(sin(q * 9))), l: [18, 39], r: [34, 39], eyes: 'happy', mouth: 'smile' }),
  /* a sigh of comfort */ (q) => ({ y: Math.round(2 * hill(q, 0.3, 1)), eyes: 'closed', mouth: q < 0.4 ? 'open' : 'smile' }),
];
/** Which habit it shows now, if any. The gaps and the order are uneven, so it never feels like a loop, and nothing has to be remembered. */
export function manner(t: number): Pose { const slot = Math.floor(t / 5.5), r = Math.abs(sin(slot * 127.1 + 3.7) * 43758.5) % 1, from = 0.6 + r * 2.2, q = (t - slot * 5.5 - from) / 2.6; return q < 0 || q > 1 || r < 0.15 ? {} : MANNERS[Math.floor(r * 997) % MANNERS.length]!(q); }
