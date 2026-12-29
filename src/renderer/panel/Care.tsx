/** Looking after the user: today's water and breaks, their reminders, and what they choose to share about themselves. */
import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { Field, Icon, Switch, useApp, useData } from './parts.tsx';

/** The same timer as the otter's Focus button. */
function FocusRow() {
  const { attempt, settings } = useApp(), [now, reload] = useData('focus.get', undefined, ['history']), [, tick] = useState(0), left = now?.until ? Math.max(1, Math.ceil((now.until - Date.now()) / 60_000)) : 0;
  useEffect(() => { const off = on('focus.state', reload), t = setInterval(() => tick((n) => n + 1), 15_000); return () => { off(); clearInterval(t); }; }, [reload]); if (!now) return null;
  return <div className="row focus">{now.until ? <><span>{now.quiet ? 'Quiet time' : 'Focus time'}{now.on && ` for ${now.on}`}: {left} {left === 1 ? 'minute' : 'minutes'} left</span><button type="button" onClick={() => void attempt(() => call('focus.stop'))}>Stop</button></> : <button type="button" onClick={() => void attempt(() => call('focus.start', { minutes: settings.focusMinutes }))}>Focus for {settings.focusMinutes} minutes</button>}{now.today > 0 && <span className="note">{now.today} minutes of focus today</span>}</div>;
}
export function Today() {
  const { attempt, go } = useApp(), [t] = useData('care.today', undefined, ['care']), [todos] = useData('todos.list', undefined, ['todos']), [reminders] = useData('reminders.list', undefined, ['reminders']), open = todos?.filter((x) => !x.done) ?? [], end = new Date().setHours(24, 0, 0, 0), next = reminders?.filter((r) => r.dueAt < end).sort((a, b) => a.dueAt - b.dueAt) ?? [], act = (what: 'water' | 'move' | 'lunch' | 'calm') => () => void attempt(() => call('care.act', { what })); if (!t) return null;
  return <section className="care"><header className="bar"><h2>Today, {new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button type="button" onClick={() => go('notes')}>Open my list</button></header>
    {(next.length > 0 || open.length > 0) ? <ul className="agenda">{next.slice(0, 3).map((r) => <li key={`r${r.id}`}><time>{r.state === 'due' ? 'Now' : new Date(r.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>{r.message}</li>)}{open.slice(0, 4).map((x) => <li key={`t${x.id}`}><label><input type="checkbox" checked={false} onChange={() => void attempt(() => call('todos.toggle', { id: x.id }))} />{x.text}</label></li>)}{next.length + open.length > Math.min(3, next.length) + Math.min(4, open.length) && <li className="note">And {next.length + open.length - Math.min(3, next.length) - Math.min(4, open.length)} more</li>}</ul> : <p className="note">Nothing planned. Say “help me plan my day” in the chat.</p>}
    <p className="facts"><span>{t.water} of {t.goal} glasses of water</span>, <span>{t.breaks} {t.breaks === 1 ? 'break' : 'breaks'}</span>{t.sitting > 1 && <>, <span>{t.sitting} minutes since you last moved</span></>}</p>
    <FocusRow />
    <div className="row"><button type="button" onClick={act('water')}>I drank water</button><button type="button" onClick={act('move')}>I moved around</button><button type="button" onClick={act('lunch')}>I had lunch</button><button type="button" onClick={act('calm')}>Breathe with me</button></div></section>;
}

const every = (n: number) => (n === 0 ? 'Off' : n % 60 ? `Every ${n} minutes` : n === 60 ? 'Every hour' : `Every ${n / 60} hours`);
function Interval({ label, hint, value, choices, change }: { label: string; hint?: string; value: number; choices: number[]; change: (n: number) => void }) {
  return <Field label={label} hint={hint}><select value={value} onChange={(e) => change(+e.target.value)}>{[...new Set([0, ...choices, value])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{every(n)}</option>)}</select></Field>;
}
export function CareSettings() {
  const { settings: s, update } = useApp(), set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => void update({ [k]: v } as Partial<Settings>);
  return <section><h2>Taking care of you</h2><p className="note">Time counts only while you use the computer. I see how long your keyboard and mouse are still, never what you type or open.</p>
    <div className="row"><Interval label="Drink water" value={s.water} choices={[30, 45, 60, 90, 120]} change={set('water')} /><Field label="Glasses a day"><input type="number" min={1} max={20} defaultValue={s.waterGoal} key={s.waterGoal} onBlur={(e) => { const n = Math.round(+e.target.value); if (n >= 1 && n <= 20 && n !== s.waterGoal) set('waterGoal')(n); else e.target.value = String(s.waterGoal); }} /></Field></div>
    <div className="row"><Interval label="Get up and move" value={s.move} choices={[30, 45, 60, 90]} change={set('move')} /><Interval label="Rest your eyes" value={s.eyes} choices={[20, 30, 40]} change={set('eyes')} /></div>
    <div className="row"><Interval label="Check my posture" value={s.posture} choices={[45, 60, 90, 120]} change={set('posture')} /><Interval label="Stretch my hands" value={s.hands} choices={[45, 60, 90, 120]} change={set('hands')} /></div>
    <div className="row"><Interval label="Go outside for a walk" value={s.walk} choices={[120, 180, 240]} change={set('walk')} /><Field label="Lunch, once a day"><select value={s.lunch} onChange={(e) => set('lunch')(+e.target.value)}><option value={0}>Off</option>{[11, 12, 13, 14, 15].map((h) => <option key={h} value={h}>Around {new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' })}</option>)}</select></Field></div>
    <Field label="Get ready before a reminder" hint="It also rings at the exact time"><select value={s.headsUp} onChange={(e) => set('headsUp')(+e.target.value as Settings['headsUp'])}><option value={0}>Off</option>{[5, 10, 15, 30].map((n) => <option key={n} value={n}>{n} minutes before</option>)}</select></Field>
    <Field label="Focus button" hint="How long one focus time is. I stay quiet until it ends."><select value={s.focusMinutes} onChange={(e) => set('focusMinutes')(+e.target.value)}>{[...new Set([10, 15, 20, 25, 30, 45, 60, 90, s.focusMinutes])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></Field>
    <Switch label="Remind me to rest when it is late" hint="Once a night, after 11 PM" on={s.lateNudge} change={set('lateNudge')} /></section>;
}

/** Copy a prompt, ask any AI tool that knows you, paste the answer. Everything is optional and can be edited. */
export function About() {
  const { attempt, tell } = useApp(), [about, reload] = useData('about.get', undefined, ['memory']), [text, setText] = useState<string | null>(null), [seen, setSeen] = useState(false), [copied, setCopied] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined); if (!about) return null;
  const saved = about.fields.map((f) => `${f.label}: ${f.value}`).join('\n'), value = text ?? saved;
  const save = (t: string) => void attempt(async () => { const r = await call('about.save', { text: t }); setText(null); reload(); tell(t.trim() ? `Saved ${r.found} ${r.found === 1 ? 'thing' : 'things'} about you.${r.removed ? ` I left out ${r.removed} that looked private or unsafe.` : ''}` : 'Removed.'); });
  return <div className="about"><ol className="how"><li><button type="button" className={`main copy ${copied ? 'did' : ''}`} onClick={() => void attempt(async () => { await call('about.copyPrompt'); setCopied(true); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 2500); tell('Copied. Paste it into ChatGPT, Gemini, Claude or any AI tool you use.'); })}><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied' : 'Copy the prompt'}</button> <button type="button" className="link" aria-expanded={seen} onClick={() => setSeen(!seen)}>{seen ? 'Hide it' : 'Read it first'}</button></li><li>Paste it into the AI tool you use, such as ChatGPT. If it knows you, it writes your profile at once. If not, it asks you a few questions first.</li><li>Copy the finished profile and paste it here.</li></ol>{seen && <pre tabIndex={0}>{about.prompt}</pre>}
    <Field label="About you"><textarea rows={saved || text ? 9 : 4} maxLength={20000} value={value} placeholder={'Work: …\nGoals: …\nInterests: …'} onChange={(e) => setText(e.target.value)} /></Field>
    <div className="row"><button type="button" className="main" disabled={text === null || text === saved || (!text.trim() && !saved)} onClick={() => save(value)}>Save</button>{saved && <button type="button" onClick={() => save('')}>Remove all</button>}</div></div>;
}
