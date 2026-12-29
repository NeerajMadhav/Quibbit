/** Ollama and OpenAI-compatible services. Both stream text over HTTP. Whatever they send back is checked before it is used. */
import { z } from 'zod';
import { HERE } from '../../shared/contract.ts';
import { lines, ModelError, THINKING_ROOM, ThoughtFilter, withoutSystem, withIdleLimit, type ChatRequest, type Provider } from '../provider.ts';
import { paceFor, waitFrom, type Pace } from './pace.ts';

const MAX_REPLY = 40_000;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
/** A short hiccup is tried once more, but only while nothing has been shown yet, so no words are ever said twice. */
async function stream(url: string, init: RequestInit, request: ChatRequest, onText: (t: string) => void, read: (line: string) => string | null, local: string | null, simpler: RequestInit | null, before: () => void = () => {}, refused?: (r: Response) => ModelError): Promise<string> {
  let heard = false; const text = (t: string) => { heard = true; onText(t); }, go = (how = init) => { before(); return once(url, how, request, text, read, local, refused); };
  try { return await go(); } catch (error) {
    // Models differ in what they accept. The same question is asked once more, without anything special.
    if (simpler && !heard && error instanceof ModelError && error.shape && !request.signal.aborted) return go(simpler);
    if (local || heard || !(error instanceof ModelError) || !['busy', 'offline'].includes(error.kind)) throw error;
    await wait(700, request.signal); if (request.signal.aborted) throw new ModelError('cancelled', 'Stopped.'); return go();
  }
}

async function once(url: string, init: RequestInit, request: ChatRequest, onText: (t: string) => void, read: (line: string) => string | null, local: string | null, refused?: (r: Response) => ModelError): Promise<string> {
  // The first reply can be slow while a local model loads into memory.
  const limit = withIdleLimit(request.signal, local ? 90_000 : 40_000);
  const filter = new ThoughtFilter(); let all = '';
  const add = (t: string) => { if (t) { all += t; onText(t); } if (all.length > MAX_REPLY) throw new ModelError('bad-reply', 'The reply was too long, so I stopped it.'); };
  try {
    const response = await fetch(url, { ...init, signal: limit.signal, redirect: 'error' });
    if (response.status === 429 && refused) { await response.body?.cancel(); throw refused(response); } if (!response.ok) throw await failure(response, local);
    if (!response.body) throw new ModelError('bad-reply', 'The model sent an empty reply.');
    for await (const line of lines(response.body)) { limit.alive(); const t = read(line); if (t) add(filter.push(t)); }
    add(filter.end());
  } catch (error) {
    if (request.signal.aborted) throw new ModelError('cancelled', 'Stopped.');
    if (limit.timedOut()) throw new ModelError('slow', 'The model took too long to answer. Try again, or pick a lighter model in Settings.');
    if (error instanceof ModelError) throw error;
    if (error instanceof SyntaxError || error instanceof z.ZodError) throw new ModelError('bad-reply', 'The model sent an unreadable reply. Please try again.');
    throw local ? new ModelError('missing', `${local} isn't running. Start it, or switch to the built-in AI in Settings.`) : new ModelError('offline', "I can't reach the online model. Check your internet, or switch to “On this laptop”.");
  } finally { limit.done(); }
  if (!all.trim()) throw new ModelError('bad-reply', 'The model sent an empty reply. Please try again.');
  return all;
}

async function failure(response: Response, local: string | null): Promise<ModelError> {
  await response.body?.cancel();
  if (response.status === 400 || response.status === 422) { const e = new ModelError('bad-reply', 'This model did not accept the question. Please try again, or pick another model in Settings.'); e.shape = true; return e; }
  if (local) return response.status === 404 ? new ModelError('missing', `That model isn't in ${local} any more. Pick another one in Settings.`) : new ModelError('bad-reply', `${local} reported a problem (${response.status}).`);
  if (response.status === 401 || response.status === 403) return new ModelError('key', 'The online service refused the sign-in. Connect again in Settings.');
  if (response.status === 402) return new ModelError('limit', 'That model needs credits. Pick a free one in Settings.');
  if (response.status === 429) return new ModelError('limit', "You've reached the online model's free limit for now. Wait a little, or switch to “On this laptop”.");
  if (response.status === 404) return new ModelError('missing', 'No online provider matches that model and your privacy choice. Pick another free model in Settings.');
  return new ModelError(response.status >= 500 || response.status === 408 ? 'busy' : 'bad-reply', `The online model is having trouble (${response.status}). Please try again.`);
}

