/** Typed access to the app from a window. Failed calls become normal errors with a message fit to show. */
import type { CallInput, CallName, CallResult, EventName, Events } from '../../shared/contract.ts';

interface Bridge { call(name: string, input?: unknown): Promise<{ ok: true; value: unknown } | { ok: false; error: string }>; on(name: string, listener: (data: unknown) => void): () => void }
const bridge = (window as unknown as { quibbit: Bridge }).quibbit;

export async function call<N extends CallName>(name: N, ...input: CallInput<N> extends undefined ? [] : [CallInput<N>]): Promise<CallResult<N>> { const r = await bridge.call(name, input[0]); if (!r.ok) throw new Error(r.error); return r.value as CallResult<N>; }
export const on = <N extends EventName>(name: N, listener: (data: Events[N]) => void): (() => void) => bridge.on(name, listener as (d: unknown) => void);
