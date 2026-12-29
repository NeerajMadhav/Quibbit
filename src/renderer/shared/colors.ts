/** Paints a whole window in the chosen colours. The style sheets hold the first design, for the moment before the settings are here. */
import { PAINTS, palette } from '../../shared/colors.ts';
import type { Settings } from '../../shared/types.ts';

export function dress(s: Pick<Settings, 'theme' | 'color'>): void {
  const root = document.documentElement.style, all = palette(s.color); root.colorScheme = s.theme === 'system' ? 'light dark' : s.theme;
  for (const p of PAINTS) root.setProperty(`--${p}`, `light-dark(${all[p][0]}, ${all[p][1]})`);
}
