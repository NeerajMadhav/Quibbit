/// <reference types="electron" />
/**
 * Built-in language model, in its own process so running out of memory cannot stop Quibbit.
 * Protocol: {type:'load'|'chat'|'cancel'|'unload'} in, {type:'ready'|'text'|'done'|'error'} out.
 */
import { statSync } from 'node:fs';
import { cpus } from 'node:os';
import type { Llama, LlamaContext, LlamaContextSequence, LlamaModel } from 'node-llama-cpp';
import type { ChatTurn } from './provider.ts';

type In = { type: 'load'; id: number; path: string } | { type: 'chat'; id: number; path: string; messages: ChatTurn[]; maxTokens: number; temperature: number; schema?: any } | { type: 'cancel'; id: number };
const port = process.parentPort;
let llama: Llama | null = null, model: LlamaModel | null = null, context: LlamaContext | null = null, sequence: LlamaContextSequence | null = null, loaded = '';
/** Under this size the processor answers sooner: graphics chips first spend seconds compiling code. Measured 0.15 s against 2.5 s. */
const SMALL = 1_000_000_000;
/** Using every thread is much slower on laptops that mix fast and slow cores. */
const THREADS = Math.max(2, Math.min(6, Math.floor(cpus().length / 2)));
const running = new Map<number, AbortController>();
let queue = Promise.resolve();

async function load(path: string): Promise<typeof import('node-llama-cpp')> {
  const lib = await import('node-llama-cpp');
  if (loaded === path) return lib;
  await model?.dispose(); model = null; context = null; sequence = null; loaded = '';
  const gpu = statSync(path).size < SMALL ? false : 'auto';
  if (llama && Boolean(llama.gpu) !== Boolean(gpu)) { await llama.dispose(); llama = null; }
  const open = async (on: false | 'auto') => {
    llama ??= await lib.getLlama({ build: 'never', gpu: on, logLevel: 'error' as any });
    model = await llama.loadModel({ modelPath: path });
    context = await model.createContext({ contextSize: { min: 2048, max: 4096 }, threads: THREADS });
  };
  // A graphics chip with too little memory, or an old driver, fails here. The processor is slower, but it always works.
  try { await open(gpu); } catch (error) { if (!gpu) throw error; const failed = model as LlamaModel | null; model = null; context = null; await failed?.dispose().catch(() => {}); await llama?.dispose().catch(() => {}); llama = null; await open(false); }
  // One lasting sequence, so text it has already read is not read again on every turn.
  sequence = context!.getSequence();
  loaded = path;
  return lib;
}

async function chat(m: Extract<In, { type: 'chat' }>): Promise<void> {
  const abort = running.get(m.id)!;
  const lib = await load(m.path);
  if (abort.signal.aborted) throw new Error('cancelled');
  const session = new lib.LlamaChatSession({ contextSequence: sequence!, autoDisposeSequence: false });
  try {
    session.setChatHistory(m.messages.slice(0, -1).map((t) => t.role === 'system' ? { type: 'system', text: t.content } : t.role === 'user' ? { type: 'user', text: t.content } : { type: 'model', response: [t.content] }));
    const grammar = m.schema ? await llama!.createGrammarForJsonSchema(m.schema) : undefined;
    await session.prompt(m.messages.at(-1)!.content, {
      maxTokens: m.maxTokens, temperature: m.temperature, signal: abort.signal, budgets: { thoughtTokens: 0 },
      repeatPenalty: { penalty: 1.1, lastTokens: 64 }, onTextChunk: (text: string) => port.postMessage({ type: 'text', id: m.id, text }),
      ...(grammar ? { grammar } : {}),
    } as any);
  } finally { session.dispose(); }
}

port.on('message', ({ data: m }: { data: In }) => {
  if (m.type === 'cancel') { running.get(m.id)?.abort(new Error('cancelled')); return; }
  running.set(m.id, new AbortController());
  // One at a time: two generations would compete for the same memory.
  queue = queue.then(async () => {
    try {
      if (m.type === 'load') {
        await load(m.path);
        // First use compiles graphics code, which takes seconds. Do it now, not in the first conversation.
        await chat({ type: 'chat', id: m.id, path: m.path, messages: [{ role: 'system', content: 'You are a friendly otter who helps people speak better English. '.repeat(12) }, { role: 'user', content: 'Hi' }], maxTokens: 2, temperature: 0 });
        port.postMessage({ type: 'ready', id: m.id, gpu: llama!.gpu });
      } else await chat(m);
      port.postMessage({ type: 'done', id: m.id });
    } catch (error) { port.postMessage({ type: 'error', id: m.id, message: String((error as Error)?.message ?? error).slice(0, 300) }); } finally { running.delete(m.id); }
  });
});
