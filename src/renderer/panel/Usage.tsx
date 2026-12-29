/** What Quibbit costs in battery, memory and disk space, and how to make it less. Measured in main/power.ts. */
import { useEffect } from 'react';
import type { Settings } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { Field, useApp, useData } from './parts.tsx';

export const size = (b: number) => (b < 1e5 ? 'under 0.1 MB' : b < 1e9 ? `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB` : `${(b / 1e9).toFixed(1)} GB`);
const percent = (n: number | null) => (n === null ? 'Measuring…' : n < 0.1 ? 'under 0.1%' : `${n.toFixed(1)}%`);

export function UsageSection() {
  const { settings: s, update, attempt, tell } = useApp(), [u, reload] = useData('system.usage'); useEffect(() => { const t = setInterval(reload, 15_000); return () => clearInterval(t); }, [reload]); if (!u) return null;
  const all = u.storage.reduce((n, x) => n + x.bytes, 0), top = Math.max(1, ...u.storage.map((x) => x.bytes));
  return <section className="usage"><h2>Battery and storage</h2>
    <dl className="tiles"><div><dt>Processor, last two minutes</dt><dd>{percent(u.now)}<small>of the whole computer</small></dd></div><div><dt>On average</dt><dd>{percent(u.average)}<small>since {new Date(u.since).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small></dd></div><div><dt>Memory</dt><dd>{size(u.memory)}<small>more while we talk</small></dd></div><div><dt>Power</dt><dd>{u.battery ? 'Battery' : 'Plugged in'}<small>{u.saving ? 'Saving now' : 'Full energy'}</small></dd></div></dl>
    <Field label="Battery saver" hint="Calmer moves, less animation, and nothing loaded ahead of time. Reminders always work"><select value={s.saver} onChange={(e) => void update({ saver: e.target.value as Settings['saver'] })}><option value="auto">When on battery</option><option value="on">Always</option><option value="off">Never</option></select></Field>
    <div className="bar"><h3>Storage: {size(all)}{u.free ? `, ${size(u.free)} free on this disk` : ''}</h3><button type="button" onClick={() => void attempt(async () => { const n = await call('system.clean'); reload(); tell(n > 1e5 ? `Freed ${size(n)}.` : 'Already clean.'); })}>Clean up</button></div>
    <ul className="spent">{u.storage.map((x) => <li key={x.name}><span>{x.name}<small>{x.note}</small></span><i style={{ width: `${(x.bytes / top) * 100}%` }} /><b>{size(x.bytes)}</b></li>)}</ul></section>;
}
