/** The panel window: navigation, first-run welcome and shared state. */
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { PetMood, Settings as S, VoiceState, VoiceTarget } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { AppContext, Field, Icon, Otter, Switch, useApp, type Page, type SettingsPart } from './parts.tsx';
import { Chat } from './Chat.tsx';
import { Practice } from './Practice.tsx';
import { Notes } from './Notes.tsx';
import { Progress } from './Progress.tsx';
import { History } from './History.tsx';
import { About } from './Care.tsx';
import { LocalChoice, OnlineChoice, Settings } from './Settings.tsx';

const pages: Record<Page, [string, (p: { part: SettingsPart }) => ReactNode]> = { chat: ['Chat', Chat], practice: ['Practice', Practice], notes: ['Notes', Notes], history: ['History', History], progress: ['Progress', Progress], settings: ['Settings', Settings] };
const moodFor: Record<VoiceState, PetMood> = { off: 'idle', listening: 'listen', thinking: 'think', speaking: 'talk' };

function Welcome() {
  const { settings, update, attempt } = useApp(), [where, setWhere] = useState<'local' | 'online'>('local'), [name, setName] = useState(settings.name), [ready, setReady] = useState(false), [petName, setPetName] = useState(settings.petName), [login, setLogin] = useState(settings.startAtLogin);
  useEffect(() => { void call('engine.status').then((s) => setReady(s.ok)); }, [settings]);
  return <main className="welcome"><Otter mood="happy" size={4} /><h1>Hi, I'm {petName.trim() || 'your otter'}!</h1><p className="lead">I live on your desktop. Talk to me about anything, practise your English, and I'll remember your reminders.</p>
    <div className="names"><Field label="What will you call me?"><input value={petName} onChange={(e) => setPetName(e.target.value)} maxLength={24} autoFocus /></Field><Field label="What should I call you?"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Optional" /></Field></div>
    <fieldset><legend>Where should I think?</legend><div className="tabs" role="tablist"><button type="button" role="tab" aria-selected={where === 'local'} onClick={() => setWhere('local')}>On this laptop</button><button type="button" role="tab" aria-selected={where === 'online'} onClick={() => setWhere('online')}>Online</button></div>{where === 'local' ? <><p className="note">Private, free, and works without internet.{ready && settings.mode === 'local' ? ' I found a model you already have, so you can start now.' : ' Pick one to download, or start now and add it later.'}</p><LocalChoice /></> : <OnlineChoice />}</fieldset>
    <Switch label="Come back by myself when the computer starts" on={login} change={setLogin} />
    <details><summary>Tell me about yourself (optional)</summary><p className="note">I can use this for practice topics that fit your life. You can also do it later in Settings.</p><About /></details>
    <button type="button" className="main big" onClick={() => void attempt(() => update({ petName: petName.trim() || 'Quibbit', name: name.trim(), startAtLogin: login, onboarded: true }))}>Start talking</button><p className="note">Tap me on your desktop to talk or type. Drag me anywhere, or right-click for the menu.</p></main>;
}

function App() {
  const [settings, setSettings] = useState<S>(), [page, setPage] = useState<Page>('chat'), [part, setPart] = useState<SettingsPart>('otter'), [voice, setVoice] = useState<{ state: VoiceState; target: VoiceTarget }>({ state: 'off', target: 'chat' }), [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null); const timer = useRef<ReturnType<typeof setTimeout>>(undefined), [broken, setBroken] = useState(false);
  const tell = useCallback((text: string, undo = false) => { clearTimeout(timer.current); setToast({ text, undo }); timer.current = setTimeout(() => setToast(null), 4000 + text.length * 50); }, []);
  const attempt = useCallback(async (work: () => Promise<unknown>) => { try { await work(); return true; } catch (e) { tell((e as Error).message); return false; } }, [tell]);
  useEffect(() => { call('settings.get').then(setSettings, () => setBroken(true)); void call('voice.state').then(setVoice); const offs = [on('settings', setSettings), on('panel.page', setPage), on('voice.state', setVoice), on('voice.problem', (t) => tell(t))]; 
    // Whatever a page forgot to handle is still told to the person.
    const missed = (e: PromiseRejectionEvent) => { e.preventDefault(); tell(e.reason instanceof Error ? e.reason.message : 'Something went wrong. Please try again.'); }; addEventListener('unhandledrejection', missed);
    return () => { offs.forEach((o) => o()); removeEventListener('unhandledrejection', missed); }; }, [tell]);
  const value = useMemo(() => settings && { settings, voice, tell, attempt, go: (p: Page, to: SettingsPart = 'otter') => { setPart(to); setPage(p); }, update: async (s: Partial<S>) => { await attempt(async () => setSettings(await call('settings.update', s))); } }, [settings, voice, tell, attempt]);
  if (broken) throw new Error('No settings'); if (!value) return null; const View = pages[page][1];
  return <AppContext.Provider value={value}>{!value.settings.onboarded ? <Welcome /> : <div className="frame"><nav aria-label="Pages"><div className="brand"><Otter mood={moodFor[voice.state]} size={2} /><span>{value.settings.petName}</span></div>{(Object.keys(pages) as Page[]).map((p) => <button type="button" key={p} aria-current={page === p ? 'page' : undefined} onClick={() => { setPart('otter'); setPage(p); }}><Icon name={p} /><span>{pages[p][0]}</span></button>)}{voice.state !== 'off' && <p className="live"><i />Microphone on</p>}</nav><main key={page}><View part={part} /></main></div>}
    <div className="toast" role="status">{toast && <p>{toast.text}{toast.undo && <button type="button" onClick={() => { setToast(null); void attempt(() => call('undo')); }}>Undo</button>}<button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>×</button></p>}</div></AppContext.Provider>;
}

/** One broken screen must not leave an empty window. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> { override state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } override render() { return this.state.failed ? <main className="welcome"><Otter mood="confused" size={4} /><h1>This window got stuck</h1><p>Your data is safe.</p><button type="button" className="main" onClick={() => location.reload()}>Reload</button></main> : this.props.children; } }
createRoot(document.querySelector('#root')!).render(<Safe><App /></Safe>);
