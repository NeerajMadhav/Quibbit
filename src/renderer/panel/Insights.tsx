/** What the person's own data says: good at, holding back, next step. Every line shows the number behind it, see features/insight. */
import { useState } from 'react';
import type { Insight } from '../../shared/types.ts';
import { useData } from './parts.tsx';

const spans = { 7: '7 days', 30: '30 days', 90: '90 days' } as const, GROUPS = [['strengths', 'What you are good at', 'Nothing stands out yet. That comes with a few more days.'], ['improve', 'What holds you back', 'Nothing I can see. Nice!'], ['next', 'What to do next', '']] as const;
const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

export function InsightsSection() {
  const [days, setDays] = useState<7 | 30 | 90>(30), [i] = useData('insights.get', { days }, ['progress', 'todos', 'reminders', 'care', 'history', 'chat']); if (!i) return null;
  const total = (d: (typeof i.daily)[number]) => d.chat + d.practice + d.care + d.done, top = Math.max(1, ...i.daily.map(total));
  const say = (d: (typeof i.daily)[number]) => `${new Date(d.day).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}: ${total(d) ? [d.chat && count(d.chat, 'message', 'messages'), d.practice && `${d.practice} practised`, d.done && `${d.done} finished`, d.care && count(d.care, 'glass or break', 'glasses and breaks')].filter(Boolean).join(', ') : 'nothing'}`;
  return <section className="insights"><div className="bar"><h2>Insights about you</h2><div className="tabs" role="group" aria-label="Insights for">{([7, 30, 90] as const).map((d) => <button type="button" key={d} aria-pressed={d === days} onClick={() => setDays(d)}>{spans[d]}</button>)}</div></div>
    <p>{i.say}</p>
    <dl className="tiles">{i.tiles.map((t) => <div key={t.label}><dt>{t.label}</dt><dd>{t.text}{t.note && <small>{t.note}</small>}</dd></div>)}</dl>
    {i.enough && <div className="three">{GROUPS.map(([key, title, none]) => <div key={key} className={key}><h3>{title}</h3>{i[key].length ? <ul>{i[key].map((x: Insight) => <li key={x.title}><b>{x.title}</b><small>{x.detail}</small></li>)}</ul> : <p className="note">{none}</p>}</div>)}</div>}
    <figure className="days"><figcaption>What you did each day{days === 90 ? ', last 30 days' : ''}</figcaption><ul>{i.daily.map((d) => <li key={d.day} tabIndex={0} aria-label={say(d)}><i style={{ height: `${(total(d) / top) * 100}%` }} /><span aria-hidden="true">{say(d)}</span></li>)}</ul></figure></section>;
}
