/** Ollama and OpenAI-compatible services. Both stream text over HTTP. Whatever they send back is checked before it is used. */
import { z } from 'zod';
import { lines, ModelError, ThoughtFilter, withIdleLimit, type ChatRequest, type Provider } from '../provider.ts';
import { paceFor, waitFrom, type Pace } from './pace.ts';

const MAX_REPLY = 40_000;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
/** A short hiccup is tried once more, but only while nothing has been shown yet, so no words are ever said twice. */
async function stream(url: string, init: RequestInit, request: ChatRequest, onText: (t: string) => void, read: (line: string) => string | null, local: boolean, before: () => void = () => {}, refused?: (r: Response) => ModelError): Promise<string> {
  let heard = false; const text = (t: string) => { heard = true; onText(t); }, go = () => { before(); return once(url, init, request, text, read, local, refused); };
  try { return await go(); } catch (error) {
    if (local || heard || !(error instanceof ModelError) || !['busy', 'offline'].includes(error.kind)) throw error;
    await wait(700, request.signal); if (request.signal.aborted) throw new ModelError('cancelled', 'Stopped.'); return go();
  }
}

async function once(url: string, init: RequestInit, request: ChatRequest, onText: (t: string) => void, read: (line: string) => string | null, local: boolean, refused?: (r: Response) => ModelError): Promise<string> {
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
    throw local ? new ModelError('missing', "Ollama isn't running. Start it, or switch to the built-in AI in Settings.") : new ModelError('offline', "I can't reach the online model. Check your internet, or switch to “On this laptop”.");
  } finally { limit.done(); }
  if (!all.trim()) throw new ModelError('bad-reply', 'The model sent an empty reply. Please try again.');
  return all;
}

async function failure(response: Response, local: boolean): Promise<ModelError> {
  await response.body?.cancel();
  if (local) return response.status === 404 ? new ModelError('missing', "That Ollama model isn't installed. Pick another one in Settings.") : new ModelError('bad-reply', `Ollama reported a problem (${response.status}).`);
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

export function ollama(model: string, base = OLLAMA): Provider {
  return {
    id: 'ollama', local: true,
    chat: (r, onText) => stream(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: r.messages, stream: true, think: undefined, keep_alive: '10m', format: r.schema, options: { temperature: r.temperature, num_predict: r.maxTokens, num_ctx: 4096 } }) }, r, onText, (line) => {
      if (!line.trim()) return null;
      const part = ollamaPart.parse(JSON.parse(line));
      if (part.error) throw new ModelError('bad-reply', 'Ollama could not answer that. Please try again.');
      return part.message?.content ?? null;
    }, true),
  };
}

export async function ollamaModels(base = OLLAMA): Promise<string[]> {
  const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) });
  if (!r.ok) return []; return good(z.object({ name: z.string().min(1).max(110) }), ((await list(r)) as { models?: unknown } | null)?.models).map((m) => m.name);
}

export function online(options: { base: string; model: string; key: string; noCollection: boolean; onRequest: () => void }): Provider {
  const openRouter = options.base.startsWith('https://openrouter.ai/'), pace: Pace = paceFor(`${options.base} ${options.key}`);
  return {
    id: 'online', local: false,
    chat: (r, onText) => {
      const body = { model: options.model, messages: r.messages, stream: true, temperature: r.temperature, max_tokens: r.maxTokens,
        ...(r.schema ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: r.schema } } } : {}),
        ...(openRouter ? { provider: { data_collection: options.noCollection ? 'deny' : 'allow' }, reasoning: { effort: 'low', exclude: true } } : {}) };
      return stream(`${options.base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${options.key}` }, body: JSON.stringify(body) }, r, onText, (line) => {
        if (!line.startsWith('data:')) return null;
        const data = line.slice(5).trim(); if (!data || data === '[DONE]') return null;
        const part = onlinePart.parse(JSON.parse(data));
        if (part.error) throw Number(part.error.code) === 429 ? pace.refused(options.model, 20_000) : new ModelError('busy', 'The online model stopped part-way. Please try again.');
        return part.choices?.[0]?.delta?.content ?? null;
      }, false, () => { pace.ask(options.model, openRouter && options.model.endsWith(':free')); options.onRequest(); }, (r) => pace.refused(options.model, waitFrom(r.headers)));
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
