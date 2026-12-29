/** How the otter is dressed: the looks, and every thing of a look to turn on or off by itself. The list is in shared/looks.ts. */
import { useEffect, useRef, useState } from 'react';
import { chosen, clothes, KINDS, lookNow, looks, startSet, thingsOf, toggle, wearing, without, type Kind, type Thing } from '../../shared/looks.ts';
import type { PetMood, Settings } from '../../shared/types.ts';
import { call } from '../shared/bridge.ts';
import { paint } from '../shared/paint.ts';
import { Otter, useApp } from './parts.tsx';

const SNOWMAN = 'winter.snowman', act = (toy: string): PetMood => (toy === SNOWMAN ? 'snow' : 'play');
/** One still picture. Drawn once, so a page full of them costs nothing. */
export function Picture({ wear = '', toy = '', mood = 'idle' }: { wear?: string; toy?: string; mood?: PetMood }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { paint(ref.current!, toy ? act(toy) : mood, { wear: wear ? wear.split(',') : [], thing: toy, time: toy === SNOWMAN ? 15 : toy ? 2.6 : 3.1, blink: false, mouth: 0 }, 'floor', null, toy ? 'play' : 'otter'); }, [wear, toy, mood]);
  return <canvas ref={ref} className={mood === 'climb' ? 'otter climbs' : 'otter'} aria-hidden="true" />;
}
const picture = (t: Thing) => (t.kind === 'toy' ? <Picture toy={t.id} /> : <Picture wear={t.id} />);

export function LooksSection() {
  const { settings: s, update, attempt } = useApp(), look = lookNow(s.look), on = look ? chosen(s, look) : [], [toy, setToy] = useState({ id: '', turn: 0 }), season = lookNow('season')!;
  // It shows a toy once, here and on the desktop, and then stands still again.
  useEffect(() => { if (!toy.id) return; const t = setTimeout(() => setToy((x) => ({ ...x, id: '' })), toy.id === SNOWMAN ? 22_000 : 13_000); return () => clearTimeout(t); }, [toy]);
  const choose = (id: Settings['look']) => { setToy((x) => ({ ...x, id: '' })); void update({ look: id }); };
  const tap = (t: Thing) => { const list = toggle(on, t.id), playing = t.kind === 'toy' && list.includes(t.id); setToy((x) => ({ id: playing ? t.id : '', turn: x.turn + 1 })); void update({ things: { ...s.things, [t.look]: list } }).then(() => { if (playing) void attempt(() => call('pet.show', { thing: t.id })); }); };
  const none = (k: Kind) => { if (k === 'toy') setToy((x) => ({ ...x, id: '' })); void update({ things: { ...s.things, [look!]: without(on, k) } }); };
  const cards: { id: Settings['look']; name: string; note: string; wear: string }[] = [{ id: 'normal', name: 'Normal', note: 'Just its own scarf', wear: '' }, { id: 'season', name: 'By season', note: `Changes by itself, every year. Now: ${looks.find((l) => l.id === season)!.name}`, wear: wearing({ ...s, look: 'season' }).join() }, ...looks.map((l) => ({ ...l, wear: wearing({ ...s, look: l.id }).join() }))];
  return <section className="looks"><h2>Looks</h2><p className="note">Choose how I dress. Each look has its own clothes, weather, toys and friends.</p>
    <div className="cards" role="group" aria-label="Look">{cards.map((c) => <button type="button" key={c.id} aria-pressed={s.look === c.id} onClick={() => choose(c.id)}><Picture wear={c.wear} /><b>{c.name}</b><small>{c.note}</small></button>)}</div>
    {look && <><div className="stage"><Otter mood={toy.id ? act(toy.id) : 'idle'} thing={toy.id || null} turn={toy.turn} size={3.6} /><div><h3>{looks.find((l) => l.id === look)!.name}</h3><p className="note">{on.length} of {thingsOf(look).length} things are on. {s.look === 'season' ? 'To change the things of another season, choose that look first. Your choices stay when you come back.' : 'Tap a thing to use it. Tap it again to put it away.'}</p><button type="button" disabled={on.join() === startSet(look).join()} onClick={() => { const { [look]: _, ...rest } = s.things; void update({ things: rest }); }}>Back to the first set</button></div></div>
      {(Object.keys(KINDS) as Kind[]).map((k) => <div key={k} className="kind-of"><h3 id={`k-${k}`}>{KINDS[k]}<small>{k === 'toy' ? 'As many as you like, or none' : 'One at a time, or none'}</small></h3><div className="things" role="group" aria-labelledby={`k-${k}`}><button type="button" aria-label={`None: ${KINDS[k]}`} aria-pressed={without(on, k).length === on.length} onClick={() => none(k)}><Picture wear={clothes(k === 'toy' ? on : without(on, k)).join()} /><span>None</span></button>{thingsOf(look).filter((t) => t.kind === k).map((t) => <button type="button" key={t.id} aria-pressed={on.includes(t.id)} onClick={() => tap(t)}>{picture(t)}<span>{t.name}</span></button>)}</div></div>)}</>}
  </section>;
}
