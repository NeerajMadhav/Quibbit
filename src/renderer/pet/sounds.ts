/**
 * Plays the tune of a thing, a trick or an event, and the small noises the otter makes. Every sound is made on the spot from soft tones and air.
 * Everything goes through one quiet room: no sharp highs, a short echo, and never louder than its voice. The tunes are in shared/sounds.ts.
 */
import { MURMURS, tuneOf, type Instrument, type Murmur } from '../../shared/sounds.ts';

interface Voice { wave: OscillatorType; /** Seconds between two notes, and how long one rings. */ step: number; rings: number; loud: number; /** How gently it begins, in seconds. */ soft?: number; /** How far the pitch slides while it sounds. */ slide?: number; /** A second, higher tone, as in a bell. */ over?: number; /** Soft noise mixed in, from 0 to 1. */ air?: number; /** The pitch shakes, as in a croak. */ shake?: number }
const VOICES: Record<Instrument, Voice> = {
  bell: { wave: 'sine', step: 0.15, rings: 0.8, loud: 0.07, over: 2 }, wood: { wave: 'sine', step: 0.11, rings: 0.16, loud: 0.1, over: 3 }, drop: { wave: 'sine', step: 0.12, rings: 0.18, loud: 0.09, slide: 1.4 }, paper: { wave: 'sine', step: 0.11, rings: 0.12, loud: 0.02, air: 0.5 }, crunch: { wave: 'triangle', step: 0.12, rings: 0.08, loud: 0.035, air: 0.8 },
  pop: { wave: 'sine', step: 0.12, rings: 0.11, loud: 0.1, slide: 1.7 }, blow: { wave: 'sine', step: 0.17, rings: 0.4, loud: 0.035, soft: 0.08, air: 0.3 }, chirp: { wave: 'sine', step: 0.12, rings: 0.17, loud: 0.07, soft: 0.02, slide: 1.18 }, drum: { wave: 'sine', step: 0.14, rings: 0.24, loud: 0.07, slide: 0.7 }, cloth: { wave: 'sine', step: 0.12, rings: 0.18, loud: 0.05, soft: 0.03, air: 0.2 },
  glass: { wave: 'sine', step: 0.15, rings: 0.7, loud: 0.055, over: 3 }, spark: { wave: 'sine', step: 0.08, rings: 0.25, loud: 0.04, slide: 1.06 }, croak: { wave: 'triangle', step: 0.16, rings: 0.17, loud: 0.05, soft: 0.02, shake: 22 }, horn: { wave: 'triangle', step: 0.15, rings: 0.3, loud: 0.05, soft: 0.04 }, shaker: { wave: 'sine', step: 0.1, rings: 0.09, loud: 0.02, air: 0.5 },
};
const rooms = new WeakMap<AudioNode, AudioNode>(); let hiss: AudioBuffer | null = null;
const noise = (context: BaseAudioContext): AudioBuffer => { if (!hiss || hiss.sampleRate !== context.sampleRate) { hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return hiss; };
/** Rounds off the highs and adds a short, warm echo, so a sound is there but never pokes. */
function room(context: BaseAudioContext, out: AudioNode): AudioNode {
  const known = rooms.get(out); if (known) return known; const own = context.createGain(), door = context.createBiquadFilter(), echo = context.createConvolver(), wet = context.createGain(), rate = context.sampleRate, tail = context.createBuffer(1, Math.floor(rate * 0.5), rate), d = tail.getChannelData(0); let soft = 0;
  for (let i = 0; i < d.length; i++) { soft += 0.25 * (Math.random() * 2 - 1 - soft); d[i] = soft * Math.exp((-7 * i) / d.length); }
  door.type = 'lowpass'; door.frequency.value = 2800; door.Q.value = 0.4; own.gain.value = 0.65; echo.buffer = tail; wet.gain.value = 0.25; own.connect(out); door.connect(own); door.connect(echo).connect(wet).connect(own); rooms.set(out, door); return door;
}
const swell = (context: BaseAudioContext, to: AudioNode, loud: number, t: number, soft: number, end: number): GainNode => { const g = context.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, end); g.connect(to); return g; };

export function playTune(name: string, context: BaseAudioContext, out: AudioNode): void {
  const tune = tuneOf(name); if (!tune) return; const v = VOICES[tune.with], start = context.currentTime + 0.01, to = room(context, out), top = Math.max(...tune.notes.map((n) => n.hz)), /** High tunes come down by whole octaves. It is the same tune, but it no longer whistles. */ down = top > 1500 ? 0.25 : top > 750 ? 0.5 : 1;
  for (const { at, hz: high } of tune.notes) {
    const hz = high * down, t = start + at * v.step, end = t + v.rings, soft = v.soft ?? 0.014;
    for (const [times, loud] of [[1, v.loud], ...(v.over ? [[v.over, v.loud * 0.14]] : [])] as [number, number][]) { const tone = context.createOscillator(); tone.type = v.wave; tone.frequency.setValueAtTime(hz * times, t); if (v.slide) tone.frequency.exponentialRampToValueAtTime(hz * times * v.slide, end); if (v.shake) { const lfo = context.createOscillator(), depth = context.createGain(); lfo.frequency.value = v.shake; depth.gain.value = hz * 0.08; lfo.connect(depth).connect(tone.frequency); lfo.start(t); lfo.stop(end); } tone.connect(swell(context, to, loud, t, soft, end)); tone.start(t); tone.stop(end + 0.02); }
    if (v.air) { const src = context.createBufferSource(), band = context.createBiquadFilter(); src.buffer = noise(context); band.type = 'bandpass'; band.frequency.value = Math.min(2600, hz * 4); band.Q.value = 0.8; src.connect(band).connect(swell(context, to, 0.07 * v.air, t, soft, end)); src.start(t); src.stop(end + 0.02); }
  }
}

/** A small noise from its throat: a gliding tone with a little shake, through a mouth that opens and closes. Never twice exactly the same. Returns how long it takes. */
export function murmur(kind: Murmur, context: BaseAudioContext, out: AudioNode): number {
  const to = room(context, out), own = 0.95 + Math.random() * 0.1; let last = 0;
  for (const [from, till, wait, long] of MURMURS[kind]) {
    const t = context.currentTime + 0.01 + wait, end = t + long, tone = context.createOscillator(), mouth = context.createBiquadFilter(), lfo = context.createOscillator(), depth = context.createGain(); last = Math.max(last, wait + long);
    tone.type = 'triangle'; tone.frequency.setValueAtTime(from * own, t); tone.frequency.exponentialRampToValueAtTime(till * own, end); lfo.frequency.value = 7; depth.gain.value = from * 0.018; lfo.connect(depth).connect(tone.frequency);
    mouth.type = 'bandpass'; mouth.Q.value = 0.9; mouth.frequency.setValueAtTime(from * 1.1, t); mouth.frequency.linearRampToValueAtTime(Math.max(from, till) * 2, t + long * 0.45); mouth.frequency.linearRampToValueAtTime(till * 1.1, end);
    tone.connect(mouth).connect(swell(context, to, 0.12, t, Math.min(0.05, long * 0.35), end)); tone.start(t); lfo.start(t); tone.stop(end + 0.02); lfo.stop(end + 0.02);
  }
  return last;
}
