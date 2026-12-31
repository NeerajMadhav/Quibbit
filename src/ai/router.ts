/**
 * Chooses the language model and enforces the privacy rules for every request.
 * Never falls back from local to online by itself: that would send text out without consent.
 * `where` asks for the other place on purpose. Online still needs the consent and the key.
 */
import type { EngineStatus, Settings } from '../shared/types.ts';
import { ModelError, tiny, type ChatRequest, type Provider } from './provider.ts';

export type Private = 'document' | 'memory'; export type Where = Settings['mode'];
export interface Place { where: Where; basic: boolean; label: string }
export interface Parts { settings: () => Settings; key: () => Promise<string | null>; builtin: (path: string) => Provider; ollama: (model: string) => Provider; server: (base: string, model: string) => Provider; online: (s: Settings, key: string) => Provider; modelPath: (id: string) => { path: string; basic: boolean; label: string } | null }

export class ModelRouter {
  private parts: Parts;
  /** What went wrong with each model the last time. Whether a model is chosen says nothing about whether it answers. */
  private failing = new Map<string, string>();
  constructor(parts: Parts) { this.parts = parts; }

  /** Whether this kind of private text may be included in a request right now. */
  allows(kind: Private, where?: Where): boolean { const s = this.parts.settings(); return (where ?? s.mode) === 'local' || (kind === 'document' ? s.shareDocumentsOnline : s.shareMemoryOnline); }

  async provider(where?: Where): Promise<Provider> {
    const s = this.parts.settings();
    if ((where ?? s.mode) === 'online') {
      if (!s.onlineConsent) throw new ModelError('privacy', 'Online mode needs your permission first. Open Settings to review it.');
      const key = await this.parts.key();
      if (!key) throw new ModelError('key', 'Connect an online service in Settings to start chatting.');
      if (!s.onlineModel) throw new ModelError('missing', 'Pick an online model in Settings.');
      return this.parts.online(s, key);
    }
    if (s.localEngine === 'ollama') { if (!s.ollamaModel) throw new ModelError('missing', 'Pick an Ollama model in Settings.'); return this.parts.ollama(s.ollamaModel); }
    if (s.localEngine === 'server') { if (!s.serverUrl || !s.serverModel) throw new ModelError('missing', 'Pick a model in Settings.'); return this.parts.server(s.serverUrl, s.serverModel); }
    const model = this.parts.modelPath(s.localModel);
    if (!model) throw new ModelError('missing', 'I need a language model before we can chat. Get one in Settings. Notes, reminders and lessons already work.');
    return this.parts.builtin(model.path);
  }

  async chat(request: ChatRequest & { uses?: Private[]; where?: Where }, onText: (t: string) => void = () => {}): Promise<string> {
    for (const kind of request.uses ?? []) if (!this.allows(kind, request.where)) throw new ModelError('privacy', kind === 'document' ? 'Your documents stay on this laptop. Allow sharing in Settings to use them online.' : 'Your memories stay on this laptop.');
    const { uses: _uses, where, ...plain } = request;
    const provider = await this.provider(where), { label } = await this.status(where), key = `${provider.id} ${label}`;
    try { const reply = await provider.chat(plain, onText); this.failing.delete(key); return reply; } catch (error) { if (error instanceof ModelError && !['cancelled', 'privacy', 'bad-reply'].includes(error.kind) && !plain.signal?.aborted) this.failing.set(key, error.message); throw error; }
  }

  /** Every model that can answer now and may see this, the chosen place first. Online is only a second choice when Settings allows it. */
  async places(uses: Private[] = []): Promise<Place[]> {
    const { mode, onlineBackup } = this.parts.settings(), all: Where[] = [mode, ...(mode === 'online' ? ['local' as const] : onlineBackup ? ['online' as const] : [])], out: Place[] = [];
    for (const where of all) { if (!uses.every((u) => this.allows(u, where))) continue; const s = await this.status(where); if (s.ok) out.push({ where, basic: s.basic, label: s.label }); } return out;
  }

  async status(where?: Where): Promise<EngineStatus> {
    const s = this.parts.settings();
    const provider = (where ?? s.mode) === 'online' ? 'online' : s.localEngine;
    const local = provider === 'builtin' ? this.parts.modelPath(s.localModel) : null;
    const label = provider === 'online' ? s.onlineModel || 'Online' : provider === 'ollama' ? s.ollamaModel || 'Ollama' : provider === 'server' ? s.serverModel || 'My model' : local?.label ?? 'Built-in AI';
    const basic = provider === 'builtin' ? Boolean(local?.basic) : tiny(provider === 'ollama' ? s.ollamaModel : provider === 'server' ? s.serverModel : s.onlineModel);
    try { const p = await this.provider(where), trouble = this.failing.get(`${p.id} ${label}`); return { ok: true, provider, label, basic, ...(trouble ? { trouble } : {}) }; } catch (error) {
      const e = error as ModelError;
      return { ok: false, provider, label, basic, problem: e.message, fix: e.kind === 'key' ? 'connect' : provider === 'builtin' ? 'download' : 'settings' };
    }
  }
}

/** Pulls the first JSON object out of a reply. Returns null instead of guessing. */
export function readJson(text: string): unknown {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}
