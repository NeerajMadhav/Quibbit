/** Who talks when. The speech processes are replaced, so every moment can be set exactly, whatever the speed of the computer. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { breath } from '../../src/speech/turns.ts';
import { defaultSettings } from '../../src/shared/contract.ts';

const helpers: { name: string; hear: (m: unknown) => void; sent: any[] }[] = [];
vi.mock('../../src/main/helpers.ts', () => ({ Helper: class { running = true; sent: any[] = []; constructor(o: { name: string; onMessage: (m: unknown) => void }) { helpers.push({ name: o.name, hear: o.onMessage, sent: this.sent }); } start() { return Promise.resolve(); } send(m: unknown) { this.sent.push(m); } stop() {} crash() {} } }));
const { VoiceService } = await import('../../src/main/voice.ts');

let voice: InstanceType<typeof VoiceService>, events: [string, any][], interrupted: number; const listener = () => helpers.find((h) => h.name === 'listening')!, speaker = () => helpers.find((h) => h.name === 'speaking')!;
const speech = (on: boolean) => listener().hear({ type: 'speech', on }), turn = (text: string) => listener().hear({ type: 'turn', text, clear: true, transcribeMs: 5, timing: { seconds: 1, speechSeconds: 1, pauses: [] } });
/** The first piece of sound for the answer that was asked for last. */
const sound = () => { const t = speaker().sent.findLast((m) => m.turn !== undefined).turn; speaker().hear({ type: 'audio', turn: t, pcm: new Float32Array(10), rate: 24000, text: 'x', last: false }); };
const played = () => events.filter(([n]) => n === 'audio.play').length;
beforeEach(async () => { vi.useFakeTimers({ now: 1e12 }); helpers.length = 0; events = []; along.length = 0; interrupted = 0; voice = new VoiceService({ models: '', settings: () => ({ ...defaultSettings, speakReplies: true, quiet: false }), emit: (n, d) => { events.push([n, d]); }, heard: () => {}, interrupted: () => { interrupted++; }, unclear: () => {}, along: (on) => { along.push(on); } }); const starting = voice.start('chat'); await vi.advanceTimersByTimeAsync(50); expect(voice.state).toBe('off'); voice.audio(new Float32Array(1600)); await starting; expect(voice.state).toBe('listening'); speech(true); vi.advanceTimersByTime(1500); speech(false); vi.advanceTimersByTime(700); turn('Tell me a story'); voice.say('Once there was an otter.', false); await vi.advanceTimersByTimeAsync(0); });
afterEach(() => { voice.shutdown(); vi.useRealTimers(); });

it('says what to do when the system refuses the microphone, and does not open it', async () => {
  const said: [string, unknown][] = [], v = new VoiceService({ models: '', settings: () => ({ ...defaultSettings }), emit: (n, d) => { said.push([n, d]); }, heard: () => {}, interrupted: () => {}, unclear: () => {}, along: () => {}, allowed: async () => false });
  await v.start('chat'); expect(said).toEqual([['voice.problem', expect.stringContaining('System Settings')]]); expect(v.state).toBe('off'); v.shutdown();
});

const along: boolean[] = [];
it('listens along without answering, keeps the last words, and is back to normal afterwards', async () => {
  const go = voice.start('along'); await vi.advanceTimersByTimeAsync(50); voice.audio(new Float32Array(1600)); await go; expect([voice.state, voice.target]).toEqual(['listening', 'along']); expect(events.filter(([n]) => n === 'audio.capture').at(-1)![1]).toMatchObject({ on: true, system: true });
  const ear = helpers.find((h) => h.sent.some((m) => m.mode === 'along'))!; ear.hear({ type: 'turn', text: 'Remind me to pay the thief.', clear: true, timing: {} }); expect(voice.state).toBe('listening'); await sayAnd('Hello there.'); expect(events.some(([n]) => n === 'audio.play')).toBe(false);
  voice.stop(); expect([voice.state, along.at(-1)]).toEqual(['thinking', true]); ear.hear({ type: 'turn', text: 'The end.', clear: true, timing: {} }); ear.hear({ type: 'stopped' }); expect([voice.state, along.at(-1)]).toEqual(['off', false]); expect(events.filter(([n, d]) => n === 'voice.heard' && d.target === 'along').map(([, d]) => (d as { text: string }).text)).toEqual(['Remind me to pay the thief.', 'The end.']);
  const again = voice.start('along'); await vi.advanceTimersByTimeAsync(50); voice.audio(new Float32Array(1600)); await again; voice.stop(); await vi.advanceTimersByTimeAsync(20_100); expect(voice.state).toBe('off');
});

