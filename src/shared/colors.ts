/**
 * The colour themes. A theme is a hue and how strong it is; every colour of the windows is worked out from that,
 * so each one stays readable in light and in dark. `river` is the first design and lives in the style sheets.
 */
export const COLORS = [
  { id: 'river', name: 'River', hue: 180, strong: 0.09, light: 0.47 }, { id: 'black', name: 'Black', hue: 0, strong: 0, light: 0.24 }, { id: 'white', name: 'White', hue: 0, strong: 0, light: 0.36 },
  { id: 'red', name: 'Red', hue: 22, strong: 0.17, light: 0.47 }, { id: 'orange', name: 'Orange', hue: 50, strong: 0.13, light: 0.48 }, { id: 'gold', name: 'Gold', hue: 85, strong: 0.1, light: 0.47 },
  { id: 'green', name: 'Green', hue: 145, strong: 0.12, light: 0.45 }, { id: 'sky', name: 'Sky', hue: 225, strong: 0.12, light: 0.47 }, { id: 'blue', name: 'Blue', hue: 255, strong: 0.16, light: 0.48 }, { id: 'purple', name: 'Purple', hue: 300, strong: 0.17, light: 0.47 },
  { id: 'pink', name: 'Pink', hue: 355, strong: 0.17, light: 0.5 }, { id: 'brown', name: 'Brown', hue: 58, strong: 0.065, light: 0.42 },
] as const;
export type ColorId = (typeof COLORS)[number]['id'];
/** Black is meant dark and white is meant light. The other themes keep what was chosen. */
export const wear = (color: ColorId): { color: ColorId; theme?: 'light' | 'dark' } => ({ color, ...(color === 'black' ? { theme: 'dark' } : color === 'white' ? { theme: 'light' } : {}) });
export const colorIds = COLORS.map((c) => c.id) as [ColorId, ...ColorId[]];
/** Named like the variables in the style sheets. */
export const PAINTS = ['bg', 'card', 'field', 'ink', 'soft', 'line', 'kelp', 'onkelp', 'tint', 'edge'] as const;
export type Paint = (typeof PAINTS)[number];
/** Each colour twice: for light windows and for dark ones. */
export type Palette = Record<Paint, readonly [light: string, dark: string]>;

/** OKLCH to a normal hex colour. Equal lightness looks equally light in every hue, which keeps text readable. */
function hex(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180), x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
  // A colour stronger than a screen can show is made a little weaker, so its hue stays right.
  if (c > 0.002 && rgb.some((v) => v < -0.001 || v > 1.001)) return hex(l, c * 0.94, h);
  return `#${rgb.map((v) => { const s = Math.min(1, Math.max(0, v)); return Math.round(255 * (s <= 0.0031308 ? 12.92 * s : 1.055 * s ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('')}`;
}
const RIVER: Palette = { bg: ['#eff6f4', '#0c1b1b'], card: ['#ffffff', '#142b2a'], field: ['#f6faf9', '#0f2222'], ink: ['#12302f', '#e6f1ee'], soft: ['#48645f', '#a3bfb9'], line: ['#d5e4e0', '#2b4a47'], kelp: ['#0f6b5e', '#6fd0bd'], onkelp: ['#ffffff', '#0b2421'], tint: ['#d9eae6', '#1f403d'], edge: ['#33201a', '#4b7a73'] };
export function palette(id: ColorId): Palette {
  const c = COLORS.find((x) => x.id === id); if (!c || c.id === 'river') return RIVER; const k = Math.min(1, c.strong / 0.12), of = (l: number, strong: number) => hex(l, strong * k, c.hue);
  const deep = id === 'black' ? 0.09 : 0, pale = id === 'white' ? 0.015 : 0;
  return { bg: [of(0.968 + pale, 0.013), of(0.2 - deep, 0.022)], card: ['#ffffff', of(0.262 - deep, 0.028)], field: [of(0.982, 0.007), of(0.23 - deep, 0.025)], ink: [of(0.28, 0.045), of(0.95, 0.012)], soft: [of(0.47, 0.04), of(0.79, 0.03)], line: [of(0.905, 0.022), of(0.4 - deep / 2, 0.04)], kelp: [hex(c.light, c.strong, c.hue), of(0.82, 0.1)], onkelp: ['#ffffff', of(0.2, 0.04)], tint: [of(0.925, 0.032), of(0.35 - deep / 2, 0.045)], edge: [of(0.3, 0.06), of(0.55, 0.06)] };
}
