/** Everything that happened, in one place: chats, reminders, notes, to-dos, practice, breaks and play. Shown in pages, and can be saved as a file. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HistoryItem, HistoryKind, Range } from '../../shared/types.ts';
import { call, on } from '../shared/bridge.ts';
import { Empty, useApp } from './parts.tsx';
import { Diary } from './Diary.tsx';
import { skills } from './Practice.tsx';

const kinds: Record<HistoryKind | 'all', string> = { all: 'Everything', chat: 'Chats', reminder: 'Reminders', todo: 'To-dos', note: 'Notes', practice: 'Practice', lesson: 'Lessons', memory: 'Memories', document: 'Documents', play: 'Play', care: 'Water and breaks', focus: 'Focus', reflect: 'Looking back' };
const dayName = (at: number) => { const d = new Date(at), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000); return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };

/** Entries on one page. The same number as in features/history. */
const PAGE = 25;
/** First, last and the pages around the current one. A null stands for a gap. */
const around = (page: number, pages: number): (number | null)[] => { const show = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b); return show.flatMap((n, i) => (i && n - show[i - 1]! > 1 ? [null, n] : [n])); };

/** Quick choices, and two days of their own. Both days count in full, whatever the hour or a change of the clocks. */
type Span = 'all' | 'today' | 'week' | 'month' | 'own';
const SPANS: Record<Span, string> = { all: 'Any time', today: 'Today', week: 'Last 7 days', month: 'Last 30 days', own: 'Choose dates…' };
const start = (d: Date, by = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + by).getTime(), typed = (v: string, by = 0) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); return m && +m[1]! >= 1970 ? new Date(+m[1]!, +m[2]! - 1, +m[3]! + by).getTime() : undefined; };
const input = (d: Date) => d.toLocaleDateString('en-CA');
function rangeOf(span: Span, from: string, to: string): Range { const now = new Date(); if (span === 'own') { const [a, b] = from && to && from > to ? [to, from] : [from, to]; return { from: typed(a), until: typed(b, 1) }; } return span === 'all' ? {} : { from: start(now, span === 'today' ? 0 : span === 'week' ? -6 : -29) }; }

export function History() {
  const { attempt, settings, tell } = useApp(), [items, setItems] = useState<HistoryItem[]>(), [total, setTotal] = useState(0), [page, setPage] = useState(1), [kind, setKind] = useState<HistoryKind | 'all'>('all'), [search, setSearch] = useState(''), [who, setWho] = useState<'me' | 'pet'>('me'), [span, setSpan] = useState<Span>('all'), [from, setFrom] = useState(''), [to, setTo] = useState(''), { from: since, until } = rangeOf(span, from, to), round = useRef(0), top = useRef<HTMLDivElement>(null);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const load = useCallback(() => { const mine = ++round.current; void attempt(async () => { const r = await call('history.list', { search, kind, offset: (page - 1) * PAGE, from: since, until }); if (mine !== round.current) return; setTotal(r.total); setItems(r.items); if (!r.items.length && page > 1) setPage(Math.max(1, Math.ceil(r.total / PAGE))); }); }, [search, kind, page, since, until, attempt]);
  useEffect(() => { const t = setTimeout(load, search ? 180 : 0); return () => clearTimeout(t); }, [load]);
  // New activity appears by itself on the first page. Older pages stay still while someone reads them.
  useEffect(() => { if (page !== 1) return; const offs = [on('data.changed', load), on('chat.message', load)]; return () => offs.forEach((o) => o()); }, [load, page]);
  const turn = (n: number) => { setPage(n); top.current?.scrollIntoView({ block: 'start' }); }, filter = (change: () => void) => { setPage(1); change(); }, save = (format: 'csv' | 'txt') => void attempt(async () => { const f = await call('history.download', { search, kind, format, from: since, until }); if (f) tell(`Saved to ${f}`); });
  const days: [string, HistoryItem[]][] = []; for (const i of items ?? []) { const d = dayName(i.at); if (days.at(-1)?.[0] === d) days.at(-1)![1].push(i); else days.push([d, [i]]); }
  return <section className="page" ref={top}><header className="bar"><h1>History</h1>{who === 'me' && total > 0 && <button type="button" className="quiet danger" onClick={() => void attempt(async () => { if (await call('history.clear')) { setPage(1); load(); tell('History cleared.'); } })}>Clear history</button>}</header>
    <div className="tabs" role="tablist" aria-label="Whose history">{([['me', 'You'], ['pet', settings.petName]] as const).map(([k, v]) => <button type="button" role="tab" key={k} aria-selected={who === k} onClick={() => setWho(k)}>{v}</button>)}</div>
    <div className="row">{who === 'me' && <><input type="search" value={search} onChange={(e) => filter(() => setSearch(e.target.value))} placeholder="Search everything" aria-label="Search history" maxLength={200} /><select value={kind} onChange={(e) => filter(() => setKind(e.target.value as HistoryKind | 'all'))} aria-label="Show">{Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></>}<select value={span} aria-label="When" onChange={(e) => filter(() => { const v = e.target.value as Span; if (v === 'own' && !from && !to) { setFrom(input(new Date(start(new Date(), -6)))); setTo(input(new Date())); } setSpan(v); })}>{Object.entries(SPANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {span === 'own' && <><label className="date">From <input type="date" value={from} max={input(new Date())} onChange={(e) => filter(() => setFrom(e.target.value))} /></label><label className="date">To <input type="date" value={to} max={input(new Date())} onChange={(e) => filter(() => setTo(e.target.value))} /></label></>}</div>
    {who === 'pet' ? <Diary range={{ from: since, until }} key={`${since} ${until}`} /> : <>
    {total > 0 && <div className="row save"><span className="note">{total === 1 ? '1 entry' : `${total.toLocaleString()} entries`}</span><button type="button" onClick={() => save('csv')}>Download spreadsheet</button><button type="button" onClick={() => save('txt')}>Download text</button></div>}
    {items && !items.length && (search || kind !== 'all' || span !== 'all' ? <p className="note">Nothing matches that.</p> : <Empty mood="curious" title="Nothing here yet">Chats, reminders, notes and practice will show up here as they happen.</Empty>)}
    {days.map(([d, list]) => <section key={d} className="day"><h2>{d}</h2><ol className="history">{list.map((i) => <li key={i.key}><time dateTime={new Date(i.at).toISOString()}>{new Date(i.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time><div><b>{i.kind === 'chat' && i.title === 'Otter' ? settings.petName : i.title}</b>{i.detail && <p>{i.kind === 'lesson' ? skills[i.detail as keyof typeof skills] ?? i.detail : i.detail}</p>}</div><button type="button" className="link" aria-label={`Delete: ${i.title} ${i.detail.slice(0, 60)}`} onClick={() => void attempt(() => call('history.delete', { key: i.key })).then((ok) => { if (ok) { load(); tell('Entry deleted.', true); } })}>Delete</button></li>)}</ol></section>)}
    {pages > 1 && <div className="pages" role="navigation" aria-label="History pages"><button type="button" disabled={page === 1} onClick={() => turn(page - 1)}>Newer</button>{around(page, pages).map((n, i) => (n === null ? <span key={`gap${i}`} aria-hidden="true">…</span> : <button type="button" key={n} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => turn(n)}>{n}</button>))}<button type="button" disabled={page === pages} onClick={() => turn(page + 1)}>Older</button></div>}</>}</section>;
}
