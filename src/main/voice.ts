/**
 * Runs a live voice session: microphone → text → reply → speech, with interruption.
 * The microphone is open only between start() and stop(), and the state is always sent to both windows.
 */
import type { Settings, SpeechTiming, TurnTiming, VoiceState, VoiceTarget } from '../shared/types.ts';
import type { EventName, Events } from '../shared/contract.ts';
import { OTTER_VOICE } from '../shared/body.ts';
import { breath, isEcho, SentenceSplitter } from '../speech/turns.ts';
import { Helper } from './helpers.ts';
import { log } from './log.ts';

const UNCLEAR = "That didn't come through clearly, so I won't judge it. Come a little closer to the microphone and try again, or type it.";
type Emit = <N extends EventName>(name: N, data: Events[N]) => void;
/** A session that hears nothing for this long ends itself, so the microphone is never forgotten. */
const SILENT_LIMIT = 3 * 60_000;
/** Listening and speaking together hold about 600 MB. After this long unused, they are given back. Loading again takes about a second. */
const REST_AFTER = 4 * 60_000;

/** Talking for this long is meant for the otter. Shorter is a cough or a click. */
const MEANT = 450;
/** A microphone that sends nothing for this long after it was opened does not work. */
const OPENING = 8000;

export class VoiceService {
  state: VoiceState = 'off'; target: VoiceTarget = 'chat'; private turn = 0; private speaking = ''; private playing = false; private queued = false; private userTalking = false; private silent: ReturnType<typeof setTimeout> | null = null; private bargeIn: ReturnType<typeof setTimeout> | null = null; private stamp = { end: 0, sent: 0 }; private timing: TurnTiming = { listen: 0, transcribe: 0, firstWord: 0, firstSound: 0 };
  readonly timings: TurnTiming[] = []; private listener: Helper; private speaker: Helper;
  private o: { models: string; settings: () => Settings; emit: Emit; heard: (text: string, timing: SpeechTiming, target: VoiceTarget) => void; interrupted: () => void; /** It heard a voice but not the words. `times` counts misses in a row. */ unclear: (times: number) => void };
  private misses = 0; private resting: ReturnType<typeof setTimeout> | null = null;
  constructor(o: VoiceService['o']) {
    this.o = o;
    this.listener = new Helper({ name: 'listening', file: 'speech-worker', args: ['listen', o.models], onMessage: (m) => this.fromListener(m), onCrash: () => { if (this.state !== 'off') { this.stop(); o.emit('voice.problem', 'Listening stopped for a moment. Press the microphone to start again, or type.'); } } });
    this.speaker = new Helper({ name: 'speaking', file: 'speech-worker', args: ['speak', o.models], onMessage: (m) => this.fromSpeaker(m), onCrash: () => { this.finishedSpeaking(); } });
  }
  warm(): void { void this.listener.start().catch(() => {}); if (this.o.settings().speakReplies && !this.plain) void this.speaker.start().catch(() => {}); this.restLater(); }
  get loaded(): boolean { return this.listener.running || this.speaker.running; }
  private restLater(): void { if (this.resting) clearTimeout(this.resting); this.resting = setTimeout(() => this.rest(), REST_AFTER); }
  /** Gives memory back while nobody is talking. */
  rest(): void { if (this.o.settings().alwaysReady) return; if (this.state !== 'off' || this.playing || this.queued) return this.restLater(); this.listener.stop(); this.speaker.stop(); }

