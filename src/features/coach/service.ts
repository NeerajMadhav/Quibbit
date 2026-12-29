/**
 * Runs practice: brief → speak → feedback → retry → follow-up → finish.
 * Numbers come from measure.ts and rules.ts. A strong enough model may add corrections, but only ones it can quote.
 */
import { z } from 'zod';
import { parsed, transaction, type Db, type Row } from '../../storage/database.ts';
import type { Brief, Correction, Feedback, Measurement, PracticeSession, SkillId, SkillLevel, SpeechTiming, StyleId } from '../../shared/types.ts';
import type { Progress } from '../../shared/contract.ts';
import { readJson, type ModelRouter, type Place } from '../../ai/router.ts';
import { AnswerCache } from '../../ai/cache.ts';
import { askPrompt, briefPrompt, briefSchema, quoted, reviewPrompt, reviewSchema } from '../../ai/prompts/index.ts';
import type { DocumentService } from '../documents/service.ts';
import { interviewBrief } from '../documents/sections.ts';
import { lessons, styleName, topicFor } from './library.ts';
import { advance, PASS, SKILLS, skillName, weakest } from './levels.ts';
import { coverage, measure, polish, score, wordsOf } from './measure.ts';
import { findMistakes } from './rules.ts';

const line = z.string().trim().min(1).max(500);
const briefShape = z.object({ summary: z.string().trim().min(40).max(2000), points: z.array(z.object({ label: line, keywords: z.array(line).min(1).max(12) })).min(2).max(6), phrases: z.array(line).min(1).max(8), opening: line, ending: line, followUps: z.array(line).min(1).max(6) });
const reviewShape = z.object({ mistakes: z.array(z.object({ said: line, better: line, why: line })).max(8), strength: z.string().max(300), followUp: z.string().max(300) });

