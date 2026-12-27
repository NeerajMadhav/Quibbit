/** Paints one otter frame on a canvas. */
import type { PetMood, Side } from '../../shared/types.ts';
import { drawEffect } from './effects.ts';
import { drawOtter, palette, withAir, SIZE, type Frame } from './otter.ts';

const colours = palette.map((c) => (c ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255] : [0, 0, 0, 0]));
const small = new OffscreenCanvas(SIZE, SIZE), pen = small.getContext('2d')!, image = pen.createImageData(SIZE, SIZE);
/**
 * Returns the pixels, so the caller can tell whether the pointer is over the otter itself.
 * Each drawn pixel is enlarged a whole number of times, at least as big as on screen. At 125% or 150% display scaling
 * the browser then shrinks it evenly, so no row looks thicker than its neighbour.
 */
export function paint(canvas: HTMLCanvasElement, mood: PetMood, frame: Frame, side: Side = 'floor', effect: { name: string; t: number } | null = null): Uint8Array {
  const k = Math.max(1, Math.min(8, Math.ceil((canvas.clientWidth * devicePixelRatio) / SIZE - 0.01))), full = SIZE * k, context = canvas.getContext('2d')!, px = drawOtter(mood, frame, side), aired = withAir(px, mood, frame), seen = effect ? drawEffect(aired, effect.name, effect.t) : aired;
  if (canvas.width !== full) canvas.width = canvas.height = full;
  for (let i = 0; i < seen.length; i++) image.data.set(colours[seen[i]!]!, i * 4);
  pen.putImageData(image, 0, 0); context.clearRect(0, 0, full, full); context.imageSmoothingEnabled = false; context.drawImage(small, 0, 0, full, full); return px;
}
/** Blinks at uneven moments, so it feels alive. */
export const blinking = (t: number) => (t % 4.3 < 0.13 || t % 7.1 < 0.12);
