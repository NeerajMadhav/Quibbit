/**
 * Gets the speech files a developer needs after cloning (about 355 MB of downloads). Installed copies already include them.
 * Every file the app loads is checked against a known checksum. Usage: npm run models [folder]
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const root = process.argv[2] ?? 'models', release = 'https://github.com/k2-fsa/sherpa-onnx/releases/download', w = 'whisper/sherpa-onnx-whisper-base.en', k = 'kokoro/kokoro-int8-en-v0_19';
/** TinyASR is young and changes often, so one exact version is used. A newer one needs new checksums and the tests in tests/app/voice.spec.ts. */
const tiny = 'https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
const sources: { url: string; unpack?: string; file?: string; sums: Record<string, string> }[] = [
  { url: `${tiny}/models/en-ru-uk.tzf.gz`, file: 'tinyasr/en-ru-uk.tzf.gz', sums: { 'tinyasr/en-ru-uk.tzf.gz': '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53' } },
  { url: `${tiny}/web/tinyasr-relaxed.wasm`, file: 'tinyasr/tinyasr-relaxed.wasm', sums: { 'tinyasr/tinyasr-relaxed.wasm': '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d' } },
  { url: `${tiny}/models/silero_vad.onnx.gz`, file: 'tinyasr/silero_vad.onnx.gz', sums: { 'tinyasr/silero_vad.onnx.gz': '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13' } },
  { url: `${release}/asr-models/silero_vad.onnx`, file: 'silero_vad.onnx', sums: { 'silero_vad.onnx': '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6' } },
  { url: 'https://huggingface.co/csukuangfj/kokoro-multi-lang-v1_0/resolve/main/lexicon-us-en.txt', file: 'kokoro/lexicon-us-en.txt', sums: { 'kokoro/lexicon-us-en.txt': '7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14' } },
  { url: `${release}/asr-models/sherpa-onnx-whisper-base.en.tar.bz2`, unpack: 'whisper', sums: { [`${w}/base.en-encoder.int8.onnx`]: 'ef6b936f4c9b1d90a3b68634b60c4ed8576b26172b33c2535ec0e933c9edb823', [`${w}/base.en-decoder.int8.onnx`]: 'f7162ad6db2dbef16cfaeaa7f945b9d7dd9c1b8d472f6aca82f2273d185e4d41', [`${w}/base.en-tokens.txt`]: '306cd27f03c1a714eca7108e03d66b7dc042abe8c258b44c199a7ed9838dd930' } },
  { url: `${release}/tts-models/kokoro-int8-en-v0_19.tar.bz2`, unpack: 'kokoro', sums: { [`${k}/model.int8.onnx`]: 'e0530c5031c03c5dc957edfc6d72582c2246e9b4566643ff67eeb03610c11641', [`${k}/voices.bin`]: 'a372c67b056ef0b695c375d39b99630d23fb07ad4c8d87aa32a19a62fca523ad', [`${k}/tokens.txt`]: '4f31c71282d14af4e926cd12462078fe9d20d00c589e63fe2750a8f56d6d7f7b' } },
];
/** Larger copies and samples that come in the same download, 290 MB the app never opens. */
const UNUSED = [`${w}/base.en-encoder.onnx`, `${w}/base.en-decoder.onnx`, `${w}/test_wavs`];
const sum = async (path: string) => { const h = createHash('sha256'); for await (const c of createReadStream(path)) h.update(c as Buffer); return h.digest('hex'); };
const good = async (sums: Record<string, string>) => { for (const [f, s] of Object.entries(sums)) if (!existsSync(join(root, f)) || (await sum(join(root, f))) !== s) return false; return true; };
await Promise.all(sources.map(async (s) => {
  const name = s.url.split('/').at(-1)!; if (await good(s.sums)) return console.info(`${name}: already here and correct`);
  const target = join(root, s.file ?? `${name}.download`); mkdirSync(dirname(target), { recursive: true }); console.info(`${name}: downloading`);
  const r = await fetch(s.url); if (!r.ok || !r.body) throw new Error(`${s.url} answered ${r.status}`); await pipeline(Readable.fromWeb(r.body as never), createWriteStream(target));
  if (s.unpack) { mkdirSync(join(root, s.unpack), { recursive: true }); execFileSync('tar', ['-xjf', `${name}.download`, '-C', s.unpack], { cwd: root, stdio: 'inherit' }); rmSync(target); for (const f of UNUSED) rmSync(join(root, f), { recursive: true, force: true }); }
  if (!(await good(s.sums))) { for (const f of Object.keys(s.sums)) rmSync(join(root, f), { force: true }); throw new Error(`${name} did not match its checksum, so it was deleted.`); } console.info(`${name}: ready`);
}));
