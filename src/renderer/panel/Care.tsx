/** Looking after the user: today's water and breaks, their reminders, and what they choose to share about themselves. */
import { useState } from 'react';
import type { Settings } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { Field, Switch, useApp, useData } from './parts.tsx';

export function Today() {
  const { attempt } = useApp(), [t] = useData('care.today', undefined, ['care']), act = (what: 'water' | 'move' | 'calm') => () => void attempt(() => call('care.act', { what })); if (!t) return null;
  return <section className="care"><h2>Taking care of you today</h2><p className="facts"><span>{t.water} of {t.goal} glasses of water</span>, <span>{t.breaks} {t.breaks === 1 ? 'break' : 'breaks'}</span>{t.sitting > 1 && <>, <span>{t.sitting} minutes since you last moved</span></>}</p>
    <div className="row"><button type="button" onClick={act('water')}>I drank water</button><button type="button" onClick={act('move')}>I moved around</button><button type="button" onClick={act('calm')}>Breathe with me</button></div></section>;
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
    <Switch label="Remind me to rest when it is late" hint="Once a night, after 11 PM" on={s.lateNudge} change={set('lateNudge')} /></section>;
}

/** Copy a prompt, ask any AI tool that knows you, paste the answer. Everything is optional and can be edited. */
export function About() {
  const { attempt, tell } = useApp(), [about, reload] = useData('about.get', undefined, ['memory']), [text, setText] = useState<string | null>(null), [seen, setSeen] = useState(false); if (!about) return null;
  const saved = about.fields.map((f) => `${f.label}: ${f.value}`).join('\n'), value = text ?? saved;
  const save = (t: string) => void attempt(async () => { const r = await call('about.save', { text: t }); setText(null); reload(); tell(t.trim() ? `Saved ${r.found} ${r.found === 1 ? 'thing' : 'things'} about you.${r.removed ? ` I left out ${r.removed} that looked private or unsafe.` : ''}` : 'Removed.'); });
  return <div className="about"><ol className="how"><li><button type="button" onClick={() => void attempt(async () => { await call('about.copyPrompt'); tell('Copied. Paste it into ChatGPT, Gemini, Claude or any AI tool you use.'); })}>Copy the prompt</button> <button type="button" className="link" aria-expanded={seen} onClick={() => setSeen(!seen)}>{seen ? 'Hide it' : 'Read it first'}</button></li><li>Paste it into the AI tool you use, such as ChatGPT. If it knows you, it writes your profile at once. If not, it asks you a few questions first.</li><li>Copy the finished profile and paste it here.</li></ol>{seen && <pre tabIndex={0}>{about.prompt}</pre>}
    <Field label="About you"><textarea rows={saved || text ? 9 : 4} maxLength={20000} value={value} placeholder={'Work: …\nGoals: …\nInterests: …'} onChange={(e) => setText(e.target.value)} /></Field>
    <div className="row"><button type="button" className="main" disabled={text === null || text === saved || (!text.trim() && !saved)} onClick={() => save(value)}>Save</button>{saved && <button type="button" onClick={() => save('')}>Remove all</button>}</div></div>;
}
