/** Talking and typing with Quibbit. */
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, EngineStatus, Room } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { Empty, Field, Icon, Mic, useApp, Waves } from './parts.tsx';

const rooms: Record<Room, { name: string; title: string; text: string; starters: string[]; hint: string }> = {
  general: { name: 'General', title: '! What\'s on your mind?', text: 'Questions, reminders, lists, or just a chat. Say it in your own words.', hint: 'Type a message', starters: ['Ask me a question', 'Remind me at 6 PM to call home', 'Turn on no sleep for 2 hours', 'Teach me a new word', 'What tricks can you do?'] },
  practice: { name: 'Practice', title: ', let’s practise!', text: 'I ask, you answer. I tell you one thing to improve, then we go on.', hint: 'Answer in your own words', starters: ['Help me prepare for an interview', 'Start practice mode', 'Make a plan to learn about public speaking'] },
  talk: { name: 'Conversation', title: ', I’m listening.', text: 'Tell me whatever is on your mind, happy or heavy. I don’t correct you here, and it stays apart from everything else.', hint: 'What’s on your mind?', starters: ['Can we just talk?', 'I had a long day', 'Something good happened today'] },
};
const stateText = { off: '', listening: "I'm listening. Take your time.", thinking: 'Thinking…', speaking: 'Speaking. You can interrupt me.' };

