/**
 * Turns the places of the windows on the screen into things an otter can use: tops to sit on and sides to climb.
 * It only gets rectangles, front window first. Hidden parts of an edge do not count, so it never walks or climbs on air.
 */
export interface Pane { id: string; left: number; top: number; right: number; bottom: number }
/** The top of a window. `left` and `right` are where its middle may be. */
export interface Ledge { left: number; right: number; y: number; id?: string }
/** The side of a window, or the line between two. `at` is where the middle of the otter is while it holds on, always outside that window. */
export interface Wall { id: string; pane: string; side: 'left' | 'right'; at: number; top: number; bottom: number }
export interface Box { left: number; right: number; top: number; bottom: number }

const STEP = 16;
/** The longest part of an edge that no window in front of it hides. */
function open(from: number, to: number, hidden: (v: number) => boolean): [number, number] | null {
  let best: [number, number] | null = null, start: number | null = null;
  for (let v = from; ; v = Math.min(to, v + STEP)) { const free = !hidden(v); if (free) start ??= v; if (start !== null && (!free || v >= to)) { const end = free ? v : v - STEP; if (!best || end - start > best[1] - best[0]) best = [start, end]; start = null; } if (v >= to) return best; }
}
/** `screen` is the usable part of the screen, and `size` how large the otter stands. */
export function edgesOf(panes: Pane[], screen: Box, size: number): { ledges: Ledge[]; walls: Wall[] } {
  const ledges: Ledge[] = [], walls: Wall[] = [], half = size / 2;
  panes.forEach((p, i) => {
    const front = panes.slice(0, i), hides = (x: number, y: number) => front.some((f) => x > f.left && x < f.right && y > f.top && y < f.bottom), left = Math.max(p.left, screen.left), right = Math.min(p.right, screen.right), top = Math.max(p.top, screen.top), bottom = Math.min(p.bottom, screen.bottom); if (right - left < size || bottom - top < size) return;
    if (p.top - size >= screen.top && p.top < screen.bottom - size) { const s = open(left, right, (x) => hides(x, p.top + 2)); if (s && s[1] - s[0] > size * 2.5) ledges.push({ id: p.id, y: p.top, left: s[0] + half * 0.6, right: s[1] - half * 0.6 }); }
    for (const side of ['right', 'left'] as const) {
      // On the left side of a window the otter has the wall on its right, and the other way round.
      const x = side === 'right' ? p.left : p.right, at = side === 'right' ? x - half : x + half; if (at - half < screen.left - 1 || at + half > screen.right + 1) continue;
      const s = open(top, bottom, (y) => hides(side === 'right' ? x + 2 : x - 2, y)); if (s && s[1] - s[0] > size * 2.2) walls.push({ id: `${p.id}${side}`, pane: p.id, side, at, top: s[0], bottom: s[1] });
    }
  });
  return { ledges, walls };
}
/** Leaves out what would put the otter on top of the window in front. Of the two sides of a split line, the one over the other window stays. */
export function offFront(e: { ledges: Ledge[]; walls: Wall[] }, front: Pane | null, size: number): { ledges: Ledge[]; walls: Wall[] } {
  if (!front) return e; const half = size / 2, over = (l: number, r: number, t: number, b: number) => r > front.left + 4 && l < front.right - 4 && b > front.top + 4 && t < front.bottom - 4;
  return { ledges: e.ledges.filter((q) => q.id === front.id || !over(q.left, q.right, q.y - size, q.y)), walls: e.walls.filter((w) => w.pane === front.id || !over(w.at - half, w.at + half, w.top, w.bottom)) };
}
/** How far to each side of the resting pointer someone probably types, when their window fills the screen. */
const REACH = 380, ABOVE = 220;
/** Where someone works now: the window in front, or the part around the pointer when that window leaves no room beside it. */
export function workBox(front: Pane | null, screen: Box, pointer: { x: number; y: number }, size: number): Box {
  const room = size * 1.4; if (front && (front.left - screen.left > room || screen.right - front.right > room || screen.bottom - front.bottom > room)) return { left: front.left, right: front.right, top: front.top, bottom: front.bottom };
  return { left: pointer.x - REACH, right: pointer.x + REACH, top: pointer.y - ABOVE, bottom: screen.bottom };
}
/** The closest place on the floor beside the work, or null when it already stands clear of it. `from` and `to` are where its middle may be. */
export function beside(x: number, y: number, size: number, box: Box, from: number, to: number): number | null {
  const half = size / 2, slack = 6; if (x + half <= box.left + slack || x - half >= box.right - slack || y <= box.top + slack || y - size >= box.bottom - slack) return null;
  const l = box.left - half - 14, r = box.right + half + 14, fits = [l, r].filter((v) => v >= from && v <= to).sort((a, b) => Math.abs(a - x) - Math.abs(b - x)); return fits[0] ?? (box.left - from > to - box.right ? from : to);
}
