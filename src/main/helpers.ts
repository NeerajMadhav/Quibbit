/** Starts and supervises helper processes: listening, speaking, the built-in AI and document reading. */
import { utilityProcess, type UtilityProcess } from 'electron';
import { join } from 'node:path';
import { ModelError, withIdleLimit, type Provider } from '../ai/provider.ts';
import { log } from './log.ts';

const script = (name: string) => join(__dirname, `${name}.js`);

/** A helper that is not ready after this long is stuck. Loading normally takes a few seconds. */
const STARTUP = 60_000;
/** Restarts a crashed helper a few times, then reports it as unavailable. */
export class Helper {
  private child: UtilityProcess | null = null; private crashes: number[] = []; private readyPromise: Promise<void> | null = null; private stopping = false;
  private name: string; private file: string; private args: string[]; private onMessage: (m: any) => void; private onCrash: () => void;
  constructor(o: { name: string; file: string; args?: string[]; onMessage: (m: any) => void; onCrash?: () => void }) { this.name = o.name; this.file = o.file; this.args = o.args ?? []; this.onMessage = o.onMessage; this.onCrash = o.onCrash ?? (() => {}); }
  get running(): boolean { return this.child !== null; }
  start(waitForReady = true): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.crashes = this.crashes.filter((t) => Date.now() - t < 120_000);
    if (this.crashes.length >= 3) return Promise.reject(new Error(`${this.name} keeps stopping. Wait two minutes, or restart Quibbit.`));
    const began = Date.now(), child = (this.child = utilityProcess.fork(script(this.file), this.args, { serviceName: `Quibbit ${this.name}`, stdio: 'ignore' })); this.stopping = false;
    return (this.readyPromise = new Promise((ok, bad) => {
      const slow = waitForReady ? setTimeout(() => { log('error', 'helper-stuck', { helper: this.name }); bad(new Error(`${this.name} took too long to start.`)); child.kill(); }, STARTUP) : undefined;
      child.on('message', (m: any) => { if (m.type === 'ready' && m.id === undefined) { clearTimeout(slow); log('info', 'helper-ready', { helper: this.name, ms: Date.now() - began }); ok(); } else if (m.type === 'failed') { log('error', 'helper-failed', { helper: this.name, message: m.message }); bad(new Error(`${this.name} could not start.`)); /* Ended, so the next try starts fresh. */ child.kill(); } else this.onMessage(m); });
      child.on('exit', (code) => { clearTimeout(slow); if (this.child !== child) { bad(new Error(`${this.name} stopped.`)); return; } this.child = null; this.readyPromise = null; if (!this.stopping) { this.crashes.push(Date.now()); log('error', 'helper-stopped', { helper: this.name, code }); this.onCrash(); } bad(new Error(`${this.name} stopped.`)); });
      if (!waitForReady) child.on('spawn', ok);
    }));
  }
  send(m: unknown): void { this.child?.postMessage(m); }
  stop(): void { this.stopping = true; this.child?.kill(); this.child = null; this.readyPromise = null; }
  /** For tests: end the process the hard way. */
  crash(): void { this.child?.kill(); }
}

export class BuiltinModel {
  private helper: Helper; private jobs = new Map<number, { text: (t: string) => void; done: () => void; fail: (m: string) => void }>(); private id = 0; private idle: ReturnType<typeof setTimeout> | null = null; graphics = ''; private keep: () => boolean; private rest: () => number; private leaving = false;
  /** `keep` says whether the model should stay loaded while nobody is chatting, and `rest` after how many minutes it goes otherwise. */
  constructor(keep: () => boolean = () => false, rest: () => number = () => 5) { this.keep = keep; this.rest = rest; this.helper = new Helper({ name: 'built-in AI', file: 'llm-worker', onCrash: () => this.drop(), onMessage: (m) => { const j = this.jobs.get(m.id); if (m.type === 'text') j?.text(m.text); else if (m.type === 'ready') this.graphics = String(m.gpu || 'processor'); else { this.jobs.delete(m.id); if (m.type === 'done') j?.done(); else j?.fail(m.message); } } }); }
  /** Ends every waiting request, so nothing waits for a process that is gone. */
  private drop(): void { const left = [...this.jobs.values()]; this.jobs.clear(); for (const j of left) j.fail('stopped'); }
  private async run(message: object, text: (t: string) => void, signal?: AbortSignal): Promise<void> {
    if (this.idle) clearTimeout(this.idle); this.leaving = false; await this.helper.start(false); const id = ++this.id; let late: ReturnType<typeof setTimeout> | undefined;
    if (signal?.aborted) throw new Error('cancelled');
    // A stopped request must not keep the chat waiting, even when the model is too busy to notice.
    const cancel = () => { this.helper.send({ type: 'cancel', id }); late = setTimeout(() => { const j = this.jobs.get(id); this.jobs.delete(id); j?.fail('cancelled'); }, 3000); };
    try { await new Promise<void>((done, bad) => { this.jobs.set(id, { text, done, fail: (m) => bad(new Error(m)) }); signal?.addEventListener('abort', cancel, { once: true }); this.helper.send({ ...message, id }); }); }
    // Give the memory back when nobody is chatting. Also after a reply that was stopped early, which ends as an error here.
    finally { clearTimeout(late); signal?.removeEventListener('abort', cancel); if (this.idle) clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.jobs.size && !this.keep()) this.helper.stop(); }, this.leaving ? 0 : this.rest() * 60_000); }
  }
  warm(path: string): Promise<void> { return this.run({ type: 'load', path }, () => {}); }
  /** Gives the memory back now, or as soon as the work it is doing is finished. */
  release(): void { if (this.jobs.size) this.leaving = true; else if (!this.keep()) this.helper.stop(); }
  stop(): void { if (this.idle) clearTimeout(this.idle); this.helper.stop(); this.drop(); }
  provider(path: string): Provider {
    return { id: 'builtin', local: true, chat: async (r, onText) => {
      const limit = withIdleLimit(r.signal, 90_000); let all = '';
      try { await this.run({ type: 'chat', path, messages: r.messages, maxTokens: r.maxTokens, temperature: r.temperature, schema: r.schema }, (t) => { limit.alive(); if (!limit.signal.aborted) { all += t; onText(t); } }, limit.signal); } catch (error) {
        if (r.signal.aborted) throw new ModelError('cancelled', 'Stopped.'); if (limit.timedOut()) { /* Silent for this long means stuck. A fresh process answers the next message. */ this.stop(); log('error', 'builtin-stuck'); } if (limit.timedOut()) throw new ModelError('slow', 'That took too long on this laptop. Try a lighter model or online mode in Settings.');
        log('error', 'builtin-failed', { message: (error as Error).message }); throw new ModelError('bad-reply', 'The built-in AI stopped. Close a few apps to free memory, then try again.');
      } finally { limit.done(); }
      if (!all.trim()) throw new ModelError('bad-reply', 'I lost my train of thought. Could you say that again?'); return all;
    } };
  }
}

export function readDocument(path: string): Promise<string> {
  return new Promise((ok, bad) => {
    const child = utilityProcess.fork(script('document-worker'), [], { serviceName: 'Quibbit documents', stdio: 'ignore', execArgv: ['--max-old-space-size=512'] });
    const timer = setTimeout(() => { child.kill(); bad(new Error('That file took too long to read.')); }, 30_000);
    child.on('message', (m: any) => { clearTimeout(timer); child.kill(); if (m.ok) ok(m.text); else bad(new Error(m.error)); });
    child.on('exit', () => { clearTimeout(timer); bad(new Error('I could not read that file.')); });
    child.postMessage({ path });
  });
}
