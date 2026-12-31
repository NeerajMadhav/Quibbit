/// <reference types="electron" />
/**
 * Listening or speaking, one job per process, so Quibbit can hear an interruption while it is generating speech.
 * Started with the argument "listen" or "speak". Audio stays in memory and is never written to disk.
 */
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { OTTER, OTTER_VOICE } from '../shared/body.ts';
import { Phonemizer, parseLexicon } from './phonemes.ts';
import { Leveler } from './level.ts';
import { openTiny } from './tinyasr.ts';
import { clarity, looksUnfinished, tidyTranscript } from './turns.ts';
import { Listeners } from './listeners.ts';

const port = process.parentPort, [role, models] = process.argv.slice(2) as [string, string];
const sherpa = createRequire(__filename)('sherpa-onnx-node');
const send = (m: Record<string, unknown>) => port.postMessage(m);
const RATE = 16_000, WINDOW = 512, LEAD = 0.6 * RATE;
/** Silence after the words. The recogniser writes only a few words per second of sound, so fast speech lost its end without it. */
const TAIL = 1.5 * RATE;

const peakOf = (s: Float32Array): number => { let peak = 0; for (const v of s) peak = Math.max(peak, Math.abs(v)); return peak; };
/** Lifts a voice that is quieter than `under` to a normal level. Whisper mishears it otherwise. */
const lift = (s: Float32Array, under: number): void => { const peak = peakOf(s); if (peak > 0.001 && peak < under) { const k = Math.min(25, 0.6 / peak); for (let i = 0; i < s.length; i++) s[i]! *= k; } };

