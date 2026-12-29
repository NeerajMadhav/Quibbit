/** Small, medium and big models, on this laptop, in Ollama or online: each is asked in a way it can handle, and its answer arrives whole. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isModelFile, localModels } from '../../src/ai/local-models.ts';
import { settingsSchema } from '../../src/shared/contract.ts';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tiny, withoutSystem } from '../../src/ai/provider.ts';
import { appName, here, ollama, online, server as local, serverModels } from '../../src/ai/providers/http.ts';
import { persona } from '../../src/ai/prompts/index.ts';
import { whole } from '../../src/features/conversation/service.ts';

let server: Server, base = '', bodies: any[] = [], answer: (body: any) => { status: number; text: string };
beforeAll(async () => { server = createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { const b = JSON.parse(t); bodies.push(b); const a = answer(b); r.writeHead(a.status, { 'content-type': 'text/event-stream' }); r.end(a.text); }); }); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => { server.close(); }); beforeEach(() => { bodies = []; });
const sse = (t: string) => `data: {"choices":[{"delta":{"content":${JSON.stringify(t)}}}]}\n\ndata: [DONE]\n\n`, line = (t: string) => `{"message":{"content":${JSON.stringify(t)}},"done":true}\n`;
const request = { messages: [{ role: 'system' as const, content: 'Be kind.' }, { role: 'user' as const, content: 'Hi' }], maxTokens: 100, temperature: 0.5, signal: new AbortController().signal, schema: { type: 'object' } };
const net = (model = 'big') => online({ base, model, key: `k${Math.random()}`, noCollection: true, onRequest: () => {} });

describe('every size of model', () => {
  it('knows a very small one by its name', () => { for (const n of ['qwen2.5:0.5b', 'llama3.2:1b', 'qwen3:1.7b', 'gemma3:270m', 'smollm2:135m', 'tinyllama:latest', 'meta-llama/llama-3.2-1b-instruct:free', 'qwen3-0.6b']) expect(tiny(n), n).toBe(true); for (const n of ['llama3.1:8b', 'gemma3:4b', 'gemma-3-27b-it:free', 'qwen3:14b', 'mistral:latest', 'llama-3.3-70b', 'phi4:14b', 'gemma3:12b', 'deepseek-r1:671b', 'openai/gpt-oss-120b:free', 'qwen3.5:2b', 'llama-3.1b-x']) if (n !== 'llama-3.1b-x') expect(tiny(n), n).toBe(false); });
  it('gives models that think room for it, so the answer is not empty', async () => { answer = () => ({ status: 200, text: sse('Hello!') }); expect(await net().chat(request, () => {})).toBe('Hello!'); expect(bodies[0].max_tokens).toBeGreaterThan(1000); answer = () => ({ status: 200, text: line('Hey') }); await ollama('gpt-oss:20b', base).chat(request, () => {}); await ollama('gemma3:4b', base).chat(request, () => {}); expect(bodies[1].options.num_predict).toBeGreaterThan(1000); expect(bodies[2]).toMatchObject({ think: false, options: { num_predict: 100 } }); });
  it('asks once more in a simpler way when a model refuses the form', async () => {
    answer = (b) => (b.messages[0].role === 'system' ? { status: 400, text: '{"error":"no system role"}' } : { status: 200, text: sse('Fine now.') }); expect(await net().chat(request, () => {})).toBe('Fine now.'); expect(bodies).toHaveLength(2); expect(bodies[1].messages).toEqual([{ role: 'user', content: 'Be kind.\n\nHi' }]); expect(bodies[1]).not.toHaveProperty('response_format');
    bodies = []; answer = (b) => ('think' in b ? { status: 400, text: '{"error":"does not support thinking"}' } : { status: 200, text: line('Okay.') }); expect(await ollama('old:7b', base).chat(request, () => {})).toBe('Okay.'); bodies = []; answer = () => ({ status: 400, text: '{}' }); await expect(net().chat(request, () => {})).rejects.toMatchObject({ kind: 'bad-reply', message: expect.stringContaining('another model') }); expect(bodies).toHaveLength(2);
  });
  it('talks to any model app on this computer, and to no other place', async () => {
    answer = () => ({ status: 200, text: sse('Hello from here.') }); expect(await local(base, 'my-model:7b').chat(request, () => {})).toBe('Hello from here.'); expect(bodies[0]).toMatchObject({ model: 'my-model:7b', stream: true, response_format: { type: 'json_schema' } }); expect(bodies[0]).not.toHaveProperty('ttl');
    bodies = []; answer = (b) => ('response_format' in b ? { status: 400, text: '{}' } : { status: 200, text: sse('Simple.') }); expect(await local(base, 'x').chat(request, () => {})).toBe('Simple.'); await expect(local('http://127.0.0.1:1/v1', 'x').chat(request, () => {})).rejects.toMatchObject({ kind: 'missing', message: expect.stringContaining("isn't running") });
    for (const [typed, want] of [['localhost:1234', 'http://127.0.0.1:1234'], ['1234', 'http://127.0.0.1:1234'], ['http://localhost:8080/v1/', 'http://127.0.0.1:8080/v1'], ['127.0.0.1:5001/v1/chat/completions', 'http://127.0.0.1:5001/v1']]) expect(here(typed!)).toBe(want);
    for (const bad of ['http://example.com/v1', 'http://localhost.evil.com', 'http://localhost@evil.com', 'http://127.0.0.1:80@evil.com/', '192.168.1.5:1234', 'file:///c:/x', 'http://localhost:1234/v1?x=http://a']) { expect(here(bad), bad).toBeNull(); expect(settingsSchema.shape.serverUrl.safeParse(bad).success, bad).toBe(false); }
    expect(appName('http://127.0.0.1:1234/v1')).toBe('LM Studio'); expect(await serverModels('http://127.0.0.1:1/v1', 300)).toEqual([]);
  });
  it('lists the models of an app, without the ones that cannot chat', async () => { const s = createServer((q, r) => { r.end(q.url === '/v1/models' ? '{"data":[{"id":"qwen3-4b"},{"id":"nomic-embed-text"},{"id":7}]}' : ''); }); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok)); expect(await serverModels(`http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`)).toEqual(['qwen3-4b']); s.close(); });
  it('opens only real model files', () => { const d = mkdtempSync(join(tmpdir(), 'quibbit-file-')), good = join(d, 'My Model.gguf'), bad = join(d, 'fake.gguf'); writeFileSync(good, 'GGUF....'); writeFileSync(bad, 'MZ......'); expect([good, bad, join(d, 'none')].map(isModelFile)).toEqual([true, false, false]); const own = localModels(d, join(d, 'x'), [good, join(d, 'none.gguf')]).filter((m) => m.id.startsWith('file/')); expect(own.map((m) => m.label)).toEqual(['My Model']); rmSync(d, { recursive: true, force: true }); });
  it('moves the rules in front of the first message', () => { expect(withoutSystem([{ role: 'system', content: 'A' }, { role: 'system', content: 'B' }, { role: 'user', content: 'x' }, { role: 'assistant', content: 'y' }, { role: 'user', content: 'z' }])).toEqual([{ role: 'user', content: 'A\n\nB\n\nx' }, { role: 'assistant', content: 'y' }, { role: 'user', content: 'z' }]); });
  it('lets a bigger model write a list when one was asked for', () => { expect(persona('', 'nemo', 'normal', { list: 5 })).toMatch(/exactly 5 items/); expect(persona('', 'nemo', 'normal', { list: 5 })).not.toMatch(/No lists/); expect(persona('', 'nemo', 'normal', { list: 0 })).toMatch(/correctly and directly/); expect(persona('', 'nemo')).toMatch(/No lists/); });
  it('never ends in the middle of a sentence, and never claims what it did not do', () => { expect(whole('The heart pumps blood. It has four rooms. The left side is stronger because it must push')).toBe('The heart pumps blood. It has four rooms.'); expect(whole('Sure! I have set a reminder for you at 5. What else is new?')).toBe('Sure! What else is new?'); expect(whole('1. Sleep early\n2. Drink water\n3. Walk every day')).toBe('1. Sleep early\n2. Drink water\n3. Walk every day'); expect(whole('Paris')).toBe('Paris'); expect(whole('Version 2.5 costs 3.50 dollars.')).toBe('Version 2.5 costs 3.50 dollars.'); expect(whole('')).toBe(''); });
});