  async start(target: VoiceTarget): Promise<void> {
    this.target = target; this.misses = 0; this.restLater(); if (this.state !== 'off') { this.hush(); }
    if (this.o.settings().speakReplies && !this.plain) void this.speaker.start().catch(() => {}); // Ready before the first reply is.
    try { await this.listener.start(); } catch (error) { log('error', 'voice-start', { message: (error as Error).message }); this.o.emit('voice.problem', "I can't listen right now, but you can type to me."); return; }
    this.userTalking = false; this.listener.send({ type: 'start', mode: target === 'chat' ? 'conversation' : 'manual' });
    // "Listening" is shown when sound really arrives, so nobody talks to a microphone that is still opening.
    this.opening?.(false); let late: ReturnType<typeof setTimeout> | undefined; const open = new Promise<boolean>((done) => { this.opening = done; late = setTimeout(() => done(false), OPENING); }), mine = this.opening;
    this.o.emit('audio.capture', { on: true, device: this.o.settings().microphone }); const heard = await open; clearTimeout(late); if (this.opening !== mine) return; this.opening = null;
    if (!heard) { this.stop(); this.o.emit('voice.problem', "I can't hear anything from your microphone. Check it in Settings, or type to me."); }
  }
  private opening: ((heard: boolean) => void) | null = null;
  finishTurn(): void { this.listener.send({ type: 'finish' }); }
  stop(): void { const waiting = this.opening; this.opening = null; waiting?.(false); this.o.emit('audio.capture', { on: false, device: '' }); this.listener.send({ type: 'stop' }); this.hush(); if (this.silent) clearTimeout(this.silent); this.set('off'); this.restLater(); }
  shutdown(): void { if (this.resting) clearTimeout(this.resting); this.stop(); if (this.resting) clearTimeout(this.resting); this.listener.stop(); this.speaker.stop(); }
  /** The computer's own voice does not pass through the echo canceller, so the microphone rests while it talks. A tap still interrupts it. */
  private get plain(): boolean { return this.o.settings().voice === 0; }
  audio(pcm: Float32Array): void { if (this.opening) { this.opening(true); this.set('listening'); this.resetSilence(); } if (this.playing && this.plain) return; if (this.state !== 'off') this.listener.send({ type: 'audio', pcm }); }
  crash(which: 'listen' | 'speak'): void { (which === 'listen' ? this.listener : this.speaker).crash(); }

  /** Queues one piece of a reply. `last` ends the turn. */
  say(text: string, last: boolean): void {
    const s = this.o.settings(); if (!s.speakReplies || s.quiet) { if (last && this.state === 'thinking') this.set('listening'); return; }
    if (text && !this.timing.firstWord && this.stamp.end) this.timing.firstWord = Date.now() - this.stamp.end;
    const starts = !this.queued && !this.playing; this.queued = true; this.restLater(); if (text) this.speaking += ` ${text}`; const turn = this.turn;
    // One sentence at a time, so it starts talking after the first one instead of after the whole answer.
    const split = new SentenceSplitter(), pieces = [...split.push(text), ...split.end()]; if (!pieces.length) pieces.push(''); else if (starts && !this.plain) pieces.splice(0, 1, ...breath(pieces[0]!));
    if (this.plain) { if (text && !this.playing) this.began(); if (turn !== this.turn) return; pieces.forEach((piece, i) => this.o.emit('audio.speak', { turn, text: piece, last: last && i === pieces.length - 1, speed: s.speed })); return; }
    void this.speaker.start().then(() => { if (turn === this.turn) pieces.forEach((piece, i) => this.speaker.send({ type: 'speak', turn, text: piece, last: last && i === pieces.length - 1, voice: s.voice, speed: s.speed })); }).catch(() => { this.finishedSpeaking(); if (last) this.o.emit('voice.problem', "My voice isn't working right now, so I'll write instead."); });
  }
  /** Stops talking at once and forgets anything not yet spoken. */
  hush(): void { this.turn++; this.speaker.send({ type: 'cancel' }); this.o.emit('audio.stop', null); this.speaking = ''; this.playing = false; this.queued = false; if (this.bargeIn) clearTimeout(this.bargeIn); this.bargeIn = null; }
  played(turn: number): void { if (turn === this.turn) this.finishedSpeaking(); }
  idle(): void { if (this.state === 'thinking' && !this.queued) this.set('listening'); }

  private finishedSpeaking(): void { this.playing = false; this.queued = false; this.speaking = ''; if (this.state === 'speaking' || this.state === 'thinking') this.set('listening'); this.resetSilence(); }
  private set(state: VoiceState): void { if (state === this.state) return; if (state === 'speaking' || this.state === 'speaking') this.listener.send({ type: 'aloud', on: state === 'speaking' }); this.state = state; this.o.emit('voice.state', { state, target: this.target }); }
  private resetSilence(): void { if (this.silent) clearTimeout(this.silent); if (this.state === 'off') return; this.silent = setTimeout(() => { this.stop(); this.o.emit('voice.problem', 'I turned the microphone off because it was quiet. Click me when you want to talk.'); }, SILENT_LIMIT); }