function listen(): void {
  const w = join(models, 'whisper', 'sherpa-onnx-whisper-base.en');
  const whisper = () => { const recognizer = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { whisper: { encoder: join(w, 'base.en-encoder.int8.onnx'), decoder: join(w, 'base.en-decoder.int8.onnx'), language: 'en', task: 'transcribe' }, tokens: join(w, 'base.en-tokens.txt'), numThreads: 4, provider: 'cpu' } });
    return (samples: Float32Array): string => { const s = recognizer.createStream(), part = new Float32Array(samples.length + 4000 + TAIL); part.set(samples, 4000); lift(part, 0.45); s.acceptWaveform({ sampleRate: RATE, samples: part }); recognizer.decode(s); return recognizer.getResult(s).text as string; }; };
  // TinyASR hears quiet speech well as it is, and worse when its noise is lifted with it. Only a whisper is lifted.
  const tiny = () => { const hear = openTiny(models); return (samples: Float32Array): string => { const part = samples.slice(); lift(part, 0.1); return hear(part); }; };
  /** Practice counts "um" and "uh". TinyASR always leaves them out, Whisper keeps about half, so there Whisper goes first. */
  const first = () => (mode === 'manual' ? 'whisper' : undefined);
  const listeners = new Listeners([{ name: 'tinyasr', open: tiny }, { name: 'whisper', open: whisper }], (name, why) => send({ type: 'listener', name, why })); listeners.begin();
  const newVad = () => new sherpa.Vad({ sileroVad: { model: join(models, 'silero_vad.onnx'), threshold: 0.35, minSilenceDuration: 0.25, minSpeechDuration: 0.12, windowSize: WINDOW, maxSpeechDuration: 25 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 60);

  /** How long a silence ends a turn, in seconds. In a talk people stop to think, so it waits longer. */
  let patience = 0.85;
  let vad = newVad(), level = new Leveler(), mode: 'conversation' | 'manual' | 'along' | 'off' = 'off', pending = new Float32Array(0), audio: Float32Array[] = [], kept = 0, dropped = 0, talking = false, quiet = 0, held = false;
  /** Quibbit itself is speaking. What is left of its own voice must not be lifted, or it would interrupt itself. */ let aloud = false;
  let segments: { start: number; end: number }[] = [];
  const reset = () => { vad = newVad(); level = new Leveler(); pending = new Float32Array(0); audio = []; kept = 0; dropped = 0; talking = false; quiet = 0; held = false; segments = []; };

  let loudness = 0;
  const join1 = (): Float32Array => { const all = new Float32Array(kept); let at = 0; for (const c of audio) { all.set(c, at); at += c.length; } return all; };
  /** Whisper reads at most 30 seconds at once, so long answers are cut at real pauses. */
  const transcribe = (): string => {
    const all = join1(), texts: string[] = []; let from = 0;
    for (let i = 0; i < segments.length; i++) {
      const next = segments[i + 1], start = segments[from]!.start;
      if (next && next.end - start < 27 * RATE) continue;
      // The detector notices a soft first word late, so more is taken from before it, but never from the part that was read already.
      const a = Math.max(0, start - dropped - LEAD, from ? segments[from - 1]!.end - dropped : 0), b = Math.min(all.length, segments[i]!.end - dropped + 4800), part = all.subarray(a, b), spoken = segments.slice(from, i + 1).reduce((n, s) => n + s.end - s.start, 0) / RATE;
      loudness = Math.max(loudness, peakOf(part)); texts.push(tidyTranscript(listeners.hear(part, spoken, first()))); from = i + 1;
    }
    return texts.filter(Boolean).join(' ');
  };
  const collect = () => { while (!vad.isEmpty()) { const s = vad.front(false); segments.push({ start: s.start, end: s.start + s.samples.length }); vad.pop(); } };

  const finish = (force: boolean) => {
    if (talking) vad.flush(); collect();
    const speech = segments.reduce((n, s) => n + s.end - s.start, 0) / RATE;
    if (speech < 0.25) { if (force) send({ type: 'empty' }); reset(); return; }
    loudness = 0; const began = Date.now(), heard = clarity(transcribe(), speech, loudness), text = heard.text;
    // Learners need time to think: an unfinished thought gets one longer wait.
    if (!force && !held && looksUnfinished(text)) { held = true; return; }
    if (text) send({ type: 'turn', text, clear: heard.clear, transcribeMs: Date.now() - began, timing: { seconds: (segments.at(-1)!.end - segments[0]!.start) / RATE, speechSeconds: speech, pauses: segments.slice(1).map((s, i) => Math.max(0, (s.start - segments[i]!.end) / RATE)) } });
    else send({ type: 'empty' });
    reset();
  };

  const feed = (chunk: Float32Array) => {
    const all = new Float32Array(pending.length + chunk.length); all.set(pending); all.set(chunk, pending.length); let at = 0, peak = 0;
    for (; at + WINDOW <= all.length; at += WINDOW) {
      const win = all.slice(at, at + WINDOW); for (const v of win) peak = Math.max(peak, Math.abs(v));
      vad.acceptWaveform(aloud ? win.map((v) => v * 0.6) : level.lift(win)); audio.push(win); kept += WINDOW;
      const now = vad.isDetected() as boolean;
      if (now !== talking) { talking = now; send({ type: 'speech', on: now }); if (now) held = held && false; }
      collect(); quiet = talking ? 0 : quiet + WINDOW;
      if (!talking && !segments.length) while (kept > 2 * RATE) { dropped += audio[0]!.length; kept -= audio.shift()!.length; }
      if (mode === 'conversation' && segments.length && !talking && quiet === Math.ceil(((held ? 2.4 : patience) * RATE) / WINDOW) * WINDOW) finish(false);
      if (mode === 'conversation' && patience > 0.85 && segments.length && !talking && quiet === Math.ceil((0.85 * RATE) / WINDOW) * WINDOW) send({ type: 'pause', seconds: kept / RATE });
      if (mode === 'conversation' && held && !talking && quiet > 2.4 * RATE) finish(true);
      // Films and meetings hardly pause. Whisper reads 30 seconds at once, so a piece ends before that, at a short gap when there is one.
      if (mode === 'along' && segments.length && !talking && quiet > (kept > 12 * RATE ? 0.2 : 0.8) * RATE) finish(true); else if (mode === 'along' && kept > 27 * RATE) finish(true);
      if (kept > 600 * RATE) finish(true);
    }
    pending = all.slice(at); send({ type: 'level', value: Math.min(1, peak * 1.6) });
  };

  port.on('message', ({ data: m }) => {
    try {
      if (m.type === 'start') { mode = m.mode; patience = m.patience ?? 0.85; aloud = false; reset(); listeners.begin(first()); } else if (m.type === 'audio') { if (mode !== 'off') feed(m.pcm); } else if (m.type === 'aloud') aloud = m.on; else if (m.type === 'patience') patience = m.seconds; else if (m.type === 'finish') finish(true); else if (m.type === 'stop') { mode = 'off'; reset(); send({ type: 'stopped' }); }
    } catch (error) { send({ type: 'error', message: String(error).slice(0, 200) }); reset(); }
  });
}

function speak(): void {
  const k = join(models, 'kokoro', 'kokoro-int8-en-v0_19'), lexicon = join(models, 'kokoro', 'lexicon-us-en.txt');
  const tts = new sherpa.OfflineTts({ model: { kokoro: { model: join(k, 'model.int8.onnx'), voices: join(k, 'voices.bin'), tokens: join(k, 'tokens.txt'), lexicon }, numThreads: Math.max(2, Math.min(6, Math.floor(cpus().length / 2))), provider: 'cpu' }, maxNumSentences: 1 });
  const phonemizer = new Phonemizer(parseLexicon(readFileSync(lexicon, 'utf8')));
  const known = new Set(readFileSync(join(k, 'tokens.txt'), 'utf8').split('\n').map((l) => l.replace(/ \d+\s*$/, '')).filter(Boolean)); known.add(' ');
  // The otter speaks slower here and is played faster, so its size changes. It also takes its time.
  const say = (text: string, voice: number, pace: number) => {
    const small = voice === OTTER_VOICE ? OTTER.small : 1, sid = small === 1 ? voice : OTTER.of, speed = small === 1 ? pace : (pace * OTTER.calm) / small;
    const p = [...phonemizer.sentence(text)].filter((c) => known.has(c)).slice(0, 480); if (!p.length) return null;
    const a = tts.generate({ text: '', sid, speed, enableExternalBuffer: false, generationConfig: { sid, speed, phonemeCodepoints: [p.map((c) => c.codePointAt(0)!)] } }) as { samples: Float32Array; sampleRate: number };
    return { samples: a.samples, sampleRate: Math.round(a.sampleRate * small) };
  };
  say('Hi.', OTTER_VOICE, 1);
  let queue: any[] = [], busy = false;
  const next = () => {
    const job = queue.shift(); if (!job) { busy = false; return; } busy = true;
    try { const a = job.text ? say(job.text, job.voice, job.speed) : null; send({ type: 'audio', turn: job.turn, text: job.text, last: job.last, pcm: a?.samples ?? new Float32Array(0), rate: a?.sampleRate ?? 24_000 }); } catch (error) { send({ type: 'audio', turn: job.turn, text: job.text, last: job.last, pcm: new Float32Array(0), rate: 24_000 }); send({ type: 'error', message: String(error).slice(0, 200) }); }
    setImmediate(next); // Yields so a cancel message is seen between sentences.
  };
  port.on('message', ({ data: m }) => { if (m.type === 'speak') { queue.push(m); if (!busy) next(); } else if (m.type === 'cancel') queue = []; });
}

try { (role === 'listen' ? listen : speak)(); send({ type: 'ready' }); } catch (error) { send({ type: 'failed', message: String(error).slice(0, 300) }); }
