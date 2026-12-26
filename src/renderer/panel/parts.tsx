/** Small shared pieces: data loading, the live otter, the microphone button and message toasts. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CallInput, CallName, CallResult, Events } from '../../shared/contract.ts';
import type { PetMood, Settings, VoiceState, VoiceTarget } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { blinking, paint } from '../shared/paint.ts';

export type Page = Events['panel.page'];
interface App { settings: Settings; update: (s: Partial<Settings>) => Promise<void>; go: (p: Page) => void; tell: (text: string, undo?: boolean) => void; voice: { state: VoiceState; target: VoiceTarget }; attempt: (work: () => Promise<unknown>) => Promise<boolean> }
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

/** Loads data and reloads it whenever the app says it changed. */
export function useData<N extends CallName>(name: N, input?: CallInput<N>, kinds: Events['data.changed'][] = []): [CallResult<N> | undefined, () => void] {
  const [data, setData] = useState<CallResult<N>>(), key = JSON.stringify(input ?? null), { tell } = useApp(), watch = kinds.join(); const round = useRef(0);
  const load = useCallback(() => { const mine = ++round.current; (call as (n: N, i?: unknown) => Promise<CallResult<N>>)(name, key === 'null' ? undefined : JSON.parse(key)).then((d) => { if (mine === round.current) setData(d); }, (e: Error) => tell(e.message)); }, [name, key, tell]);
  useEffect(load, [load]); useEffect(() => on('data.changed', (k) => { if (watch.split(',').includes(k)) load(); }), [load, watch]);
  return [data, load];
}

export function Otter({ mood, size = 3 }: { mood: PetMood; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const still = matchMedia('(prefers-reduced-motion: reduce)').matches, draw = () => { const t = performance.now() / 1000; paint(ref.current!, mood, still ? { time: 0.5, blink: false, mouth: 0.3 } : { time: t, blink: blinking(t), mouth: Math.abs(Math.sin(t * 9)) }); }; draw(); if (still) return; const timer = setInterval(draw, 120); return () => clearInterval(timer); }, [mood]);
  return <canvas ref={ref} className="otter" style={{ width: 44 * size, height: 44 * size }} aria-hidden="true" />;
}

export function Mic({ target, label }: { target: VoiceTarget; label: string }) {
  const { voice, attempt } = useApp(), active = voice.state !== 'off' && voice.target === target, [level, setLevel] = useState(0);
  useEffect(() => { if (!active) { setLevel(0); return; } return on('voice.level', setLevel); }, [active]);
  const manual = target !== 'chat';
  return <button type="button" className={`mic ${active ? 'on' : ''}`} style={{ '--level': level } as React.CSSProperties} aria-pressed={active} onClick={() => void attempt(() => (active ? (manual ? call('voice.finishTurn') : call('voice.stop')) : call('voice.start', { target })))}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d={active ? 'M7 7h10v10H7z' : 'M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.9V22h2v-2.6a8 8 0 0 0 7-7.9Z'} /></svg>{active ? (manual ? "I'm finished" : 'Stop') : label}</button>;
}

export function Field({ label, hint, children }: { label: string; hint?: string | undefined; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function Switch({ label, hint, on: value, change, disabled }: { label: string; hint?: string; on: boolean; change: (v: boolean) => void; disabled?: boolean }) { return <label className="switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => change(e.target.checked)} /></label>; }
export const Empty = ({ mood, title, children }: { mood: PetMood; title: string; children?: ReactNode }) => <div className="empty"><Otter mood={mood} /><h2>{title}</h2>{children && <p>{children}</p>}</div>;