  /** A cough should not cut Quibbit off: get quieter first, and stop only if the person keeps talking. */
  private yield(): void { if (this.bargeIn) return; const left = MEANT - (Date.now() - this.talkingSince); if (left <= 0) return this.giveWay(); this.o.emit('audio.duck', true); this.bargeIn = setTimeout(() => this.giveWay(), left); }
  private giveWay(): void { this.bargeIn = null; this.hush(); this.o.interrupted(); this.set('listening'); }
  /** When the person last began to talk, and until when their last words are still being understood. */
  private talkingSince = 0; private hearing = 0;

  private fromSpeaker(m: any): void {
    if (m.type !== 'audio' || m.turn !== this.turn) { if (m.type === 'error') log('warn', 'speak-error', { message: m.message }); return; }
    const first = !this.playing && m.pcm.length > 0; if (first) this.began(); if (m.turn !== this.turn) return; // It gave way, so this piece must stay silent.
    this.o.emit('audio.play', { turn: m.turn, pcm: m.pcm, rate: m.rate, text: m.text, last: m.last, coo: first && this.o.settings().sounds && this.o.settings().voice === OTTER_VOICE && this.answers++ % 3 === 0 });
  }
  /** Counts its answers, so only some begin with an otter sound. Every time would soon be too much. */
  private answers = 0;
  /** The first sound of an answer. */
  private began(): void { this.playing = true; if (this.stamp.end) { this.timing.firstSound = Date.now() - this.stamp.end; this.timings.push(this.timing); if (this.timings.length > 30) this.timings.shift(); log('info', 'voice-turn', { ...this.timing }); this.stamp.end = 0; } if (this.state !== 'off') this.set('speaking');
      // The person may have started again while this reply was being prepared.
      if (this.state === 'off') return; if (this.userTalking) this.yield(); else if (Date.now() < this.hearing) this.giveWay(); }
  private fromListener(m: any): void {
    if (m.type === 'level') { this.o.emit('voice.level', m.value); return; }
    if (m.type === 'speech') {
      this.resetSilence();
      if (m.on && !this.userTalking) this.talkingSince = Date.now(); this.userTalking = m.on;
      // Real words were just said. An answer to the earlier question must not start on top of them.
      const meant = Date.now() - this.talkingSince >= MEANT; if (!m.on && meant) this.hearing = Date.now() + 2500;
      if (m.on && this.playing) this.yield(); else if (!m.on && this.bargeIn) { clearTimeout(this.bargeIn); this.bargeIn = null; this.o.emit('audio.duck', false); if (meant) this.giveWay(); }
    } else if (m.type === 'turn') {
      this.hearing = 0;
      if (this.state === 'off') return; if (this.playing && isEcho(m.text, this.speaking)) return;
      // Acting on a wild guess is worse than asking again.
      if (m.clear === false) { log('info', 'voice-unclear', { target: this.target }); const manual = this.target !== 'chat'; if (manual) this.stop(); this.o.unclear(++this.misses); if (manual) this.o.emit('voice.problem', UNCLEAR); return; }
      this.misses = 0;
      this.stamp.end = Date.now(); this.timing = { listen: Math.round(m.timing.seconds * 1000), transcribe: m.transcribeMs, firstWord: 0, firstSound: 0 };
      this.hush(); this.set('thinking'); this.o.emit('voice.heard', { text: m.text, target: this.target }); this.o.heard(m.text, m.timing as SpeechTiming, this.target); if (this.target !== 'chat') this.stop();
    } else if (m.type === 'empty') { this.hearing = 0; if (this.target !== 'chat') { this.stop(); this.o.emit('voice.problem', "I didn't catch any words. Check your microphone in Settings, then try again."); } else if (++this.misses >= 3) this.o.unclear(this.misses); } else if (m.type === 'error') log('warn', 'listen-error', { message: m.message });
  }
}
