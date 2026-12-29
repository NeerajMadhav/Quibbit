/** How well it understands this person: what it knows and uses, what it changed by itself, and what it was taught. Growing never changes its size. See features/growth/bond.ts. */
import { useState } from 'react';
import { call } from '../shared/bridge.ts';
import { Field, useApp, useData } from './parts.tsx';

export function GrowingSection() {
  const { settings: s, attempt, tell } = useApp(), [g] = useData('growth.get', undefined, ['growth', 'memory']), [adding, setAdding] = useState(false); if (!g) return null;
  const share = g.next ? Math.round(((g.points - g.from) / (g.next.at - g.from)) * 100) : 100;
  const changed = [...(g.adapts ?? []), ...(g.likes.length ? [`I do these more, because you like them: ${g.likes.join(', ')}`] : [])];
  return <section className="growing"><h2>How well I understand you</h2>
    {g.understands.length ? <ul className="grown">{g.understands.map((u) => <li key={u}>{u}</li>)}</ul> : <p className="note">I am just getting to know you. Talk to me, set reminders and practise, and I learn how to help you better.</p>}
    {changed.length > 0 && <><h3>What {s.petName} does differently for you</h3><ul className="grown">{changed.map((c) => <li key={c}>{c}</li>)}</ul></>}
    <header className="bar"><h3>What you taught me</h3><button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>Teach me</button></header>
    {adding && <form className="edit" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void attempt(() => call('growth.teach', { say: String(f.get('say')), kind: f.get('kind') as 'say' | 'do', does: String(f.get('does')) })).then((ok) => { if (ok) { setAdding(false); tell('Learned!'); } }); }}>
      <Field label="When I say"><input name="say" required maxLength={200} placeholder="Good night" autoFocus /></Field><Field label="You should"><select name="kind" defaultValue="say"><option value="say">Answer with these words</option><option value="do">Do this, as if I had asked for it</option></select></Field><Field label="Words"><textarea name="does" required rows={2} maxLength={2000} placeholder="Sleep well! See you tomorrow." /></Field><div className="row"><button className="main">Save</button><button type="button" onClick={() => setAdding(false)}>Cancel</button></div></form>}
    {g.phrases.length ? <ul className="list" aria-label="Taught phrases">{g.phrases.map((p) => <li key={p.id}><div><b>“{p.say}”</b><small>{p.kind === 'say' ? 'I answer' : 'I do'}: {p.does}{p.used ? `. Used ${p.used} ${p.used === 1 ? 'time' : 'times'}` : ''}</small></div><button type="button" aria-label={`Forget: ${p.say}`} onClick={() => void attempt(() => call('growth.forget', { id: p.id })).then((ok) => { if (ok) tell('Forgotten.', true); })}>Forget</button></li>)}</ul> : !adding && <p className="note">Nothing yet. Say “when I say good night, say sleep well”, or press “Improve this answer” under an answer in the chat.</p>}
    <div className="path" role="progressbar" aria-label="Friendship" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${share}%` }} /></div>
    <p className="note">{g.name}, {g.days === 0 ? 'starting today' : `${g.days} ${g.days === 1 ? 'day' : 'days'} together`}.{g.next ? ` Next: ${g.next.name}.` : ''} Talking, practice, finished to-dos, focus and breaks all count.</p></section>;
}
