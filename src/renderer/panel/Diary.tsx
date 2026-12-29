/** What the otter did, when and for how long. Read from its own diary, see features/pet/diary.ts. */
import { useState } from 'react';
import { lasted } from '../../shared/files.ts';
import type { Range } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { Empty, useApp, useData } from './parts.tsx';

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = (at: number) => new Date(at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), PAGE = 25;
export function Diary({ range }: { range: Range }) {
  const { settings: s, attempt, tell } = useApp(), [page, setPage] = useState(1), [d, reload] = useData('diary.list', { ...range, offset: (page - 1) * PAGE }, ['diary']); if (!d) return null; const pages = Math.max(1, Math.ceil(d.total / PAGE)), most = Math.max(1, ...d.sums.map((x) => x.seconds));
  const save = (format: 'csv' | 'txt') => void attempt(async () => { const f = await call('diary.download', { ...range, format }); if (f) tell(`Saved to ${f}`); });
  if (!d.total) return <Empty mood="sleep" title="Nothing in this time">{`${s.petName} writes down what it does while it is on your desktop.`}</Empty>;
  return <><div className="row save"><span className="note">{d.total.toLocaleString()} {d.total === 1 ? 'entry' : 'entries'}, kept for 30 days</span><button type="button" onClick={() => save('csv')}>Download spreadsheet</button><button type="button" onClick={() => save('txt')}>Download text</button><button type="button" className="quiet danger" onClick={() => void attempt(async () => { if (await call('diary.clear')) { setPage(1); reload(); } })}>Clear diary</button></div>
    <section><h2>How {s.petName} spent the time</h2><ul className="spent">{d.sums.slice(0, 10).map((x) => <li key={x.what}><span>{x.what}</span><i style={{ width: `${(x.seconds / most) * 100}%` }} /><b>{lasted(x.seconds)}</b></li>)}</ul></section>
    <section><h2>One by one</h2><ol className="history">{d.items.map((x, i) => <li key={x.id}>{(i === 0 || day(d.items[i - 1]!.at) !== day(x.at)) && <h3>{day(x.at)}</h3>}<time dateTime={new Date(x.at).toISOString()}>{clock(x.at)}</time><div><b>{x.what}</b>{x.detail && <p>{x.detail}</p>}</div><small>{lasted((x.until - x.at) / 1000)}</small></li>)}</ol></section>
    {pages > 1 && <div className="pages" role="navigation" aria-label="Diary pages"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</button><span>Page {Math.min(page, pages)} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</button></div>}</>;
}
