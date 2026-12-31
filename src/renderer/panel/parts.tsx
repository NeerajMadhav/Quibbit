/** Small shared pieces: data loading, the live otter, the microphone button and message toasts. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CallInput, CallName, CallResult, Events } from '../../shared/contract.ts';
import type { PetMood, Settings, VoiceState, VoiceTarget } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { calmly, wearing } from '../../shared/looks.ts';
import { waves } from '../shared/waves.ts';
import { blinking, paint } from '../shared/paint.ts';

export type Page = Events['panel.page'];
export type SettingsPart = 'otter' | 'ai' | 'voice' | 'you' | 'data' | 'guide';
interface App { settings: Settings; update: (s: Partial<Settings>) => Promise<void>; go: (p: Page, part?: SettingsPart) => void; tell: (text: string, undo?: boolean) => void; voice: { state: VoiceState; target: VoiceTarget }; attempt: (work: () => Promise<unknown>) => Promise<boolean> }
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

/** Loads data and reloads it whenever the app says it changed. */
export function useData<N extends CallName>(name: N, input?: CallInput<N>, kinds: Events['data.changed'][] = []): [CallResult<N> | undefined, () => void] {
  const [data, setData] = useState<CallResult<N>>(), key = JSON.stringify(input ?? null), { tell } = useApp(), watch = kinds.join(); const round = useRef(0);
  const load = useCallback(() => { const mine = ++round.current; (call as (n: N, i?: unknown) => Promise<CallResult<N>>)(name, key === 'null' ? undefined : JSON.parse(key)).then((d) => { if (mine === round.current) setData(d); }, (e: Error) => tell(e.message)); }, [name, key, tell]);
  useEffect(load, [load]); useEffect(() => on('data.changed', (k) => { if (watch.split(',').includes(k)) load(); }), [load, watch]);
  return [data, load];
}

/** The live otter, in what it wears now. `thing` lets it play with a toy, from the start whenever `turn` changes. */
export function Otter({ mood, size = 3, thing = null, turn = 0 }: { mood: PetMood; size?: number; thing?: string | null; turn?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), app = useContext(AppContext) as App | null, /* The screen for a stuck window has no settings. */ wear = app ? wearing(app.settings).join() : '';
  useEffect(() => { const still = matchMedia('(prefers-reduced-motion: reduce)').matches, on = wear ? wear.split(',') : [], from = performance.now(), story = mood === 'play' || mood === 'snow', draw = () => { const now = performance.now() / 1000; paint(ref.current!, mood, still ? { wear: calmly(on), thing, time: mood === 'snow' ? 15 : story ? 2.6 : 0.5, blink: false, mouth: 0.3 } : { wear: on, thing, time: story ? now - from / 1000 : now, blink: blinking(now), mouth: Math.abs(Math.sin(now * 9)) }, 'floor', null, story ? 'play' : 'otter'); }; draw(); if (still) return; const timer = setInterval(draw, 120); return () => clearInterval(timer); }, [mood, wear, thing, turn]);
  return <canvas ref={ref} className={mood === 'climb' ? 'otter climbs' : 'otter'} style={{ width: 44 * size, height: 44 * size }} aria-hidden="true" />;
}

/** Bars that move with the voice. When they stay flat, the microphone hears nothing. */
export function Waves({ label }: { label: string }) {
  const ref = useRef<HTMLSpanElement>(null), [voice, setVoice] = useState(false); useEffect(() => waves(ref.current!), []); useEffect(() => on('voice.speech', setVoice), []);
  return <p className="hearing"><span ref={ref} aria-hidden="true" /><span role="status">{voice ? 'I hear you' : label}</span></p>;
}

export function Mic({ target, label }: { target: VoiceTarget; label: string }) {
  const { voice, attempt } = useApp(), active = voice.state !== 'off' && voice.target === target, [level, setLevel] = useState(0);
  useEffect(() => { if (!active) { setLevel(0); return; } return on('voice.level', setLevel); }, [active]);
  const manual = target === 'practice' || target === 'lesson';
  return <button type="button" className={`mic ${active ? 'on' : ''}`} style={{ '--level': level } as React.CSSProperties} aria-pressed={active} onClick={() => void attempt(() => (active ? (manual ? call('voice.finishTurn') : call('voice.stop')) : call('voice.start', { target })))}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d={active ? 'M7 7h10v10H7z' : 'M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.9V22h2v-2.6a8 8 0 0 0 7-7.9Z'} /></svg>{active ? (manual ? "I'm finished" : 'Stop') : label}</button>;
}

const strokes = {
  chat: 'M4 5.5h16v11H10l-4.5 3.5v-3.5H4z', practice: 'M12 4 2.5 8.5 12 13l9.5-4.5zM6.5 10.8v4.7c3 2.4 8 2.4 11 0v-4.7', notes: 'M5 4h14v16H5zM8.5 9h7M8.5 12.5h7M8.5 16h4', history: 'M12 4a8 8 0 1 1-7.4 5M4 4.5V9h4.5M12 8v4.5l3 2', progress: 'M5 20v-6M12 20V9M19 20V4', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM14 6.5l3.5 3.5', bin: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5', up: 'M12 19V6M6 11.5 12 5.5l6 6', down: 'M12 5v13M6 12.5l6 6 6-6',
  spark: 'M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8zM19 16v4M17 18h4',
  ear: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5.5A1.5 1.5 0 0 1 4 18.5zM20 14h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5z',
  back: 'M14.5 5 7.5 12l7 7', sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', moon: 'M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', check: 'M4.5 12.5 10 18 19.5 6.5',
  loud: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', silent: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
};
/** A small button with a picture, so that a list stays calm. The words are for screen readers and the tooltip. */
export const Tool = ({ icon, label, title = label, act, disabled, extra }: { icon: keyof typeof strokes; label: string; title?: string; act: () => void; disabled?: boolean; extra?: boolean }) => <button type="button" className={`tool ${extra ? 'extra' : ''}`} aria-label={label} title={title} disabled={disabled} onClick={act}><Icon name={icon} /></button>;
/** Goes one step back. `to` says where, for screen readers and as a tooltip. */
export const Back = ({ to, go }: { to: string; go: () => void }) => <button type="button" className="back" aria-label={`Back to ${to}`} title={`Back to ${to}`} onClick={go}><Icon name="back" /></button>;
/** A line picture beside a word. The word always says the same, so screen readers skip the picture. */
export const Icon = ({ name }: { name: keyof typeof strokes }) => <svg className="icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={strokes[name]} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function Field({ label, hint, children }: { label: string; hint?: string | undefined; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function Switch({ label, hint, on: value, change, disabled }: { label: string; hint?: string; on: boolean; change: (v: boolean) => void; disabled?: boolean }) { return <label className="switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => change(e.target.checked)} /></label>; }
export const Empty = ({ mood, title, children }: { mood: PetMood; title: string; children?: ReactNode }) => <div className="empty"><Otter mood={mood} /><h2>{title}</h2>{children && <p>{children}</p>}</div>;