const sayAnd = async (t: string) => { voice.say(t, false); await vi.advanceTimersByTimeAsync(0); };
it('turns the microphone off after two minutes without words, whatever the noise', async () => {
  const off = () => events.some(([n, d]) => n === 'voice.problem' && /heard nothing/.test(d as string)), fresh = async () => { voice.stop(); events = []; const go = voice.start('chat'); await vi.advanceTimersByTimeAsync(20); voice.audio(new Float32Array(1600)); await go; };
  await fresh(); await vi.advanceTimersByTimeAsync(118_000); expect(voice.state).toBe('listening'); await vi.advanceTimersByTimeAsync(3000); expect([voice.state, off()]).toEqual(['off', true]); expect(events.filter(([n]) => n === 'audio.capture').at(-1)![1]).toMatchObject({ on: false });
  // A fan: sounds come and go, but there are never words in them.
  await fresh(); for (let i = 0; i < 16 && voice.state !== 'off'; i++) { speech(true); await vi.advanceTimersByTimeAsync(9000); speech(false); listener().hear({ type: 'empty' }); await vi.advanceTimersByTimeAsync(1000); } expect(voice.state).toBe('off');
  // Real words start the time again, and a long story is not cut off.
  await fresh(); await vi.advanceTimersByTimeAsync(100_000); speech(true); await vi.advanceTimersByTimeAsync(60_000); expect(voice.state).toBe('listening'); speech(false); turn('And that was my whole day.'); voice.idle(); await vi.advanceTimersByTimeAsync(110_000); expect(voice.state).toBe('listening'); await vi.advanceTimersByTimeAsync(15_000); expect(voice.state).toBe('off');
});
it('says so when the microphone sends nothing, and can be stopped while it opens', async () => { voice.stop(); events = []; const a = voice.start('chat'); await vi.advanceTimersByTimeAsync(8100); await a; expect(voice.state).toBe('off'); expect(events.filter(([n]) => n === 'voice.problem')).toHaveLength(1); events = []; const b = voice.start('chat'); await vi.advanceTimersByTimeAsync(100); voice.stop(); await b; await vi.advanceTimersByTimeAsync(9000); expect(voice.state).toBe('off'); expect(events.filter(([n]) => n === 'voice.problem')).toHaveLength(0); const c = voice.start('chat'); await vi.advanceTimersByTimeAsync(10); const d = voice.start('practice'); await vi.advanceTimersByTimeAsync(10); voice.audio(new Float32Array(10)); await Promise.all([c, d]); expect([voice.state, voice.target]).toEqual(['listening', 'practice']); });
it('starts a long sentence with its first half, and loses no word', () => {
  const long = 'You can practice your English by listening to songs that you like every day.'; expect(breath(long)).toEqual(['You can practice your English', 'by listening to songs that you like every day.']); expect(breath('Nice to see you again, my friend.')).toHaveLength(1);
  for (const t of [long, 'The sky is blue because small particles scatter the light of the sun.', 'I went to the shop with my brother and his two dogs yesterday.', 'One two three four five six seven eight nine ten.']) expect(breath(t).join(' ')).toBe(t);
});
it('speaks when nobody else does', () => { sound(); expect(voice.state).toBe('speaking'); expect(played()).toBe(1); });
it('does not start on top of someone who is already talking', () => { speech(true); vi.advanceTimersByTime(800); sound(); expect(voice.state).toBe('listening'); expect(played()).toBe(0); expect(interrupted).toBe(1); });
it('does not start right after someone said something new, while it is still being understood', async () => { speech(true); vi.advanceTimersByTime(800); speech(false); vi.advanceTimersByTime(300); sound(); expect(played()).toBe(0); expect(interrupted).toBe(1); vi.advanceTimersByTime(300); turn('Stop please'); expect(voice.state).toBe('thinking'); await sayAnd('Sure.'); sound(); expect(voice.state).toBe('speaking'); });
it('stops within half a second when interrupted, also when the words are over quickly', () => { sound(); speech(true); vi.advanceTimersByTime(440); expect(voice.state).toBe('speaking'); vi.advanceTimersByTime(20); expect(voice.state).toBe('listening'); expect(interrupted).toBe(1); });
it('goes on after a cough', () => { sound(); speech(true); vi.advanceTimersByTime(200); speech(false); vi.advanceTimersByTime(3000); expect(voice.state).toBe('speaking'); expect(interrupted).toBe(0); expect(events.filter(([n]) => n === 'audio.duck').map(([, d]) => d)).toEqual([true, false]); });
it('is not held back by a cough before the answer', () => { speech(true); vi.advanceTimersByTime(200); speech(false); sound(); expect(played()).toBe(1); });
it('is not held back for long by a noise that turned out to be nothing', () => { speech(true); vi.advanceTimersByTime(800); speech(false); listener().hear({ type: 'empty' }); sound(); expect(played()).toBe(1); });
it('begins only some answers with a soft otter sound, and never in the middle of one', async () => { const coos: boolean[] = [], last = () => events.findLast(([n]) => n === 'audio.play')![1].coo as boolean; for (let i = 0; i < 6; i++) { voice.hush(); await sayAnd('Hello there.'); sound(); coos.push(last()); sound(); expect(last()).toBe(false); } expect(coos.filter(Boolean)).toHaveLength(2); });
