/**
 * Lifts quiet voices while they arrive, so the speech detector notices them from the first word.
 * Without this, soft speech or a distant microphone lost its beginning, and sometimes everything.
 * Only the detector hears this version. The words are read from the untouched sound, see worker.ts.
 */
const AIM = 0.4, MOST = 25, /** Background noise is never lifted above this. */ HISS = 0.012, FADE = 0.985, /** Windows to look back for the quietest moment, about two seconds. */ BACK = 64;

export class Leveler {
  private peak = 0; private low: number[] = [];
  /** A lifted copy of one short window. */
  lift(win: Float32Array): Float32Array {
    let top = 0, sum = 0; for (const v of win) { top = Math.max(top, Math.abs(v)); sum += v * v; }
    this.peak = Math.max(top, this.peak * FADE); this.low.push(Math.sqrt(sum / win.length)); if (this.low.length > BACK) this.low.shift();
    const floor = Math.min(...this.low), k = Math.max(1, Math.min(MOST, AIM / Math.max(1e-5, this.peak), HISS / Math.max(1e-5, floor)));
    return k === 1 ? win : win.map((v) => Math.max(-1, Math.min(1, v * k)));
  }
}