/** The question in a small model's reply, when it is a real one about what was said. */
export function askedAbout(reply: string, said: string): string | null {
  const q = /(?:^|[.!:\n]\s*)["“]?((?:What|Why|How|Which|When|Where|Who|Did|Do|Can|Could|Was|Were|Is|Are)\b[^.!?\n]{8,140}\?)/.exec(reply.trim())?.[1]; if (!q) return null; const words = wordsOf(q), root = (w: string) => w.replace(/(?:ing|ed|es|s)$/, ''), theirs = new Set(wordsOf(said).filter((w) => w.length > 3).map(root));
  return words.length >= 4 && words.length <= 22 && !/\b(?:student|answer above|assistant|ai|teacher)\b/i.test(q) && words.some((w) => w.length > 3 && !/^(?:what|when|where|which|your|that|this|have|with|about|does|could|would)$/.test(w) && theirs.has(root(w))) ? q : null;
}

export class CoachService {
  private db: Db; private router: ModelRouter; private documents: DocumentService; private current: PracticeSession | null = null; private abort: AbortController | null = null; private cache: AnswerCache;
  constructor(db: Db, router: ModelRouter, documents: DocumentService) { this.db = db; this.router = router; this.documents = documents; this.cache = new AnswerCache(db); }

  session(): PracticeSession | null {
    if (this.current) return this.current;
    const r = this.db.prepare('SELECT * FROM sessions WHERE finished_at IS NULL AND started_at > ? ORDER BY id DESC').get(Date.now() - 86_400_000) as Row | undefined;
    if (r) this.current = { id: r.id, topic: r.topic, style: r.style, level: r.level, brief: { ...outline(r.topic), ...parsed<Partial<Brief>>(r.brief, {}) }, attempts: this.attempts(r.id), finished: false };
    return this.current;
  }
  private attempts(session: number): Feedback[] { return (this.db.prepare('SELECT feedback FROM attempts WHERE session_id=? ORDER BY id').all(session) as Row[]).flatMap(feedbackOf); }

  async start(topic: string, style: StyleId, documentId?: number): Promise<PracticeSession> {
    this.abort?.abort(); this.abort = new AbortController();
    const levels = this.levels(), level = Math.round(levels.reduce((n, l) => n + l.level, 0) / levels.length);
    const brief = await this.brief(topic, style, level, documentId, this.abort.signal);
    this.db.prepare('UPDATE sessions SET finished_at=? WHERE finished_at IS NULL').run(Date.now());
    const id = Number(this.db.prepare('INSERT INTO sessions (topic, style, level, brief, started_at) VALUES (?,?,?,?,?)').run(brief.topic, style, level, JSON.stringify({ ...brief, documentId }), Date.now()).lastInsertRowid);
    return (this.current = { id, topic: brief.topic, style, level, brief, attempts: [], finished: false });
  }

  private async brief(topic: string, style: StyleId, level: number, documentId: number | undefined, signal: AbortSignal): Promise<Brief> {
    if (documentId) {
      const doc = this.documents.list().find((d) => d.id === documentId); if (!doc) throw new Error('That document no longer exists.');
      if (doc.kind === 'resume') { const job = this.documents.list().find((d) => d.kind === 'job'); return interviewBrief(doc.name, this.documents.sections(doc.id), job ? this.documents.text(job.id) : '', (this.db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as Row).n); }
      return this.fromSource(doc.name, documentId, topic, style, level, signal);
    }
    const known = topicFor(topic); if (known) { const { match: _m, style: _s, ...b } = known; return { ...b, ...(/^My project: /.test(topic) ? { topic } : {}), origin: 'library' }; }
    // A very small model states wrong facts confidently, so it is not asked to teach.
    const b = await this.askBrief(topic, style, level, '', signal); if (b) return { ...b, topic, origin: 'model' };
    return outline(topic);
  }

  private async fromSource(name: string, id: number, topic: string, style: StyleId, level: number, signal: AbortSignal): Promise<Brief> {
    const wanted = new Set(wordsOf(topic).filter((w) => w.length > 3)), sections = this.documents.sections(id);
    const ranked = sections.map((s, i) => ({ s, i, n: wordsOf(s.text).filter((w) => wanted.has(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 6);
    if (!ranked.length) throw new Error(`“${name}” does not seem to cover “${topic}”. Try another topic, or practise without a source.`);
    const places = `${name}, ${ranked.map((r) => r.s.place).slice(0, 3).join('; ')}`, text = ranked.map((r) => `(${r.s.place}) ${r.s.text}`).join('\n');
    const b = await this.askBrief(topic, style, level, text, signal); if (b) return { ...b, topic, origin: 'document', source: places };
    return { ...outline(topic), summary: ranked.slice(0, 3).map((r) => r.s.text).join(' '), points: ranked.slice(0, 4).map((r) => ({ label: r.s.text.slice(0, 90), keywords: [...new Set(wordsOf(r.s.text).filter((w) => w.length > 5))].slice(0, 6) })), origin: 'document', source: places };
  }

  private async askBrief(topic: string, style: StyleId, level: number, source: string, signal: AbortSignal): Promise<Omit<Brief, 'topic' | 'origin'> | null> {
    const content = `${quoted('topic', topic)}${source ? `\n${quoted('source', source)}\nUse only facts from the source.` : ''}`;
    // A brief from a document holds its words, so only general ones are kept.
    const key = `${style}|${level}|${topic}`, uses = source ? ['document' as const] : [], read = (t: string | undefined) => (t ? briefShape.safeParse(readJson(t)).data ?? null : null);
    for (const p of await this.router.places(uses)) if (!p.basic) try {
      const kept = source ? null : read(this.cache.get('brief', key, p.label)?.text); if (kept) return kept;
      const reply = await this.router.chat({ where: p.where, messages: [{ role: 'system', content: briefPrompt(topic, styleName[style], level) }, { role: 'user', content }], maxTokens: 900, temperature: 0.3, signal, schema: briefSchema, uses }), b = read(reply);
      if (b) { if (!source) this.cache.put('brief', key, p.label, p.where, JSON.stringify(b)); return b; }
    } catch (error) { if (signal.aborted) throw error; }
    // No model could help now, but one may have written this brief before.
    return source ? null : read(this.cache.get('brief', key)?.text);
  }

  async submit(text: string, timing: SpeechTiming | null): Promise<Feedback> {
    const s = this.session(); if (!s) throw new Error('Start a practice topic first.');
    if (wordsOf(text).length < 5) throw new Error('That was very short. Try a few sentences, so I have something to help with.');
    const m = measure(text, timing, s.topic), rules = findMistakes(text), points = coverage(text, s.brief.points), previous = s.attempts.at(-1);
    let corrections: Correction[] = rules, strength = '', followUp: string | null = null, judgedBy: Feedback['judgedBy'] = 'measured';
    // Practice from a document may repeat its content, so it follows the document sharing choice.
    const places = await this.router.places(s.brief.origin === 'document' ? ['document'] : []), able = places.filter((p) => !p.basic);
    if (able.length) {
      const review = await this.review(text, s.style, able); if (review) { corrections = merge(rules, review.mistakes, text); strength = review.strength; followUp = review.followUp || null; judgedBy = 'measured+model'; }
    }
    if (!followUp && places[0]) followUp = await this.wonder(text, places[0]);
    const scores = score(m, corrections.length, s.style, s.level);
    const f: Feedback = { attemptId: 0, transcript: text, measurement: m, scores, strength: strength || praise(m, points, corrections), fixes: chooseFixes(m, corrections, points, s), corrections, points, comparison: previous ? compare(previous, m, points, corrections.length) : [], followUp: followUp ?? s.brief.followUps[s.attempts.length % Math.max(1, s.brief.followUps.length)] ?? null, judgedBy, lesson: SKILLS.filter((k) => (scores[k] ?? 100) < PASS[s.level - 1]!).sort((a, b) => scores[a]! - scores[b]!)[0] ?? null };
    const polished = polish(text, corrections); if (wordsOf(polished).join(' ') !== wordsOf(text).join(' ')) f.polished = polished;
    // All or nothing, so a crash cannot leave half an attempt behind.
    transaction(this.db, () => {
      f.attemptId = Number(this.db.prepare('INSERT INTO attempts (session_id, at, seconds, feedback) VALUES (?,?,?,?)').run(s.id, Date.now(), timing?.seconds ?? 0, '{}').lastInsertRowid);
      this.save(f); for (const c of corrections) this.db.prepare("INSERT INTO corrections (said, better, why, origin, at, context) VALUES (?,?,?,?,?,'practice')").run(c.said, c.better, c.why, c.from, Date.now());
    });
    s.attempts.push(f); return f;
  }
  private save(f: Feedback): void { this.db.prepare('UPDATE attempts SET feedback=? WHERE id=?').run(JSON.stringify(f), f.attemptId); }

  private async review(text: string, style: StyleId, places: Place[]): Promise<z.infer<typeof reviewShape> | null> {
    const limit = AbortSignal.timeout(45_000);
    for (const { where } of places) try { const r = reviewShape.safeParse(readJson(await this.router.chat({ where, messages: [{ role: 'system', content: reviewPrompt(styleName[style]) }, { role: 'user', content: quoted('answer', text) }], maxTokens: 500, temperature: 0.1, signal: limit, schema: reviewSchema }))).data; if (r) return r; } catch { /* The next one may still answer. */ }
    return null;
  }
  /** One question about what they just said, which even a small model can ask. Anything else it writes is thrown away. */
  private async wonder(text: string, { where }: Place): Promise<string | null> {
    try { return askedAbout(await this.router.chat({ where, messages: [{ role: 'system', content: askPrompt }, { role: 'user', content: quoted('answer', text.slice(0, 1500)) }], maxTokens: 40, temperature: 0.3, signal: AbortSignal.timeout(6000) }), text); } catch { return null; }
  }

  /** The learner knows best when speech recognition misheard them. */
  dismiss(attemptId: number, said: string): void {
    const s = this.session(), f = s?.attempts.find((a) => a.attemptId === attemptId); if (!s || !f) return;
    f.corrections = f.corrections.filter((c) => c.said !== said); f.fixes = f.fixes.filter((x) => x.said !== said); f.scores = score(f.measurement, f.corrections.length, s.style, s.level); const p = polish(f.transcript, f.corrections); if (wordsOf(p).join(' ') === wordsOf(f.transcript).join(' ')) delete f.polished; else f.polished = p; this.save(f);
    this.db.prepare("DELETE FROM corrections WHERE id = (SELECT id FROM corrections WHERE said=? AND context='practice' ORDER BY id DESC)").run(said);
  }

  /** Something worth hearing said well: a model answer for this topic, or the learner's own answer without its slips. */
  hear(what: 'example' | 'polished'): string {
    const s = this.session(); if (!s) throw new Error('Start a practice topic first.'); if (what === 'polished') return s.attempts.at(-1)?.polished ?? s.attempts.at(-1)?.transcript ?? '';
    const b = s.brief; return [b.opening, ...(b.origin === 'outline' ? [] : [b.summary]), b.ending].join(' ');
  }
  /** Something this person got wrong before, turned into a question. */
  /** No longer shows or practises this mistake. */
  forgetMistake(better: string): void { this.db.prepare('DELETE FROM corrections WHERE lower(better)=lower(?)').run(better); }
  ownMistake(turn: number): { said: string; better: string } | null { const l = this.db.prepare('SELECT said, better FROM corrections GROUP BY lower(better) ORDER BY COUNT(*) DESC, MAX(at) DESC LIMIT 12').all() as { said: string; better: string }[]; return l.length ? l[turn % l.length]! : null; }

  finish(): { summary: string; changes: string[] } {
    const s = this.session(); if (!s) return { summary: 'Nothing to finish.', changes: [] };
    const last = s.attempts.at(-1), changes: string[] = [];
    if (last) for (const l of this.levels()) { const v = last.scores[l.skill]; if (v === undefined) continue; const next = advance(l, v); this.setSkill(next); if (next.change) changes.push(next.change); }
    this.db.prepare('UPDATE sessions SET finished_at=?, scores=? WHERE id=?').run(Date.now(), JSON.stringify(last?.scores ?? {}), s.id); this.current = null;
    if (!last) return { summary: 'No attempt this time. That is fine, the topic will be here when you are ready.', changes };
    const next = weakest(this.levels());
    return { summary: `${s.attempts.length === 1 ? 'One attempt' : `${s.attempts.length} attempts`} done. ${last.strength} Next time, work on ${skillName[last.lesson ?? next.skill].toLowerCase()}.`, changes };
  }

  levels(): SkillLevel[] { const rows = new Map((this.db.prepare('SELECT * FROM skills').all() as Row[]).map((r) => [r.skill, r])); return SKILLS.map((skill) => { const r = rows.get(skill); return { skill, level: r?.level ?? 2, recent: r ? parsed<SkillLevel['recent']>(r.recent, []) : [] }; }); }
  private setSkill(l: SkillLevel): void { this.db.prepare('INSERT INTO skills (skill, level, recent) VALUES (?,?,?) ON CONFLICT(skill) DO UPDATE SET level=excluded.level, recent=excluded.recent').run(l.skill, l.level, JSON.stringify(l.recent)); }
  setLevel(skill: SkillId, level: number): void { this.setSkill({ skill, level, recent: [] }); }

  lesson(skill: SkillId, text: string, timing: SpeechTiming | null): { passed: boolean; message: string; measurement: Measurement } {
    const l = lessons[skill], m = measure(text, timing), mistakes = findMistakes(text), v = score(m, mistakes.length, 'casual', 2)[skill];
    let passed = false, message: string;
    if (m.words < l.passes.words) message = `Good start. Aim for at least ${l.passes.words} words, so there is enough to practise with. You had ${m.words}.`;
    else if (v === undefined) message = 'This lesson needs your voice. Press the microphone and say it out loud.';
    else { passed = v >= 75; message = passed ? `That works. You scored ${v} out of 100.` : `${v} out of 100. ${tipFor(skill, m, mistakes)}`; }
    this.db.prepare('INSERT INTO lessons (skill, passed, at) VALUES (?,?,?)').run(skill, passed ? 1 : 0, Date.now());
    return { passed, message, measurement: m };
  }

  progress(): Progress {
    const week = Date.now() - 7 * 86_400_000, sum = this.db.prepare('SELECT COUNT(DISTINCT session_id) AS n, COALESCE(SUM(seconds),0) AS s FROM attempts').get() as Row, recent = this.db.prepare('SELECT COUNT(DISTINCT session_id) AS n, COUNT(*) AS a FROM attempts WHERE at > ?').get(week) as Row;
    const all = (this.db.prepare('SELECT feedback FROM attempts ORDER BY id').all() as Row[]).flatMap(feedbackOf), levels = this.levels();
    const early = all.slice(0, 5), late = all.slice(-5), rate = (x: Feedback[]) => x.reduce((n, f) => n + f.measurement.fillersPerHundred, 0) / Math.max(1, x.length), change = Math.round((rate(early) - rate(late)) * 10) / 10;
    return { skills: levels, sessions: sum.n, minutes: Math.round(sum.s / 60), suggestion: weakest(levels), weekly: recent.n ? `This week: ${recent.n} ${recent.n === 1 ? 'topic' : 'topics'}, ${recent.a} ${recent.a === 1 ? 'attempt' : 'attempts'}.${all.length >= 6 && change > 0 ? ` You use ${change} fewer fillers per 100 words than when you started.` : ''}` : 'No practice yet this week. Two minutes is enough.',
      mistakes: (this.db.prepare('SELECT said, better, COUNT(*) AS count FROM corrections GROUP BY lower(better) ORDER BY count DESC, MAX(at) DESC LIMIT 6').all() as Row[]).map((r) => ({ said: r.said, better: r.better, count: r.count })), ...(all.length > 1 ? { before: all[0]!.transcript.slice(0, 280), after: all.at(-1)!.transcript.slice(0, 280) } : {}) };
  }
}

/** An honest frame when nothing reliable is known about a topic: structure without invented facts. */
/** Feedback that cannot be read is left out, so the rest of the page still works. */
const feedbackOf = (r: Row): Feedback[] => { const f = parsed<Partial<Feedback>>(r.feedback, {}); return f.measurement && f.transcript !== undefined ? [f as Feedback] : []; };
function outline(topic: string): Brief {
  return { topic, origin: 'outline', summary: `I don't have checked facts about “${topic}”, so here is a clear shape for your answer instead. Say what it is in one sentence, explain why it matters, give one real example, and finish with your main point. Add a source document in Settings if you want me to use one.`, points: [{ label: 'Say what it is', keywords: wordsOf(topic).filter((w) => w.length > 3).slice(0, 4).concat('means', 'is a') }, { label: 'Why it matters', keywords: ['because', 'important', 'helps', 'useful', 'reason', 'matters'] }, { label: 'One real example', keywords: ['for example', 'for instance', 'example', 'such as', 'once', 'last'] }, { label: 'A clear ending', keywords: ['in short', 'so', 'overall', 'finally', 'in the end'] }], phrases: ['In simple words, it is…', 'It matters because…', 'For example…', 'So, in short…'], opening: `Let me explain ${topic} in simple words.`, ending: 'So, in short, that is why it matters.', followUps: ['Can you give me another example?', 'Why does that matter to you?', 'What would you tell a beginner?'] };
}

function merge(rules: Correction[], model: { said: string; better: string; why: string }[], text: string): Correction[] {
  const lower = text.toLowerCase(), out = [...rules];
  for (const x of model) {
    const at = lower.indexOf(x.said.toLowerCase());
    // The model must quote words that were really said, change them, and not repeat a rule.
    if (at < 0 || wordsOf(x.said).join(' ') === wordsOf(x.better).join(' ') || out.some((r) => r.said.toLowerCase().includes(x.said.toLowerCase()) || x.said.toLowerCase().includes(r.said.toLowerCase()))) continue;
    out.push({ said: text.slice(at, at + x.said.length), better: x.better, why: x.why, from: 'model' });
  }
  return out.slice(0, 8);
}

function praise(m: Measurement, points: { covered: boolean }[], corrections: Correction[]): string {
  const covered = points.filter((p) => p.covered).length;
  if (covered === points.length && points.length) return `You covered all ${covered} key points.`;
  if (m.structure.opening && m.structure.ending) return 'You opened clearly and closed clearly, so it was easy to follow.';
  if (m.words > 30 && !corrections.length) return 'I found no grammar mistakes in your sentences.';
  if (m.words > 30 && m.fillerTotal === 0) return 'You used no filler words at all.';
  if (m.wordsPerMinute && m.wordsPerMinute >= 110 && m.wordsPerMinute <= 165) return `Your pace was comfortable, at about ${m.wordsPerMinute} words a minute.`;
  if (covered) return `You explained ${covered === 1 ? 'one key point' : `${covered} key points`} in your own words.`;
  return 'You got started, and that is the hardest part.';
}

function chooseFixes(m: Measurement, corrections: Correction[], points: { label: string; covered: boolean }[], s: PracticeSession): Feedback['fixes'] {
  const fixes: (Feedback['fixes'][number] & { weight: number })[] = [], missing = points.filter((p) => !p.covered), c = corrections[0], formal = s.style === 'interview' || s.style === 'workplace';
  if (c) fixes.push({ weight: 60 + corrections.length * 5, title: 'Fix this sentence', detail: c.why, said: c.said, better: c.better });
  if (m.fillersPerHundred >= (formal ? 2.5 : 4)) fixes.push({ weight: 55 + m.fillersPerHundred * 3, title: 'Swap fillers for a short pause', detail: `I heard about ${m.fillerTotal}: ${m.fillers.map((f) => `“${f.word}” ${f.count}×`).join(', ')}. Pause instead.` });
  if (missing.length) fixes.push({ weight: 30 + (missing.length / points.length) * 60, title: 'Add a missing point', detail: missing[0]!.label });
  if (!m.structure.opening) fixes.push({ weight: formal ? 62 : 40, title: 'Open with your main point', detail: 'Start with one clear sentence.', better: s.brief.opening });
  if (!m.structure.ending) fixes.push({ weight: formal ? 58 : 35, title: 'Finish with a closing line', detail: 'Let the listener know you are done.', better: s.brief.ending });
  if (m.wordsPerMinute && m.wordsPerMinute > 175) fixes.push({ weight: 65, title: 'Slow down a little', detail: `You spoke at about ${m.wordsPerMinute} words a minute. Aim for 110 to 165.` });
  if (m.wordsPerMinute && m.wordsPerMinute < 90) fixes.push({ weight: 50, title: 'Keep it moving', detail: `You spoke at about ${m.wordsPerMinute} words a minute. Try it once more now that the ideas are ready.` });
  if (m.repeatedWords[0]) fixes.push({ weight: 38, title: `Vary “${m.repeatedWords[0].word}”`, detail: `You used it ${m.repeatedWords[0].count} times. Try a different word once or twice.` });
  if (formal && m.vagueWords.length > 1) fixes.push({ weight: 45, title: 'Use exact words', detail: `Replace ${m.vagueWords.slice(0, 3).map((w) => `“${w}”`).join(', ')} with something specific.` });
  return fixes.sort((a, b) => b.weight - a.weight).slice(0, 2).map(({ weight: _w, ...f }) => f);
}

function compare(before: Feedback, m: Measurement, points: { covered: boolean }[], mistakes: number): string[] {
  const out: string[] = [], b = before.measurement, had = before.points.filter((p) => p.covered).length, now = points.filter((p) => p.covered).length;
  if (now !== had) out.push(`Key points: ${had} → ${now}`);
  if (m.fillerTotal !== b.fillerTotal) out.push(`Fillers: ${b.fillerTotal} → ${m.fillerTotal}`);
  if (mistakes !== before.corrections.length) out.push(`Mistakes: ${before.corrections.length} → ${mistakes}`);
  if (m.wordsPerMinute && b.wordsPerMinute && Math.abs(m.wordsPerMinute - b.wordsPerMinute) > 8) out.push(`Pace: ${b.wordsPerMinute} → ${m.wordsPerMinute} words a minute`);
  if (!b.structure.ending && m.structure.ending) out.push('You added a clear ending');
  return out.length ? out : ['About the same as last time'];
}

function tipFor(skill: SkillId, m: Measurement, mistakes: Correction[]): string {
  if (skill === 'fillers') return `I heard ${m.fillers.map((f) => `“${f.word}”`).join(', ')}. Pause there instead.`;
  if (skill === 'sentences') return mistakes[0] ? `Try “${mistakes[0].better}” instead of “${mistakes[0].said}”.` : 'Use shorter sentences, one idea in each.';
  if (skill === 'wording') return m.vagueWords.length ? `Replace ${m.vagueWords.map((w) => `“${w}”`).join(', ')}.` : 'Vary the words you repeat.';
  if (skill === 'pace') return `You spoke at ${m.wordsPerMinute} words a minute with ${m.longPauses} long pauses.`;
  if (skill === 'fluency') return `You restarted ${m.restarts} times. Finish the sentence, even if it is not perfect.`;
  return !m.structure.opening ? 'Start with your main point.' : !m.structure.ending ? 'Add a closing line, such as “So, in short…”.' : 'Connect your ideas with because, first or for example.';
}
