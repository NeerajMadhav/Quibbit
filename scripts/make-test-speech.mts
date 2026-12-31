/** Creates spoken WAV files for the app tests, using the bundled voice. */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Phonemizer, parseLexicon } from '../src/speech/phonemes.ts';
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node'), k = 'models/kokoro/kokoro-int8-en-v0_19', lexicon = 'models/kokoro/lexicon-us-en.txt', out = 'test-results/speech';
const tts = new sherpa.OfflineTts({ model: { kokoro: { model: `${k}/model.int8.onnx`, voices: `${k}/voices.bin`, tokens: `${k}/tokens.txt`, lexicon }, numThreads: 4, provider: 'cpu' }, maxNumSentences: 1 }), phonemes = new Phonemizer(parseLexicon(readFileSync(lexicon, 'utf8')));
const lines: Record<string, string[]> = {
  reminder: ["Can you help me set the reminder for two o'clock tomorrow?", 'I have a meeting with my teammate regarding the project.'], question: ['Hello Quibbit! What should I do to speak English with more confidence?'],
  together: ['I have a meeting with Ravi tomorrow at three pm.', '', '', 'I need to create a to-do list.', '', '', 'Um, buy milk, eggs and bread.'],
  interrupt: ['Please tell me a long story about a brave little otter and the sea.', '', 'Stop please, I want to ask you about my English instead.'],
  practice: ['Prompt chaining is a way to split a big task into smaller steps.', 'First, the output of one prompt goes into the next prompt.', 'It is more reliable because you can check each step.', 'For example, you find the facts and then you write a summary.'],
  // One spoken order, then something from the heart with a pause to think in the middle.
  rooms: ['Please turn on the no sleep mode.', '', '', 'I had a really bad day at work.', '', '', 'My manager blamed me in the meeting.', '~', 'And nobody said a word for me.'],
  // A person changing their mind, far from the microphone, with a fan running. And speech nobody could understand.
  quiet: ['Um, remind me tomorrow at five pm, no, sorry, six pm, to call my brother.'], garbled: ['Please tell me about the weather and the sea.', 'I want to know about the stars and the moon.'],
};
mkdirSync(out, { recursive: true });
/** Names after the command make only those, because all of them take minutes. */
const only = process.argv.slice(2);
for (const [name, sentences] of Object.entries(lines).filter(([n]) => !only.length || only.includes(n))) {
  const parts = [new Float32Array(24_000)]; for (const s of sentences) { if (s === '~') { parts.push(new Float32Array(24_000 * 0.8)); continue; } if (!s) { parts.push(new Float32Array(24_000 * 6)); continue; } const p = [...phonemes.sentence(s)]; parts.push(tts.generate({ text: '', sid: 2, speed: 1, enableExternalBuffer: false, generationConfig: { sid: 2, speed: 1, phonemeCodepoints: [p.map((c) => c.codePointAt(0)!)] } }).samples, new Float32Array(9600)); } parts.push(new Float32Array(24_000 * 3));
  if (name === 'quiet') for (const p of parts) for (let i = 0; i < p.length; i++) p[i] = p[i]! * 0.06 + (Math.random() - 0.5) * 0.003;
  if (name === 'garbled') for (const p of parts) p.reverse();
  const n = parts.reduce((a, b) => a + b.length, 0), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24_000, 24); b.writeUInt32LE(48_000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let at = 44; for (const p of parts) for (const v of p) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), at); at += 2; } writeFileSync(`${out}/${name}.wav`, b); console.info(name, (n / 24_000).toFixed(1), 's');
}
