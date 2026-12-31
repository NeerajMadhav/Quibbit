/** Read a short brief, explain it back, get two things to fix, try again. */
import { useEffect, useRef, useState } from 'react';
import type { Feedback, LearningPath, PracticeSession, SkillId, StyleId } from '../../shared/types.ts';
import type { Lesson } from '../../shared/contract.ts';
import { call, on } from '../shared/bridge.ts';
import { Back, Mic, Otter, useApp, useData, Waves } from './parts.tsx';

export const styles: Record<StyleId, string> = { interview: 'Interview', explain: 'Explain a topic', casual: 'Casual chat', workplace: 'At work' };
export const skills: Record<SkillId, string> = { pace: 'Pace and pauses', fillers: 'Fewer fillers', sentences: 'Sentences', wording: 'Word choice', fluency: 'Fluency', structure: 'Structure' };
const sources = { library: 'Checked by hand', model: 'Written by AI. Check important facts', document: 'From your document', outline: 'Shape only, no facts' };

export function Practice() {
  const [session, setSession] = useState<PracticeSession | null>(), [lesson, setLesson] = useState<SkillId | null>(null), { attempt } = useApp();
  const load = () => void attempt(async () => setSession(await call('practice.current')));
  useEffect(() => { load(); return on('data.changed', (k) => { if (k === 'progress') load(); }); }, []);
  if (session === undefined) return null;
  if (lesson) return <LessonView skill={lesson} close={() => setLesson(null)} />;
  return session ? <Session session={session} openLesson={setLesson} done={() => setSession(null)} /> : <Choose start={setSession} openLesson={setLesson} />;
}

/** Ideas stay while the window is open, so coming back to the page doesn't change what someone was about to pick. */
const ideas = new Map<StyleId, string[]>();
function Ideas({ style, busy, begin, keep }: { style: StyleId; busy: boolean; begin: (t: string) => void; keep: (t: string) => void }) {
  const { attempt } = useApp(), [list, setList] = useState(ideas.get(style)), [loading, setLoading] = useState(false), now = useRef(style); now.current = style;
  const more = () => { setLoading(true); void attempt(async () => { const l = await call('practice.fresh', { style }); ideas.set(style, l); if (now.current === style) setList(l); }).finally(() => setLoading(false)); };
  useEffect(() => { setList(ideas.get(style)); if (!ideas.has(style)) more(); }, [style]);
  return <><header className="bar"><h2>Fresh ideas for you</h2><button type="button" disabled={loading} onClick={more}>{loading ? 'Thinking…' : 'New ideas'}</button></header>
    <ul className="topics">{list?.map((t) => <li key={t}><button type="button" disabled={busy} onClick={() => begin(t)}>{t}</button><button type="button" className="side" aria-label={`Keep: ${t}`} title="Keep in my topics" onClick={() => keep(t)}>+</button></li>)}</ul></>;
}

/** Topics with their steps in order. A step is done after it was practised, or ticked by hand. */
function Paths({ busy, begin }: { busy: boolean; begin: (t: string, style: StyleId) => void }) {
  const [paths] = useData('paths.list', undefined, ['progress']), { attempt, tell } = useApp(); if (!paths?.length) return null; const next = (p: LearningPath) => p.steps.findIndex((s) => !s.done);
  return <><h2>Your paths</h2>{paths.map((p, i) => <details key={p.id} className="learn-path" open={i === 0}><summary><b>{p.topic}</b><small>{styles[p.style]}, {p.steps.filter((s) => s.done).length} of {p.steps.length} done</small><progress max={p.steps.length} value={p.steps.filter((s) => s.done).length} aria-label={`Progress in ${p.topic}`} /></summary>
    <ol>{p.steps.map((s, at) => <li key={at} className={s.done ? 'done' : ''}><input type="checkbox" checked={s.done} aria-label={`Done: ${s.title}`} onChange={(e) => void attempt(() => call('paths.tick', { id: p.id, step: at, done: e.target.checked }))} /><span>{s.title}</span><button type="button" className={at === next(p) ? 'main' : ''} disabled={busy} onClick={() => begin(s.title, p.style)}>{at === next(p) ? 'Start' : 'Practise'}</button></li>)}</ol>
    <button type="button" className="link" onClick={() => void attempt(() => call('paths.remove', { id: p.id })).then((ok) => { if (ok) tell('Path removed.', true); })}>Remove this path</button></details>)}</>;
}