const ollamaPart = z.object({ message: z.object({ content: z.string().nullish() }).nullish(), error: z.unknown().optional() });
const onlinePart = z.object({ choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }).nullish() })).nullish(), error: z.object({ code: z.unknown().optional() }).nullish() });
/** Reads a list, and refuses one that is far too long. */
async function list(r: Response, most = 20e6): Promise<unknown> { let size = 0, text = ''; const d = new TextDecoder(); if (r.body) for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) { size += c.length; if (size > most) throw new ModelError('bad-reply', 'That list was too long to read.'); text += d.decode(c, { stream: true }); } return JSON.parse(text + d.decode()); }
/** Keeps the entries that make sense, and leaves out the others. */
const good = <T>(shape: z.ZodType<T>, items: unknown): T[] => (Array.isArray(items) ? items : []).flatMap((i) => { const r = shape.safeParse(i); return r.success ? [r.data] : []; });

export const OLLAMA = 'http://127.0.0.1:11434';

/** These think even when they are asked not to. */
const THINKS = /gpt-oss|deepseek-r1|qwq|magistral|thinking|reason/i;
export function ollama(model: string, base = OLLAMA, /** Minutes it stays in memory after an answer. */ rest = 10): Provider {
  return {
    id: 'ollama', local: true,
    chat: (r, onText) => {
     const ask = (simple: boolean): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: simple ? withoutSystem(r.messages) : r.messages, stream: true, ...(simple ? {} : { think: false, format: r.schema }), keep_alive: `${rest}m`, options: { temperature: r.temperature, num_predict: r.maxTokens + (THINKS.test(model) ? THINKING_ROOM : 0), num_ctx: 4096 } }) });
     return stream(`${base}/api/chat`, ask(false), r, onText, (line) => {
      if (!line.trim()) return null;
      const part = ollamaPart.parse(JSON.parse(line));
      if (part.error) throw new ModelError('bad-reply', 'Ollama could not answer that. Please try again.');
      return part.message?.content ?? null;
     }, 'Ollama', ask(true)); },
  };
}

export async function ollamaModels(base = OLLAMA): Promise<string[]> {
  const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) });
  if (!r.ok) return []; return good(z.object({ name: z.string().min(1).max(110) }), ((await list(r)) as { models?: unknown } | null)?.models).map((m) => m.name);
}

/** One line of a streamed answer in the form that OpenAI started and most model apps use. */
function event(line: string): z.infer<typeof onlinePart> | null { const data = line.startsWith('data:') ? line.slice(5).trim() : ''; return !data || data === '[DONE]' ? null : onlinePart.parse(JSON.parse(data)); }

