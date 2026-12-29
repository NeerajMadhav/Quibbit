/** The one interface every language model sits behind, so swapping models never touches callers. */
export interface ChatTurn { role: 'system' | 'user' | 'assistant'; content: string }
export interface ChatRequest {
  messages: ChatTurn[]; maxTokens: number; temperature: number; signal: AbortSignal;
  /** JSON schema the answer must follow. Callers still validate the result. */
  schema?: Record<string, unknown>;
}
export interface Provider {
  id: 'builtin' | 'ollama' | 'server' | 'online'; local: boolean;
  chat(request: ChatRequest, onText: (chunk: string) => void): Promise<string>;
}

export type FailureKind = 'offline' | 'key' | 'limit' | 'slow' | 'missing' | 'busy' | 'privacy' | 'bad-reply' | 'cancelled';
/** `message` is written for the user and always safe to show. */
export class ModelError extends Error {
  kind: FailureKind; /** The service did not accept how it was asked, so a simpler request may work. */ shape = false;
  constructor(kind: FailureKind, message: string) { super(message); this.kind = kind; this.name = 'ModelError'; }
}

/** Under about 1.5 billion parameters, told from the name. Such a model needs short rules and checked answers. */
export const tiny = (name: string): boolean => /(?:^|[:\-_ /])(?:0\.\d+|1(?:\.\d)?)b\b|(?:^|[:\-_ /])\d{2,3}m\b|\btinyllama\b/i.test(name);
/** Models that think before they answer use up their words on thoughts, so they get more room. */
export const THINKING_ROOM = 1500;
/** Some models know no system role. For them the rules go in front of the first message. */
export function withoutSystem(messages: ChatTurn[]): ChatTurn[] {
  const rules = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n'), rest = messages.filter((m) => m.role !== 'system'), at = rest.findIndex((m) => m.role === 'user'); if (!rules || at < 0) return rest;
  return rest.map((m, i) => (i === at ? { ...m, content: `${rules}\n\n${m.content}` } : m));
}

/** Fails a request that is silent for too long, while leaving slow but active replies alone. */
export function withIdleLimit(outer: AbortSignal, ms: number): { signal: AbortSignal; alive: () => void; done: () => void; timedOut: () => boolean } {
  const inner = new AbortController(); let late = false, timer: ReturnType<typeof setTimeout>;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => { late = true; inner.abort(); }, ms); };
  const stop = () => inner.abort();
  if (outer.aborted) stop(); else outer.addEventListener('abort', stop, { once: true });
  alive();
  return { signal: inner.signal, alive, done: () => { clearTimeout(timer); outer.removeEventListener('abort', stop); }, timedOut: () => late };
}

/** Removes hidden reasoning some models print before the answer. */
export class ThoughtFilter {
  private hidden = false; private held = '';
  push(chunk: string): string {
    this.held += chunk; let out = '';
    for (;;) {
      const tag = this.hidden ? '</think>' : '<think>', at = this.held.indexOf(tag);
      if (at >= 0) { if (!this.hidden) out += this.held.slice(0, at); this.held = this.held.slice(at + tag.length); this.hidden = !this.hidden; continue; }
      let keep = 0; for (let n = Math.min(tag.length - 1, this.held.length); n > 0; n--) if (tag.startsWith(this.held.slice(-n))) { keep = n; break; }
      const ready = this.held.slice(0, this.held.length - keep); this.held = this.held.slice(this.held.length - keep);
      return this.hidden ? out : out + ready;
    }
  }
  end(): string { const rest = this.hidden ? '' : this.held; this.held = ''; return rest; }
}

export async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream() as any).getReader() as ReadableStreamDefaultReader<string>; let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) { if (rest.trim()) yield rest; return; }
    const parts = (rest + value).split(/\r?\n/); rest = parts.pop()!;
    if (rest.length > 1_000_000) throw new ModelError('bad-reply', 'The model sent an unreadable reply.');
    yield* parts;
  }
}
