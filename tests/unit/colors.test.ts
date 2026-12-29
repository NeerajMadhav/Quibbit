/** Every colour theme must stay readable, in light and in dark, and can be asked for in plain words. */
import { describe, expect, it } from 'vitest';
import { COLORS, palette } from '../../src/shared/colors.ts';
import { defaultSettings, settingsSchema } from '../../src/shared/contract.ts';
import { wish } from '../../src/features/conversation/wishes.ts';

const bright = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [bright(a), bright(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
describe('colour themes', () => {
  it('has twelve, and each looks different', () => { expect(COLORS).toHaveLength(12); for (const side of [0, 1]) expect(new Set(COLORS.map((c) => JSON.stringify(Object.values(palette(c.id)).map((p) => p[side])))).size).toBe(12); });
  it.each(COLORS.map((c) => c.id))('%s is readable in light and dark', (id) => {
    const p = palette(id); for (const side of [0, 1] as const) { const at = (k: keyof typeof p) => p[k][side];
      for (const [text, on] of [['ink', 'bg'], ['ink', 'card'], ['ink', 'field'], ['ink', 'tint'], ['soft', 'bg'], ['soft', 'card'], ['soft', 'field'], ['kelp', 'card'], ['kelp', 'bg'], ['kelp', 'tint'], ['onkelp', 'kelp']] as const) expect(contrast(at(text), at(on)), `${id} ${side} ${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
      for (const v of Object.values(p)) expect(v[side]).toMatch(/^#[0-9a-f]{6}$/); }
  });
  it.each([['blue theme', 'blue'], ['sky theme', 'sky'], ['change the theme to purple', 'purple'], ['make the colour red', 'red'], ['use the pink theme', 'pink'], ['yellow theme', 'gold'], ['switch to the default theme', 'river'], ['make it a green theme', 'green']])('"%s"', (t, id) => expect(wish(t, defaultSettings)?.change).toMatchObject({ color: id }));
  it('black goes dark and white goes light, and other sentences are left alone', () => { expect(wish('black theme', defaultSettings)?.change).toEqual({ color: 'black', theme: 'dark' }); expect(wish('white theme', defaultSettings)?.change).toEqual({ color: 'white', theme: 'light' }); expect(wish('dark theme', defaultSettings)?.change).toEqual({ theme: 'dark' }); for (const t of ['my favourite colour is red', 'what is the blue colour', 'I bought a red car']) expect(wish(t, defaultSettings)).toBeNull(); expect(settingsSchema.partial().safeParse({ color: 'rainbow' }).success).toBe(false); });
});