/** Model apps that people run on their own computer, at the address they use when nothing was changed. All of them speak like OpenAI. */
export const APPS = [{ name: 'LM Studio', base: 'http://127.0.0.1:1234/v1' }, { name: 'Jan', base: 'http://127.0.0.1:1337/v1' }, { name: 'llama.cpp', base: 'http://127.0.0.1:8080/v1' }, { name: 'KoboldCpp', base: 'http://127.0.0.1:5001/v1' }, { name: 'GPT4All', base: 'http://127.0.0.1:4891/v1' }];
const port = (u: string) => { try { return new URL(u).port; } catch { return ''; } };
export const appName = (base: string): string => APPS.find((a) => port(a.base) === port(base))?.name ?? 'The model app';
/** Any of those apps. Only used with an address on this computer. */
export function server(base: string, model: string, rest = 10): Provider {
  const name = appName(base);
  return { id: 'server', local: true, chat: (r, onText) => {
    // LM Studio frees the memory after this many seconds without a question.
    const ask = (simple: boolean): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: simple ? withoutSystem(r.messages) : r.messages, stream: true, temperature: r.temperature, max_tokens: r.maxTokens + THINKING_ROOM, ...(name === 'LM Studio' && !simple ? { ttl: rest * 60 } : {}), ...(r.schema && !simple ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: r.schema } } } : {}) }) });
    return stream(`${base}/chat/completions`, ask(false), r, onText, (line) => { const part = event(line); if (part?.error) throw new ModelError('bad-reply', `${name} could not answer that. Please try again.`); return part?.choices?.[0]?.delta?.content ?? null; }, name, ask(true));
  } };
}
/** The models an app offers for chatting. Empty when it is not running. */
export async function serverModels(base: string, patience = 1200): Promise<string[]> {
  try { const r = await fetch(`${base}/models`, { signal: AbortSignal.timeout(patience), redirect: 'error' }); if (!r.ok) { await r.body?.cancel(); return []; } return good(z.object({ id: z.string().min(1).max(200) }), ((await list(r, 2e6)) as { data?: unknown } | null)?.data).map((m) => m.id).filter((id) => !/embed|whisper|rerank|\btts\b/i.test(id)).slice(0, 100); } catch { return []; }
}
/** What people type or paste, as an address: "localhost:1234" is enough. Null when it is not on this computer. */
export function here(typed: string): string | null { let u = typed.trim().replace(/\/+$/, '').replace(/\/(?:chat\/completions|models)$/, ''); if (/^\d{2,5}$/.test(u)) u = `localhost:${u}`; if (!/^https?:\/\//i.test(u)) u = `http://${u}`; return HERE.test(u) ? u.replace(/^(https?:\/\/)localhost/i, '$1127.0.0.1') : null; }

export function online(options: { base: string; model: string; key: string; noCollection: boolean; onRequest: () => void }): Provider {
  const openRouter = options.base.startsWith('https://openrouter.ai/'), pace: Pace = paceFor(`${options.base} ${options.key}`);
  return {
    id: 'online', local: false,
    chat: (r, onText) => {
      // The privacy choice stays in both, whatever else is left out.
      const ask = (simple: boolean): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${options.key}` }, body: JSON.stringify({ model: options.model, messages: simple ? withoutSystem(r.messages) : r.messages, stream: true, ...(simple ? {} : { temperature: r.temperature }), max_tokens: r.maxTokens + THINKING_ROOM,
        ...(r.schema && !simple ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: r.schema } } } : {}),
        ...(openRouter ? { provider: { data_collection: options.noCollection ? 'deny' : 'allow' }, ...(simple ? {} : { reasoning: { effort: 'low', exclude: true } }) } : {}) }) });
      return stream(`${options.base}/chat/completions`, ask(false), r, onText, (line) => {
        const part = event(line); if (!part) return null;
        if (part.error) throw Number(part.error.code) === 429 ? pace.refused(options.model, 20_000) : new ModelError('busy', 'The online model stopped part-way. Please try again.');
        return part.choices?.[0]?.delta?.content ?? null;
      }, null, ask(true), () => { pace.ask(options.model, openRouter && options.model.endsWith(':free')); options.onRequest(); }, (r) => pace.refused(options.model, waitFrom(r.headers)));
    },
  };
}

type OnlineModel = { id: string; name: string; free: boolean };
const listed = z.object({ id: z.string().min(1).max(160), name: z.string().max(200).nullish(), architecture: z.object({ output_modalities: z.array(z.string()).nullish() }).nullish() });
/** The list rarely changes, so it is asked for at most once in ten minutes. */
const known = new Map<string, { at: number; models: OnlineModel[] }>();
export async function onlineModels(base: string, now = Date.now()): Promise<OnlineModel[]> {
  const had = known.get(base); if (had && now - had.at < 600_000) return had.models;
  let data: unknown; try { const r = await fetch(`${base}/models`, { signal: AbortSignal.timeout(12_000), redirect: 'error' }); if (!r.ok) throw new Error(String(r.status)); data = ((await list(r)) as { data?: unknown } | null)?.data; } catch { throw new ModelError('offline', 'I could not load the list of online models. Check your internet, then try again.'); }
  const models = good(listed, data).filter((m) => !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text')).map((m) => ({ id: m.id, name: m.name ?? m.id, free: m.id.endsWith(':free') })).sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
  if (models.length) known.set(base, { at: now, models }); return models;
}