export function Chat() {
  const { settings: { room } } = useApp(), here = useRef(room), [moved, setMoved] = useState<Room | null>(null), [engineNote, setEngineNote] = useState(true), look = rooms[room];
  const { voice, attempt, go, settings, update, tell } = useApp(), [messages, setMessages] = useState<ChatMessage[]>([]), [partial, setPartial] = useState(''), [busy, setBusy] = useState(false), [text, setText] = useState(''), [engine, setEngine] = useState<EngineStatus>(), [improving, setImproving] = useState(0); const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { void call('chat.shown', { on: true }); return () => void call('chat.shown', { on: false }); }, []);
  const along = voice.state !== 'off' && voice.target === 'along', [words, setWords] = useState<string[]>([]); useEffect(() => { if (!along) return; setWords([]); return on('voice.heard', (h) => { if (h.target === 'along') setWords((w) => [...w.slice(-3), h.text]); }); }, [along]);
  // Called up with the keyboard, it is ready to type in at once.
  useEffect(() => { const ready = () => { if (!document.activeElement?.matches('input, textarea, select')) box.current?.focus(); }; ready(); addEventListener('focus', ready); return () => removeEventListener('focus', ready); }, []);
  useEffect(() => {
    // A message that arrives while the list is being fetched must not be lost, so then it is fetched again.
    if (here.current !== room) setMoved((m) => (m === room ? null : room)); here.current = room; setMessages([]); let news = 0; const load = (): void => { const before = news; void call('chat.history').then((list) => (news === before ? setMessages(list) : load())); }; load(); void call('engine.status').then(setEngine);
    const offs = [on('chat.message', (m) => { if (m.role === 'assistant') void call('engine.status').then(setEngine); if ((m.room ?? 'general') !== here.current) return; news++; setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])); if (m.role === 'assistant') setPartial(''); else setBusy(true); }), on('chat.partial', (p) => setPartial(p.text)), on('chat.idle', () => { setBusy(false); setPartial(''); }), on('settings', () => void call('engine.status').then(setEngine)), on('data.changed', (k) => { if (k === 'chat') load(); })];
    return () => offs.forEach((off) => off());
  }, [room]);
  const open = (to: Room) => { if (to === room) return; setMoved(to); void update({ room: to }); };
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, partial, busy]);
  const send = (value: string) => { const t = value.trim(); if (!t) return; setText(''); setBusy(true); void attempt(() => call('chat.send', { text: t })).then((ok) => { if (!ok) { setBusy(false); /* Nothing typed is ever lost. */ setText((now) => now || t); } }); box.current?.focus(); };
  const undo = () => void attempt(async () => { tell((await call('undo')) ?? 'There is nothing to undo.'); });
  const lastId = messages.at(-1)?.id, lastAsk = messages.findLast((m) => m.role === 'user')?.text;

  return <section className="chat">
    <header className="bar"><h1>Chat</h1><span className={`engine ${engine?.ok ? '' : 'bad'}`} title={engine?.problem || engine?.label}>{engine ? (engine.ok ? (engine.provider === 'online' ? 'Online' : '') : 'AI not ready') : ''}</span>
      <button type="button" className={`quiet ${settings.aiFirst ? 'lit' : ''}`} aria-pressed={settings.aiFirst} title={settings.aiFirst ? 'The AI answers every open question. Tap to use it only when needed.' : 'I answer by myself, and use the AI only when needed. Tap to use it for every open question.'} onClick={() => void update({ aiFirst: !settings.aiFirst })}><Icon name="spark" />{settings.aiFirst ? 'AI on' : 'AI off'}</button>
      <button type="button" className="quiet" aria-pressed={settings.speakReplies} onClick={() => void update({ speakReplies: !settings.speakReplies })}><Icon name={settings.speakReplies ? 'loud' : 'silent'} />{settings.speakReplies ? 'Voice on' : 'Voice off'}</button>
      <button type="button" className="quiet" aria-pressed={along} title="Hears the computer and the room together, and writes it down" onClick={() => void attempt(() => (along ? call('voice.stop') : call('voice.start', { target: 'along' })))}><Icon name="ear" />{along ? 'Stop listening' : 'Listen along'}</button>
      {messages.length > 0 && <button type="button" className="quiet" onClick={() => void attempt(() => call('chat.clear'))}>Clear chat</button>}</header>
    <div className="rooms"><div className="tabs" role="tablist" aria-label="Kind of chat">{(Object.keys(rooms) as Room[]).map((r) => <button type="button" role="tab" key={r} aria-selected={r === room} onClick={() => open(r)}>{rooms[r].name}</button>)}</div>
      {moved === room && room !== 'general' && settings.autoRoom && messages.length > 0 && messages.length < 4 ? <p className="note">We moved to {look.name}. <button type="button" className="link" onClick={() => open('general')}>Back to General</button></p> : null}
      {engine && (!engine.ok || engine.trouble) && engineNote && <p className="warn" role="status"><span><b>{engine.ok ? 'The AI does not answer.' : 'The AI is not ready.'}</b> {engine.problem ?? engine.trouble} Until then I answer in a simple way, and everything else works as always.</span><button type="button" onClick={() => go('settings', 'ai')}>Set it up</button><button type="button" className="link" onClick={() => setEngineNote(false)}>Hide</button></p>}</div>
    <div className={`talk ${room}`} role="log" aria-live="polite">
      {!messages.length && <Empty mood="happy" title={`Hi${settings.name ? `${room === 'general' ? ',' : ''} ${settings.name}` : ''}${look.title}`}>{look.text}</Empty>}
      {!messages.length && <div className="starters">{look.starters.map((s) => <button type="button" key={s} onClick={() => send(s)}>{s}</button>)}</div>}
      {!messages.length && <p className="new"><button type="button" className="link" onClick={() => go('settings', 'guide')}>New here? See how to use me</button></p>}
      {messages.map((m) => <div key={m.id} className={`line ${m.role}`}><p>{m.text}</p>
        {m.card && m.card.type !== 'problem' && m.card.type !== 'choice' && m.card.type !== 'practice' && m.card.type !== 'report' && m.id === lastId && <div className="after"><button type="button" onClick={undo}>Undo</button><button type="button" onClick={() => go('notes')}>View</button></div>}
        {m.role === 'assistant' && !m.card && m.id === lastId && !busy && lastAsk && lastAsk.length <= 200 && (improving === m.id
          ? <form className="edit better" onSubmit={(e) => { e.preventDefault(); const does = String(new FormData(e.currentTarget).get('does')); void attempt(() => call('growth.teach', { say: lastAsk, kind: 'say', does })).then((ok) => { if (ok) { setImproving(0); tell('Learned! I’ll say that next time.'); } }); }}><Field label={`Next time I say “${lastAsk.length > 60 ? `${lastAsk.slice(0, 60)}…` : lastAsk}”, answer`}><textarea name="does" required rows={3} maxLength={2000} defaultValue={m.text} autoFocus /></Field><div className="row"><button className="main">Teach me</button><button type="button" onClick={() => { setImproving(0); void update({ replyLength: 'short' }).then(() => tell('Okay, shorter answers from now on.')); }}>Just shorter, please</button><button type="button" onClick={() => setImproving(0)}>Cancel</button></div></form>
          : room === 'talk' ? null : <div className="after"><button type="button" className="link" onClick={() => setImproving(m.id)}>Improve this answer</button></div>)}
        {m.card?.type === 'choice' && m.id === lastId && m.card.options?.length ? <div className="after">{m.card.options.map((o) => <button type="button" key={o} onClick={() => send(o)}>{o}</button>)}</div> : null}
        {m.card?.type === 'report' && m.id === lastId && <div className="after"><button type="button" onClick={() => go('progress')}>See the full report</button></div>}
        {m.card?.type === 'practice' && m.id === lastId && <div className="after"><button type="button" onClick={() => go('practice')}>Open the brief</button></div>}
        {m.card?.type === 'problem' && m.id === lastId && <div className="after">{m.card.action === 'settings' ? <button type="button" onClick={() => go('settings', 'ai')}>Open Settings</button> : lastAsk && <button type="button" onClick={() => send(lastAsk)}>Try again</button>}</div>}
      </div>)}
      {partial && <div className="line assistant"><p>{partial}</p></div>}{busy && !partial && <div className="line assistant"><p className="dots" aria-label="Thinking"><i /><i /><i /></p></div>}<div ref={end} />
    </div>
    <form className="compose" onSubmit={(e) => { e.preventDefault(); send(text); }}>
      {voice.state !== 'off' && voice.target === 'chat' && (voice.state === 'listening' ? <Waves label={stateText.listening} /> : <p className="hearing">{stateText[voice.state]}</p>)}
      {along && <div className="along" role="log" aria-label="What I hear">{voice.state === 'thinking' ? <p className="hearing">Putting it together…</p> : <Waves label="Listening along: the computer and the room" />}{words.map((w, i) => <p key={i}>{w}</p>)}</div>}
      <textarea ref={box} rows={1} value={text} placeholder={look.hint} aria-label="Message" maxLength={20000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
      {busy && !text.trim() ? <button type="button" onClick={() => void call('chat.stop')}>Stop</button> : <button type="submit" className="main" disabled={!text.trim()}>Send</button>}<Mic target="chat" label="Talk" />
    </form>
  </section>;
}