function Choose({ start, openLesson }: { start: (s: PracticeSession) => void; openLesson: (s: SkillId) => void }) {
  const [topics] = useData('practice.topics', undefined, ['memory', 'progress']), [documents] = useData('documents.list', undefined, ['documents']), [progress] = useData('progress.get', undefined, ['progress']), [style, setStyle] = useState<StyleId>('interview'), [topic, setTopic] = useState(''), [doc, setDoc] = useState(0), [busy, setBusy] = useState(false); const { attempt, tell } = useApp();
  const keep = (t: string) => void attempt(() => call('practice.add', { topic: t.trim(), style })).then((ok) => { if (ok) { setTopic(''); tell('Added to your topics.'); } });
  const plan = () => { setBusy(true); void attempt(() => call('paths.make', { topic: topic.trim(), style })).then((ok) => { if (ok) { setTopic(''); tell('Your path is ready, with the steps in order.'); } }).finally(() => setBusy(false)); };
  const begin = (t: string, documentId?: number, as = style) => { setBusy(true); void attempt(async () => start(await call('practice.start', { topic: t, style: as, ...(documentId ? { documentId } : {}) }))).finally(() => setBusy(false)); };
  const picked = documents?.find((d) => d.id === doc);
  return <section className="page"><h1>Practice</h1><p className="lead">Pick a topic, read a short brief, then say it in your own words.</p>
    <div className="tabs" role="tablist">{(Object.keys(styles) as StyleId[]).map((s) => <button type="button" role="tab" key={s} aria-selected={style === s} onClick={() => setStyle(s)}>{styles[s]}</button>)}</div>
    <form className="own" onSubmit={(e) => { e.preventDefault(); if (topic.trim() || picked?.kind === 'resume') begin(topic.trim() || 'Interview from my resume', doc || undefined); }}>
      <h2>Any topic you want</h2><div className="row"><input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} placeholder={picked?.kind === 'resume' ? 'Questions will come from your resume' : 'For example, how solar panels work'} aria-label="Topic" />
        {documents && documents.length > 0 && <select value={doc} onChange={(e) => setDoc(+e.target.value)} aria-label="Use a document"><option value={0}>No document</option>{documents.filter((d) => d.kind !== 'job').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
        <button className="main" disabled={busy || (!topic.trim() && picked?.kind !== 'resume')}>{busy ? 'Preparing…' : 'Start'}</button><button type="button" disabled={busy || !topic.trim()} title="Splits the topic into steps, from the basics to the hard parts" onClick={plan}>Plan it step by step</button><button type="button" disabled={!topic.trim()} onClick={() => keep(topic)}>Keep for later</button></div>
      <p className="note">Want interview questions about your own work? <button type="button" className="link" onClick={() => void attempt(() => call('documents.import', { kind: 'resume' }))}>Add your resume</button></p></form>
    <Paths busy={busy} begin={(t, as) => begin(t, undefined, as)} />
    {topics?.some((t) => t.mine && t.style === style) && <><h2>Your topics</h2><ul className="topics mine">{topics.filter((t) => t.mine && t.style === style).map((t) => <li key={t.topic}><button type="button" disabled={busy} onClick={() => begin(t.topic)}>{t.topic}</button>{t.id !== undefined && <button type="button" className="side" aria-label={`Remove: ${t.topic}`} title="Remove" onClick={() => void attempt(() => call('practice.remove', { id: t.id! })).then((ok) => { if (ok) tell('Topic removed.', true); })}>×</button>}</li>)}</ul></>}
    <Ideas style={style} busy={busy} begin={begin} keep={keep} />
    <h2>With a checked brief</h2>
    <ul className="topics">{topics?.filter((t) => !t.mine && t.style === style).map((t) => <li key={t.topic}><button type="button" disabled={busy} onClick={() => begin(t.topic)}>{t.topic}</button></li>)}</ul>
    <h2>Short lessons</h2>{progress && <p className="note">{progress.suggestion.reason}</p>}
    <ul className="lessons">{(Object.keys(skills) as SkillId[]).map((s) => <li key={s}><button type="button" className={progress?.suggestion.skill === s ? 'pick' : ''} onClick={() => openLesson(s)}>{skills[s]}<small>Level {progress?.skills.find((x) => x.skill === s)?.level ?? 2}</small></button></li>)}</ul>
  </section>;
}

function Session({ session, openLesson, done }: { session: PracticeSession; openLesson: (s: SkillId) => void; done: () => void }) {
  const { voice, attempt, tell } = useApp(), [text, setText] = useState(''), [typing, setTyping] = useState(false), [checking, setChecking] = useState(false), [showBrief, setShowBrief] = useState(!session.attempts.length), feedback = session.attempts.at(-1), b = session.brief, speaking = voice.state === 'listening' && voice.target === 'practice';
  useEffect(() => { const offs = [on('voice.heard', (h) => setChecking(h.target === 'practice')), on('practice.feedback', () => { setChecking(false); setShowBrief(false); setText(''); setTyping(false); }), on('voice.problem', () => setChecking(false))]; return () => offs.forEach((o) => o()); }, []);
  const submit = () => { setChecking(true); void attempt(() => call('practice.submit', { text })).finally(() => setChecking(false)); };
  const finish = () => void attempt(async () => { const r = await call('practice.finish'); done(); tell([r.summary, ...r.changes].join(' ')); });
  return <section className="page session"><header className="bar"><Back to="all topics" go={finish} /><div><p className="kind">{styles[session.style]}, level {session.level}</p><h1>{session.topic}</h1></div><button type="button" onClick={finish}>{feedback ? 'Finish' : 'Leave'}</button></header>
    {feedback && !speaking && !checking && <Result f={feedback} session={session} openLesson={openLesson} />}
    {(showBrief || !feedback) && <article className="brief"><p className="summary">{b.summary}</p><p className="source">{sources[b.origin]}{b.source ? `: ${b.source}` : ''}</p>
      <div className="two"><div><h2>Try to mention</h2><ul className="points">{b.points.map((p) => <li key={p.label}>{p.label}</li>)}</ul></div><div><h2>Useful phrases</h2><ul className="phrases">{b.phrases.map((p) => <li key={p}>{p}</li>)}</ul></div></div>
      <dl><dt>You could start with</dt><dd>{b.opening}</dd><dt>And finish with</dt><dd>{b.ending}</dd></dl><button type="button" onClick={() => void attempt(() => call('practice.hear', { what: 'example' }))}>Hear an example</button></article>}
    <div className="answer">{checking ? <p className="hearing"><Otter mood="think" size={2} /> Checking what you said…</p> : <>
      {speaking && <Waves label="I'm listening. Pauses are fine. Press “I'm finished” when you are done." />}
      {typing && !speaking ? <><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write it the way you would say it" aria-label="Your answer" maxLength={12000} /><div className="row"><button type="button" className="main" disabled={!text.trim()} onClick={submit}>Check my answer</button><button type="button" onClick={() => setTyping(false)}>Speak instead</button></div><p className="note">Pace, pauses and fluency are only scored when you speak.</p></>
        : <div className="row"><Mic target="practice" label={feedback ? 'Try again' : 'Say it in your own words'} />{!speaking && <button type="button" onClick={() => setTyping(true)}>Type instead</button>}{feedback && !speaking && <button type="button" onClick={() => setShowBrief(!showBrief)}>{showBrief ? 'Hide the brief' : 'Read the brief again'}</button>}</div>}</>}</div>
  </section>;
}

function Result({ f, session, openLesson }: { f: Feedback; session: PracticeSession; openLesson: (s: SkillId) => void }) {
  const { attempt } = useApp(), m = f.measurement, facts = [m.wordsPerMinute !== null && `${m.wordsPerMinute} words a minute`, m.longPauses !== null && `${m.longPauses} long ${m.longPauses === 1 ? 'pause' : 'pauses'}`, `about ${m.fillerTotal} ${m.fillerTotal === 1 ? 'filler' : 'fillers'}`, `${m.words} words`].filter(Boolean);
  return <article className="result"><p className="strength">{f.strength}</p>
    {f.comparison.length > 0 && <ul className="compare" aria-label="Compared with last time">{f.comparison.map((c) => <li key={c}>{c}</li>)}</ul>}
    {f.fixes.length > 0 && <><h2>{f.fixes.length === 1 ? 'One thing to try next' : 'Two things to try next'}</h2><ol className="fixes">{f.fixes.map((x) => <li key={x.title}><strong>{x.title}</strong><p>{x.detail}</p>{x.better && <p className="better">{x.said && <><del>{x.said}</del> </>}<ins>{x.better}</ins></p>}</li>)}</ol></>}
    {f.polished && <><h2>Your answer, polished</h2><blockquote className="polished">{f.polished}</blockquote><div className="row"><button type="button" onClick={() => void attempt(() => call('practice.hear', { what: 'polished' }))}>Hear it</button><span className="note">Listen once, then try to say it like this.</span></div></>}
    <div className="two"><div><h2>Key points</h2><ul className="points checked">{f.points.map((p) => <li key={p.label} className={p.covered ? 'yes' : 'no'}><span className="sr">{p.covered ? 'Covered: ' : 'Missed: '}</span>{p.label}</li>)}</ul></div>
      <div><h2>Scores</h2><ul className="scores">{(Object.entries(f.scores) as [SkillId, number][]).map(([k, v]) => <li key={k}><span>{skills[k]}</span><meter min={0} max={100} low={50} high={75} optimum={100} value={v} /><b>{v}</b></li>)}</ul></div></div>
    <p className="facts">{facts.join(', ')}</p>
    <details><summary>What I heard</summary><blockquote>{f.transcript}</blockquote></details>
    {f.corrections.length > 0 && <details open={f.corrections.length < 4}><summary>All corrections ({f.corrections.length})</summary><ul className="fixlist">{f.corrections.map((c) => <li key={c.said}><p><del>{c.said}</del> <ins>{c.better}</ins></p><p>{c.why}{c.from === 'model' && ' (suggested by AI)'}</p><button type="button" className="link" onClick={() => void attempt(() => call('practice.dismiss', { attemptId: f.attemptId, said: c.said }))}>I didn't say that</button></li>)}</ul></details>}
    {f.followUp && <p className="follow"><b>Next question:</b> {f.followUp}</p>}
    {f.lesson && <p className="note">Want help with this? <button type="button" className="link" onClick={() => openLesson(f.lesson!)}>Open the lesson on {skills[f.lesson].toLowerCase()}</button></p>}
    <p className="note">{f.judgedBy === 'measured' ? 'Scores are measured from your words and timing.' : 'Scores are measured. AI added some suggestions.'} Attempt {session.attempts.length}.</p></article>;
}

function LessonView({ skill, close }: { skill: SkillId; close: () => void }) {
  const { voice, attempt } = useApp(), [lesson, setLesson] = useState<Lesson>(), [text, setText] = useState(''), [result, setResult] = useState<{ passed: boolean; message: string }>(), check = (t: string) => void attempt(async () => setResult(await call('lesson.submit', { skill, text: t })));
  useEffect(() => { void attempt(async () => setLesson(await call('lesson.get', { skill }))); return on('voice.heard', (h) => { /* Said to the chat, not to the lesson. */ if (h.target !== 'lesson') return; setText(h.text); check(h.text); }); }, [skill]);
  if (!lesson) return null; const speaking = voice.state === 'listening' && voice.target === 'lesson';
  return <section className="page"><header className="bar"><Back to="all topics" go={close} /><div><p className="kind">About {lesson.minutes} minutes</p><h1>{lesson.title}</h1></div></header>
    <p className="summary">{lesson.tip}</p><dl><dt>Before</dt><dd>{lesson.example.before}</dd><dt>After</dt><dd>{lesson.example.after}</dd></dl><h2>Your turn</h2><p>{lesson.task}</p>
    {result && <p className={`verdict ${result.passed ? 'yes' : ''}`} role="status"><Otter mood={result.passed ? 'celebrate' : 'encourage'} size={2} />{result.message}</p>}{text && !speaking && <blockquote>{text}</blockquote>}
    <div className="row"><Mic target="lesson" label={result ? 'Try again' : 'Say it'} /></div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('t')).trim(); if (v) { setText(v); check(v); } }}><input name="t" placeholder="Or type it here" aria-label="Type your answer" maxLength={6000} /><button>Check</button></form></section>;
}
