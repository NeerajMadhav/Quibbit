/** Plays the tune of a thing, a trick or an event. Every sound is made on the spot from tones and soft noise. The tunes are in shared/sounds.ts. */
import { tuneOf, type Instrument } from '../../shared/sounds.ts';

interface Voice { wave: OscillatorType; /** Seconds between two notes, and how long one rings. */ step: number; rings: number; loud: number; /** How far the pitch slides while it sounds. */ slide?: number; /** A second, higher tone, as in a bell. */ over?: number; /** Soft noise mixed in, from 0 to 1. */ air?: number; /** The pitch shakes, as in a croak. */ shake?: number }
const VOICES: Record<Instrument, Voice> = {
  bell: { wave: 'sine', step: 0.11, rings: 0.55, loud: 0.09, over: 2.76 }, wood: { wave: 'triangle', step: 0.09, rings: 0.09, loud: 0.13, over: 3.9 }, drop: { wave: 'sine', step: 0.1, rings: 0.13, loud: 0.12, slide: 1.7 }, paper: { wave: 'triangle', step: 0.09, rings: 0.1, loud: 0.02, air: 0.9 }, crunch: { wave: 'square', step: 0.1, rings: 0.06, loud: 0.012, air: 1 },
  pop: { wave: 'sine', step: 0.1, rings: 0.08, loud: 0.15, slide: 2.4 }, blow: { wave: 'sine', step: 0.13, rings: 0.26, loud: 0.035, air: 0.55 }, chirp: { wave: 'triangle', step: 0.1, rings: 0.12, loud: 0.08, slide: 1.35 }, drum: { wave: 'sine', step: 0.12, rings: 0.2, loud: 0.2, slide: 0.55, air: 0.25 }, cloth: { wave: 'triangle', step: 0.1, rings: 0.12, loud: 0.05, air: 0.35 },
  glass: { wave: 'sine', step: 0.12, rings: 0.4, loud: 0.07, over: 4.1 }, spark: { wave: 'square', step: 0.06, rings: 0.09, loud: 0.018, slide: 1.2 }, croak: { wave: 'sawtooth', step: 0.14, rings: 0.14, loud: 0.04, shake: 34 }, horn: { wave: 'square', step: 0.12, rings: 0.17, loud: 0.028 }, shaker: { wave: 'triangle', step: 0.08, rings: 0.07, loud: 0.015, air: 1 },
};
let hiss: AudioBuffer | null = null;
const noise = (context: AudioContext): AudioBuffer => { if (!hiss) { hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return hiss; };

export function playTune(name: string, context: AudioContext, out: AudioNode): void {
  const tune = tuneOf(name); if (!tune) return; const v = VOICES[tune.with], start = context.currentTime + 0.01;
  for (const { at, hz } of tune.notes) {
    const t = start + at * v.step, end = t + v.rings, fade = (loud: number) => { const g = context.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, end); g.connect(out); return g; };
    for (const [times, loud] of [[1, v.loud], ...(v.over ? [[v.over, v.loud * 0.25]] : [])] as [number, number][]) { const tone = context.createOscillator(); tone.type = v.wave; tone.frequency.setValueAtTime(hz * times, t); if (v.slide) tone.frequency.exponentialRampToValueAtTime(hz * times * v.slide, end); if (v.shake) { const lfo = context.createOscillator(), depth = context.createGain(); lfo.frequency.value = v.shake; depth.gain.value = hz * 0.12; lfo.connect(depth).connect(tone.frequency); lfo.start(t); lfo.stop(end); } tone.connect(fade(loud)); tone.start(t); tone.stop(end + 0.02); }
    if (v.air) { const src = context.createBufferSource(), band = context.createBiquadFilter(); src.buffer = noise(context); band.type = 'bandpass'; band.frequency.value = Math.min(9000, hz * 5); band.Q.value = 1.1; src.connect(band).connect(fade(0.09 * v.air)); src.start(t); src.stop(end + 0.02); }
  }
}
