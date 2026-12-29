/** What has improved and what to work on. */
import { useState } from 'react';
import type { ReportPeriod } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { Empty, useApp, useData } from './parts.tsx';
import { Today } from './Care.tsx';
import { GrowingSection } from './Growing.tsx';
import { InsightsSection } from './Insights.tsx';
import { Reviews } from './Learned.tsx';
import { skills } from './Practice.tsx';

const periods: Record<ReportPeriod, string> = { day: 'Today', week: 'This week', month: 'This month' }, change = { up: 'more than before', down: 'less than before', same: 'same as before' };
/** What really happened, counted from the person's own data. */
function Report() {
  const { attempt, tell } = useApp(), [period, setPeriod] = useState<ReportPeriod>('week'), [r] = useData('report.get', { period }, ['progress', 'todos', 'reminders', 'care', 'history', 'chat']);
  return <section className="report"><div className="bar"><h2>Your report</h2><div className="tabs" role="group" aria-label="Report for">{(Object.keys(periods) as ReportPeriod[]).map((p) => <button type="button" key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{periods[p]}</button>)}</div></div>
    {r && <><p>{r.say}</p>{r.facts.length > 0 && <dl>{r.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.text}{f.was && <small className={f.was}>{change[f.was]}</small>}</dd></div>)}</dl>}
      {r.good.length > 0 && <><h3>Good things you noticed</h3><ul className="good">{r.good.map((g, i) => <li key={i}>{g}</li>)}</ul></>}
      <div className="row"><button type="button" onClick={() => void attempt(async () => { const f = await call('report.download', { period }); if (f) tell(`Saved to ${f}`); })}>Download report</button></div></>}</section>;
}

export function Progress() {
  const { attempt, go, tell } = useApp(), [p] = useData('progress.get', undefined, ['progress']);
  if (!p) return null;
  return <section className="page"><h1>Progress</h1><p className="lead">{p.weekly}</p>
    {!p.sessions ? <Empty mood="encourage" title="Your first practice will show up here"><button type="button" className="main" onClick={() => go('practice')}>Start practising</button></Empty> : <p className="facts">{p.sessions} {p.sessions === 1 ? 'topic' : 'topics'} practised, {p.minutes} {p.minutes === 1 ? 'minute' : 'minutes'} spoken</p>}
    <Today />
    <GrowingSection />
    <InsightsSection />
    <Report />
    <section><h2>Your levels</h2><p className="note">{p.suggestion.reason}</p><ul className="levels">{p.skills.map((s) => <li key={s.skill}><span>{skills[s.skill]}</span><span className="steps" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= s.level ? 'on' : ''} />)}</span><select value={s.level} aria-label={`${skills[s.skill]} level`} onChange={(e) => void attempt(() => call('progress.setLevel', { skill: s.skill, level: +e.target.value }))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Level {n}</option>)}</select></li>)}</ul></section>
    {p.mistakes.length > 0 && <section><h2>Mistakes that come up most</h2><ul className="fixlist">{p.mistakes.map((m) => <li key={m.better}><p><del>{m.said}</del> <ins>{m.better}</ins></p><small>{m.count === 1 ? 'Once' : `${m.count} times`}</small><button type="button" aria-label={`Remove: ${m.better}`} onClick={() => void attempt(() => call('progress.dismiss', { better: m.better })).then((ok) => { if (ok) tell('Removed from your mistakes.'); })}>Remove</button></li>)}</ul></section>}
    {p.before && p.after && <section><h2>Then and now</h2><div className="two"><div><h3>Your first answer</h3><blockquote>{p.before}</blockquote></div><div><h3>Your latest answer</h3><blockquote>{p.after}</blockquote></div></div></section>}
    <Reviews />
    <p className="note">Looking for what I know about you? <button type="button" className="link" onClick={() => go('settings', 'you')}>See it in Settings</button></p></section>;
}
