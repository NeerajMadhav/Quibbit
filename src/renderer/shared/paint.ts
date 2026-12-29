/** Paints one otter frame on a canvas. */
import type { PetMood, Side } from '../../shared/types.ts';
import { drawEffect } from './effects.ts';
import { CUTS, type Cut } from './grid.ts';
import { drawOtter, palette, withAir, type Frame } from './otter.ts';
import { FRAME_H, FRAME_W } from '../../shared/body.ts';

const colours = palette.map((c) => (c ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255] : [0, 0, 0, 0]));
const small = new OffscreenCanvas(FRAME_W, FRAME_H), pen = small.getContext('2d')!, image = pen.createImageData(FRAME_W, FRAME_H);
/** What each canvas shows now. Most frames of a sitting otter are the same, and drawing them again would only cost battery. */
const shown = new WeakMap<HTMLCanvasElement, { px: Uint8Array; full: number }>();
/**
 * Returns the pixels, so the caller can tell whether the pointer is over the otter itself.
 * Each drawn pixel is enlarged a whole number of times, at least as big as on screen. At 125% or 150% display scaling
 * the browser then shrinks it evenly, so no row looks thicker than its neighbour.
 */
export function paint(canvas: HTMLCanvasElement, mood: PetMood, frame: Frame, side: Side = 'floor', effect: { name: string; t: number } | null = null, part: Cut = 'otter'): Uint8Array {
  const k = Math.max(1, Math.min(8, Math.ceil((canvas.clientWidth * devicePixelRatio) / CUTS[part].w - 0.01))), { x, y, w, h } = CUTS[part], full = w * k, context = canvas.getContext('2d')!, px = drawOtter(mood, frame, side), aired = withAir(px, mood, frame), seen = effect ? drawEffect(aired, effect.name, effect.t) : aired;
  // The graphics card can lose a picture, for example after sleep. Then it is drawn again.
  if (!shown.has(canvas)) canvas.addEventListener('contextrestored', () => shown.set(canvas, { px: new Uint8Array(), full: 0 })); const last = shown.get(canvas); if (last?.full === full && canvas.width === full && canvas.height === h * k && last.px.length === seen.length && last.px.every((v, i) => v === seen[i])) return px; shown.set(canvas, { px: seen.slice(), full });
  if (canvas.width !== full) canvas.width = full; if (canvas.height !== h * k) canvas.height = h * k;
  for (let i = 0; i < seen.length; i++) image.data.set(colours[seen[i]!]!, i * 4);
  pen.putImageData(image, 0, 0); context.clearRect(0, 0, full, h * k); context.imageSmoothingEnabled = false; context.drawImage(small, x, y, w, h, 0, 0, full, h * k); return px;
}
/** Blinks at uneven moments, so it feels alive. */
export const blinking = (t: number) => (t % 4.3 < 0.13 || t % 7.1 < 0.12);
