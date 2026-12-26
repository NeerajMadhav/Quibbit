/** The one interface every language model sits behind, so swapping models never touches callers. */
export interface ChatTurn { role: 'system' | 'user' | 'assistant'; content: string }
export interface ChatRequest {
  messages: ChatTurn[]; maxTokens: number; temperature: number; signal: AbortSignal;
  /** JSON schema the answer must follow. Callers still validate the result. */
  schema?: Record<string, unknown>;
}
export interface Provider {
  id: 'builtin' | 'ollama' | 'online'; local: boolean;
  chat(request: ChatRequest, onText: (chunk: string) => void): Promise<string>;
}

export type FailureKind = 'offline' | 'key' | 'limit' | 'slow' | 'missing' | 'busy' | 'privacy' | 'bad-reply' | 'cancelled';
/** `message` is written for the user and always safe to show. */
export class ModelError extends Error {
  kind: FailureKind;
  constructor(kind: FailureKind, message: string) { super(message); this.kind = kind; this.name = 'ModelError'; }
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
