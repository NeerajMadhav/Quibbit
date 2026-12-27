/**
 * Microphone and speaker. Both live in one window so the browser's echo canceller can remove Quibbit's own voice.
 * Nothing is recorded to disk: samples go straight to the listening process.
 */
import { call, on } from '../shared/bridge.ts';
import { playTune } from './sounds.ts';
import workletUrl from './recorder.worklet.js?url&no-inline';

let capture: { context: AudioContext; stream: MediaStream } | null = null, wanted = 0;

async function startCapture(device: string): Promise<void> {
  stopCapture(); const turn = ++wanted, context = new AudioContext({ sampleRate: 16_000 }); let stream: MediaStream | null = null;
  // Turned off again while the microphone was still opening.
  const release = () => { for (const t of stream?.getTracks() ?? []) t.stop(); void context.close(); };
  try {
    // Everything that takes time is ready before the microphone opens. Otherwise the first words are lost on a busy laptop.
    await context.audioWorklet.addModule(workletUrl); if (turn !== wanted) return release();
    const node = new AudioWorkletNode(context, 'recorder', { numberOfOutputs: 0 });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => { if (turn === wanted) void call('audio.chunk', e.data as Float32Array<ArrayBuffer>).catch(() => {}); };
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...(device ? { deviceId: { ideal: device } } : {}) } });
    if (turn !== wanted) return release();
    capture = { context, stream }; context.createMediaStreamSource(stream).connect(node); void context.resume();
    stream.getAudioTracks()[0]!.onended = () => { if (turn === wanted) void call('audio.failed', { reason: 'unplugged' }); };
  } catch (error) { if (capture?.context !== context) release(); if (turn === wanted) void call('audio.failed', { reason: `${(error as Error).name}` }); }
}
function stopCapture(): void { wanted++; if (!capture) return; for (const t of capture.stream.getTracks()) { t.onended = null; t.stop(); } void capture.context.close(); capture = null; }

let out: { context: AudioContext; gain: GainNode; meter: AnalyserNode } | null = null, playing: AudioBufferSourceNode[] = [], endsAt = 0, volume = 0.9, finish: ReturnType<typeof setTimeout> | null = null;
const speaker = () => { if (!out) { const context = new AudioContext({ latencyHint: 'interactive' }), gain = context.createGain(), meter = context.createAnalyser(); meter.fftSize = 256; gain.gain.value = volume; gain.connect(meter).connect(context.destination); out = { context, gain, meter }; } return out; };
export function setVolume(v: number): void { volume = v; if (out) out.gain.gain.value = v; }

function play(d: { turn: number; pcm: Float32Array; rate: number; last: boolean; coo: boolean }): void {
  const { context, gain } = speaker(); void context.resume(); if (d.coo) { chirp('coo'); endsAt = Math.max(endsAt, context.currentTime + 0.26); }
  if (d.pcm.length) { const buffer = context.createBuffer(1, d.pcm.length, d.rate); buffer.getChannelData(0).set(d.pcm); const node = context.createBufferSource(); node.buffer = buffer; node.connect(gain); const at = Math.max(context.currentTime + 0.02, endsAt); node.start(at); endsAt = at + buffer.duration + 0.06; playing.push(node); node.onended = () => { playing = playing.filter((n) => n !== node); }; }
  if (d.last) finish = setTimeout(() => { finish = null; void call('audio.played', { turn: d.turn }); }, Math.max(0, (endsAt - context.currentTime) * 1000) + 120);
}
/** The computer's own voice: instant and light, for slow laptops or a low battery. */
let spoken = 0, talking = false;
function speak(d: { turn: number; text: string; last: boolean; speed: number }): void {
  const mine = spoken, done = () => { if (mine !== spoken) return; if (!speechSynthesis.pending) talking = false; if (d.last) void call('audio.played', { turn: d.turn }); };
  if (!d.text) { const wait = () => { if (mine !== spoken) return; if (speechSynthesis.speaking || speechSynthesis.pending) setTimeout(wait, 100); else done(); }; wait(); return; }
  const u = new SpeechSynthesisUtterance(d.text), list = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en')); u.voice = list.find((v) => /natural|zira|samantha|aria/i.test(v.name)) ?? list[0] ?? null; u.lang = 'en-US'; u.rate = d.speed; u.pitch = 1.3; u.volume = volume; u.onstart = () => { talking = mine === spoken; }; u.onend = done; u.onerror = done; speechSynthesis.speak(u);
}

function stopPlaying(): void { spoken++; talking = false; speechSynthesis.cancel(); if (finish) clearTimeout(finish); finish = null; for (const n of playing) { n.onended = null; n.stop(); } playing = []; endsAt = 0; if (out) { out.gain.gain.cancelScheduledValues(0); out.gain.gain.value = volume; } }

/** Tiny squeaks, made from a gliding tone, so no sound files are needed. Otters squeak when they play. */
const CHIRPS = { /** Soft and close, as otters greet a friend. */ coo: [[560, 820, 0], [780, 640, 0.1]], happy: [[900, 1500, 0], [1200, 1900, 0.11]], grumpy: [[420, 260, 0]], sleepy: [[700, 420, 0]] } as const;
export function chirp(kind: keyof typeof CHIRPS): void {
  const { context, gain } = speaker(); void context.resume();
  for (const [from, to, wait] of CHIRPS[kind]) { const at = context.currentTime + 0.01 + wait, tone = context.createOscillator(), shape = context.createGain(), off = 0.94 + Math.random() * 0.12; tone.type = 'triangle'; tone.frequency.setValueAtTime(from * off, at); tone.frequency.exponentialRampToValueAtTime(to * off, at + 0.08); shape.gain.setValueAtTime(0.0001, at); shape.gain.exponentialRampToValueAtTime(0.09, at + 0.02); shape.gain.exponentialRampToValueAtTime(0.0001, at + 0.13); tone.connect(shape).connect(gain); tone.start(at); tone.stop(at + 0.15); }
}

export const tune = (name: string): void => { const { context, gain } = speaker(); void context.resume(); playTune(name, context, gain); };

const samples = new Float32Array(256);
/** How loud Quibbit is right now, from 0 to 1. Drives the mouth. */
export function loudness(): number { if (talking) return 0.25 + 0.4 * Math.abs(Math.sin(performance.now() / 90)); if (!out || !playing.length) return 0; out.meter.getFloatTimeDomainData(samples); let sum = 0; for (const s of samples) sum += s * s; return Math.min(1, Math.sqrt(sum / samples.length) * 7); }

export function connectAudio(): void {
  on('audio.capture', ({ on: active, device }) => (active ? void startCapture(device) : stopCapture())); on('audio.play', play); on('audio.speak', speak); on('audio.stop', stopPlaying);
  on('audio.duck', (low) => { const { gain, context } = speaker(); gain.gain.setTargetAtTime(low ? volume * 0.2 : volume, context.currentTime, 0.03); });
}
