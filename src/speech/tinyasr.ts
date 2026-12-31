/**
 * TinyASR, the main listener: small, quick, and good with quiet or noisy speech. It is one WebAssembly file, so it is the same on every system
 * and can reach nothing but the sound it is given. Whisper takes over when it fails, see worker.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

/** What the file offers. Numbers are places in its memory. */
interface Engine {
  memory: WebAssembly.Memory; tinyasr_alloc(n: number): number; tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asr: number, asrLength: number, vad: number, vadLength: number, error: number, errorLength: number): number;
  tinyasr_file_new(models: number, lang: number, beam: number, error: number, errorLength: number): number;
  tinyasr_file_push(file: number, pcm: number, n: number): void; tinyasr_file_finish(file: number): void; tinyasr_file_next(file: number): number; tinyasr_file_free(file: number): void;
}
const PROBLEM = 512, /** How many ways to read a sentence it compares. 4 is what its makers advise. */ BEAM = 4;

/** Reads the model once and returns what writes down speech: 16,000 samples a second, from -1 to 1. Throws when a file is missing, damaged or of another version. */
export function openTiny(models: string): (samples: Float32Array) => string {
  const x = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(join(models, 'tinyasr', 'tinyasr-relaxed.wasm'))), { env: { now: () => performance.now() / 1000 } }).exports as unknown as Engine;
  // The memory can grow and move at every call, so it is looked up each time.
  const bytes = () => new Uint8Array(x.memory.buffer), text = (p: number): string => { if (!p) return ''; const b = bytes(); return Buffer.from(b.buffer, p, b.indexOf(0, p) - p).toString('utf8'); };
  const put = (b: Uint8Array): [number, number] => { const p = x.tinyasr_alloc(b.length); bytes().set(b, p); return [p, b.length]; }, free = ([p, n]: [number, number]) => x.tinyasr_dealloc(p, n);
  /** Makes something that answers 0 and a reason when it cannot. */
  const make = (what: (error: number) => number): number => { const e = x.tinyasr_alloc(PROBLEM); bytes()[e] = 0; const made = what(e), why = text(e); x.tinyasr_dealloc(e, PROBLEM); if (!made) throw new Error(`tinyasr: ${why || 'no reason given'}`); return made; };
  const unpack = (name: string) => put(gunzipSync(readFileSync(join(models, 'tinyasr', name)))), model = unpack('en-ru-uk.tzf.gz'), /* It needs a newer one than the detector in worker.ts. */ vad = unpack('silero_vad.onnx.gz'), ready = make((e) => x.tinyasr_load(...model, ...vad, e, PROBLEM)); free(model); free(vad);
  const english = put(Buffer.from('en\0'));
  return (samples) => {
    const file = make((e) => x.tinyasr_file_new(ready, english[0], BEAM, e, PROBLEM)), words: string[] = [];
    const drain = () => { for (let p; (p = x.tinyasr_file_next(file)); ) for (const w of JSON.parse(text(p)) as { text: string }[]) words.push(w.text); };
    const size = samples.length * 4, p = x.tinyasr_alloc(size); new Float32Array(x.memory.buffer, p, samples.length).set(samples); x.tinyasr_file_push(file, p, samples.length); x.tinyasr_dealloc(p, size); drain();
    x.tinyasr_file_finish(file); drain(); x.tinyasr_file_free(file); return words.join(' ').replace(/\s+/g, ' ').trim();
  };
}
