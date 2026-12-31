/** Moving bars while the microphone is on, so everyone sees that it works. Any sound moves them. They take the bright colour only when it hears a voice. */
import { on } from './bridge.ts';

const BARS = 28, EVERY = 60;
/** Fills this element with bars and moves them until the returned function is called. */
export function waves(into: HTMLElement): () => void {
  const bars = Array.from({ length: BARS }, () => document.createElement('i')), heights: number[] = Array(BARS).fill(0); into.replaceChildren(...bars); into.classList.add('waves'); let now = 0, gone = false;
  // Quiet voices are lifted, so that soft speech is seen as well.
  const offs = [on('voice.level', (v) => { now = Math.max(now, Math.min(1, Math.sqrt(Math.max(0, v - 0.01)))); }), on('voice.speech', (v) => into.classList.toggle('voice', v))];
  const timer = setInterval(() => { heights.push(now); heights.shift(); now *= 0.55; bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.max(0.1, heights[i]!).toFixed(2)})`; }); }, EVERY);
  return () => { if (gone) return; gone = true; clearInterval(timer); offs.forEach((off) => off()); into.classList.remove('voice'); into.replaceChildren(); };
}
