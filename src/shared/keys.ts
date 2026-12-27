/**
 * Keyboard shortcuts that work in every app: which ones are allowed, how a key press becomes one, and how it is shown.
 * They are kept the way Electron writes them, such as "CommandOrControl+Shift+N". Empty means off. The main process registers them, see main/keys.ts.
 */
const MODS = ['CommandOrControl', 'Control', 'Super', 'Alt', 'Shift'], KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete)$/;
/** Windows uses these for every window, so taking them would break other programs. */
const TAKEN = new Set(['Alt+F4', 'Alt+Space']);

/** A shortcut works everywhere, so a single key or Ctrl+C would break typing and copying in all other programs. */
export function fits(keys: string): boolean {
  if (!keys) return true; const all = keys.split('+'), key = all.pop()!, order = all.map((m) => MODS.indexOf(m)); if (!KEY.test(key) || order.some((n, i) => n < 0 || (i > 0 && n <= order[i - 1]!)) || TAKEN.has(keys)) return false;
  return all.some((m) => m !== 'Shift') && (all.length > 1 || /^F\d|^Space$/.test(key));
}
export interface Press { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }
/** What was pressed, or null while only Ctrl, Shift and the like are down. The letter counts, not its place, because keyboards differ. */
export function keysOf(p: Press, mac: boolean): string | null {
  const key = /^[a-z]$/i.test(p.key) ? p.key.toUpperCase() : p.code.replace(/^(?:Key|Digit|Arrow)/, ''); if (!KEY.test(key)) return null;
  return [...((mac ? p.metaKey : p.ctrlKey) ? ['CommandOrControl'] : []), ...(mac && p.ctrlKey ? ['Control'] : []), ...(!mac && p.metaKey ? ['Super'] : []), ...(p.altKey ? ['Alt'] : []), ...(p.shiftKey ? ['Shift'] : []), key].join('+');
}
/** As people write it: "Ctrl + Shift + N". */
export const shown = (keys: string, mac: boolean): string => keys.split('+').map((k) => ({ CommandOrControl: mac ? 'Cmd' : 'Ctrl', Control: 'Ctrl', Super: 'Windows', Alt: mac ? 'Option' : 'Alt' })[k] ?? k).join(' + ');
