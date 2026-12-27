/** Talking and typing with Quibbit. */
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, EngineStatus } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { Empty, Icon, Mic, useApp } from './parts.tsx';

const starters = ['Ask me a question', 'Help me prepare for an interview', 'Teach me a new word', 'Remind me at 6 PM to call home'];
const stateText = { off: '', listening: "I'm listening. Take your time.", thinking: 'Thinking…', speaking: 'Speaking. You can interrupt me.' };

export function Chat() {
  const { voice, attempt, go, settings, update, tell } = useApp(), [messages, setMessages] = useState<ChatMessage[]>([]), [partial, setPartial] = useState(''), [busy, setBusy] = useState(false), [text, setText] = useState(''), [engine, setEngine] = useState<EngineStatus>(); const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);
  // Called up with the keyboard, it is ready to type in at once.
  useEffect(() => { const ready = () => { if (!document.activeElement?.matches('input, textarea, select')) box.current?.focus(); }; ready(); addEventListener('focus', ready); return () => removeEventListener('focus', ready); }, []);
  useEffect(() => {
    // A message that arrives while the list is being fetched must not be lost, so then it is fetched again.
    let news = 0; const load = (): void => { const before = news; void call('chat.history').then((list) => (news === before ? setMessages(list) : load())); }; load(); void call('engine.status').then(setEngine);
    const offs = [on('chat.message', (m) => { news++; setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])); if (m.role === 'assistant') setPartial(''); else setBusy(true); }), on('chat.partial', (p) => setPartial(p.text)), on('chat.idle', () => { setBusy(false); setPartial(''); }), on('settings', () => void call('engine.status').then(setEngine)), on('data.changed', (k) => { if (k === 'chat') load(); })];
    return () => offs.forEach((off) => off());
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, partial, busy]);
  const send = (value: string) => { const t = value.trim(); if (!t) return; setText(''); setBusy(true); void attempt(() => call('chat.send', { text: t })).then((ok) => { if (!ok) { setBusy(false); /* Nothing typed is ever lost. */ setText((now) => now || t); } }); box.current?.focus(); };
  const undo = () => void attempt(async () => { tell((await call('undo')) ?? 'There is nothing to undo.'); });
  const lastId = messages.at(-1)?.id, lastAsk = messages.findLast((m) => m.role === 'user')?.text;

  return <section className="chat">
    <header className="bar"><h1>Chat</h1><span className={`engine ${engine?.ok ? '' : 'bad'}`} title={engine?.problem || engine?.label}>{engine ? (engine.ok ? (engine.provider === 'online' ? 'Online' : 'Private, on this laptop') : 'AI not ready') : ''}</span>
      <button type="button" className="quiet" aria-pressed={settings.speakReplies} onClick={() => void update({ speakReplies: !settings.speakReplies })}><Icon name={settings.speakReplies ? 'loud' : 'silent'} />{settings.speakReplies ? 'Voice on' : 'Voice off'}</button>
      {messages.length > 0 && <button type="button" className="quiet" onClick={() => void attempt(() => call('chat.clear'))}>Clear chat</button>}</header>
    <div className="talk" role="log" aria-live="polite">
      {!messages.length && <Empty mood="happy" title={`Hi${settings.name ? `, ${settings.name}` : ''}! What's on your mind?`}>Say it in your own words. Mistakes are welcome, I help you polish them.</Empty>}
      {!messages.length && <div className="starters">{starters.map((s) => <button type="button" key={s} onClick={() => send(s)}>{s}</button>)}</div>}
      {messages.map((m) => <div key={m.id} className={`line ${m.role}`}><p>{m.text}</p>
        {m.card && m.card.type !== 'problem' && m.card.type !== 'choice' && m.card.type !== 'practice' && m.card.type !== 'report' && m.id === lastId && <div className="after"><button type="button" onClick={undo}>Undo</button><button type="button" onClick={() => go('notes')}>View</button></div>}
        {m.card?.type === 'choice' && m.id === lastId && m.card.options?.length ? <div className="after">{m.card.options.map((o) => <button type="button" key={o} onClick={() => send(o)}>{o}</button>)}</div> : null}
        {m.card?.type === 'report' && m.id === lastId && <div className="after"><button type="button" onClick={() => go('progress')}>See the full report</button></div>}
        {m.card?.type === 'practice' && m.id === lastId && <div className="after"><button type="button" onClick={() => go('practice')}>Open the brief</button></div>}
        {m.card?.type === 'problem' && m.id === lastId && <div className="after">{m.card.action === 'settings' ? <button type="button" onClick={() => go('settings', 'ai')}>Open Settings</button> : lastAsk && <button type="button" onClick={() => send(lastAsk)}>Try again</button>}</div>}
      </div>)}
      {partial && <div className="line assistant"><p>{partial}</p></div>}{busy && !partial && <div className="line assistant"><p className="dots" aria-label="Thinking"><i /><i /><i /></p></div>}<div ref={end} />
    </div>
    <form className="compose" onSubmit={(e) => { e.preventDefault(); send(text); }}>
      {voice.state !== 'off' && voice.target === 'chat' && <p className="hearing">{stateText[voice.state]}</p>}
      <textarea ref={box} rows={1} value={text} placeholder="Type a message" aria-label="Message" maxLength={20000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
      {busy && !text.trim() ? <button type="button" onClick={() => void call('chat.stop')}>Stop</button> : <button type="submit" className="main" disabled={!text.trim()}>Send</button>}<Mic target="chat" label="Talk" />
    </form>
  </section>;
}
