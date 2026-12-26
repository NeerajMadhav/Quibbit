/**
 * Chooses the language model and enforces the privacy rules for every request.
 * Never falls back from local to online by itself: that would send text out without consent.
 */
import type { EngineStatus, Settings } from '../shared/types.ts';
import { ModelError, type ChatRequest, type Provider } from './provider.ts';

export type Private = 'document' | 'memory';
export interface Parts { settings: () => Settings; key: () => Promise<string | null>; builtin: (path: string) => Provider; ollama: (model: string) => Provider; online: (s: Settings, key: string) => Provider; modelPath: (id: string) => { path: string; basic: boolean; label: string } | null }

export class ModelRouter {
  private parts: Parts;
  constructor(parts: Parts) { this.parts = parts; }

  /** Whether this kind of private text may be included in a request right now. */
  allows(kind: Private): boolean { const s = this.parts.settings(); return s.mode === 'local' || (kind === 'document' ? s.shareDocumentsOnline : s.shareMemoryOnline); }

  async provider(): Promise<Provider> {
    const s = this.parts.settings();
    if (s.mode === 'online') {
      if (!s.onlineConsent) throw new ModelError('privacy', 'Online mode needs your permission first. Open Settings to review it.');
      const key = await this.parts.key();
      if (!key) throw new ModelError('key', 'Connect an online service in Settings to start chatting.');
      if (!s.onlineModel) throw new ModelError('missing', 'Pick an online model in Settings.');
      return this.parts.online(s, key);
    }
    if (s.localEngine === 'ollama') { if (!s.ollamaModel) throw new ModelError('missing', 'Pick an Ollama model in Settings.'); return this.parts.ollama(s.ollamaModel); }
    const model = this.parts.modelPath(s.localModel);
    if (!model) throw new ModelError('missing', 'I need a language model before we can chat. Get one in Settings. Notes, reminders and lessons already work.');
    return this.parts.builtin(model.path);
  }

  async chat(request: ChatRequest & { uses?: Private[] }, onText: (t: string) => void = () => {}): Promise<string> {
    for (const kind of request.uses ?? []) if (!this.allows(kind)) throw new ModelError('privacy', kind === 'document' ? 'Your documents stay on this laptop. Allow sharing in Settings to use them online.' : 'Your memories stay on this laptop.');
    const { uses: _uses, ...plain } = request;
    return (await this.provider()).chat(plain, onText);
  }

  async status(): Promise<EngineStatus> {
    const s = this.parts.settings();
    const provider = s.mode === 'online' ? 'online' : s.localEngine;
    const local = s.mode === 'local' && s.localEngine === 'builtin' ? this.parts.modelPath(s.localModel) : null;
    const label = provider === 'online' ? s.onlineModel || 'Online' : provider === 'ollama' ? s.ollamaModel || 'Ollama' : local?.label ?? 'Built-in AI';
    const basic = provider === 'builtin' ? Boolean(local?.basic) : provider === 'ollama' ? /[:\-](?:0\.\d+|1(?:\.\d)?)b/i.test(s.ollamaModel) : false;
    try { await this.provider(); return { ok: true, provider, label, basic }; } catch (error) {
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
