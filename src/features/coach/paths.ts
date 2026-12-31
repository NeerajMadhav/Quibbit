/**
 * Learning paths: any topic as a few steps in a sensible order, each one a short practice of its own.
 * A capable model names the steps. Without one, they follow the order in which people explain things, so a path is always there.
 */
import { z } from 'zod';
import type { ModelRouter } from '../../ai/router.ts';
import { readJson } from '../../ai/router.ts';
import { quoted } from '../../ai/prompts/index.ts';
import type { LearningPath, StyleId } from '../../shared/types.ts';
import { parsed, type Db, type Row } from '../../storage/database.ts';

const ORDER: Record<StyleId, string[]> = {
  explain: ['The basics of {x}, in simple words', 'Why people care about {x}', 'Explain {x} step by step', 'A real example of {x}', 'What is good and bad about {x}', 'Common mistakes with {x}', 'Answer questions about {x}'],
  interview: ['Your experience with {x}, in one minute', 'Explain the basics of {x}', 'A project where you used {x}', 'A problem with {x} and how you solved it', 'Compare {x} with another choice', 'Hard questions about {x}', 'Your questions for the interviewer about {x}'],
  casual: ['How you first heard about {x}', 'What you like about {x}', 'A story about {x}', 'What annoys you about {x}', 'Ask a friend about {x}'],
  workplace: ['Introduce {x} to your team', 'Give a short update about {x}', 'Explain a problem with {x}', 'Ask for help or more time for {x}', 'Answer questions about {x}', 'Sum up {x} in one minute'],
};
const shape = z.object({ steps: z.array(z.string().trim().min(4).max(110)).min(3).max(8) }), schema = { type: 'object', properties: { steps: { type: 'array', items: { type: 'string' }, minItems: 5, maxItems: 7 } }, required: ['steps'] };
const MOST = 50;
/** "How solar panels work" is about solar panels, so the steps can name them in any sentence. */
const subject = (topic: string): string => { const t = topic.replace(/[.?!]+$/, '').replace(/^(?:about |to )/i, ''), s = /^how (?:do |does |to )?(.+?) (?:works?|functions?)$/i.exec(t)?.[1] ?? /^what (?:is|are) (.+)$/i.exec(t)?.[1] ?? t.replace(/^how to /i, ''); return s; };

export class PathService {
  private db: Db; private router: Pick<ModelRouter, 'places' | 'chat'>;
  constructor(db: Db, router: PathService['router']) { this.db = db; this.router = router; }
  private read = (r: Row): LearningPath => ({ id: r.id, topic: r.topic, style: r.style, steps: parsed<LearningPath['steps']>(r.steps, []) });
  list(): LearningPath[] { return (this.db.prepare('SELECT * FROM paths ORDER BY id DESC').all() as Row[]).map(this.read); }
  get(id: number): LearningPath | null { const r = this.db.prepare('SELECT * FROM paths WHERE id=?').get(id) as Row | undefined; return r ? this.read(r) : null; }

  /** The same topic twice gives the path that is there already, with what was done. */
  async make(topic: string, style: StyleId): Promise<LearningPath> {
    const name = topic.trim().replace(/\s+/g, ' '), here = () => this.list().find((p) => p.style === style && p.topic.toLowerCase() === name.toLowerCase()), had = here(); if (had) return had;
    if (this.list().length >= MOST) throw new Error('You have many paths already. Remove one first.');
    const steps = (await this.ask(name, style)) ?? ORDER[style].map((s) => s.replace('{x}', subject(name))), again = here(); if (again) return again; // Asked for twice while the first one was being written.
    const id = Number(this.db.prepare('INSERT INTO paths (topic, style, steps, created_at) VALUES (?,?,?,?)').run(name[0]!.toUpperCase() + name.slice(1), style, JSON.stringify(steps.map((title) => ({ title, done: false }))), Date.now()).lastInsertRowid); return this.get(id)!;
  }
  private async ask(topic: string, style: StyleId): Promise<string[] | null> {
    for (const p of await this.router.places()) if (!p.basic) try {
      const reply = await this.router.chat({ where: p.where, messages: [{ role: 'system', content: `Make a learning path for someone who practises ${style === 'interview' ? 'answering job interview questions' : 'speaking'} in English about the topic. Give 5 to 7 steps from the basics to the hard parts. Each step is one concrete thing to say or explain, under 12 words, and names the subject itself. Reply only as JSON: {"steps": ["..."]}` }, { role: 'user', content: quoted('topic', topic) }], maxTokens: 400, temperature: 0.3, signal: AbortSignal.timeout(20_000), schema }), r = shape.safeParse(readJson(reply));
      const steps = r.success ? [...new Set(r.data.steps.map((s) => s.replace(/^[\s\d.)*•-]+/, '').replace(/[*_]/g, '').trim()).filter((s) => s.length > 3))] : []; if (steps.length >= 3) return steps;
    } catch { /* The fixed order is always there. */ }
    return null;
  }
  tick(id: number, step: number, done: boolean): void { const p = this.get(id); if (!p?.steps[step]) throw new Error('That step no longer exists.'); p.steps[step].done = done; this.db.prepare('UPDATE paths SET steps=? WHERE id=?').run(JSON.stringify(p.steps), id); }
  /** The step that is meant. What is said is often only its beginning, such as "What DNS is". */
  step(said: string): { title: string; style: StyleId } | null { const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), want = key(said); if (want.split(' ').length < 2) return null; for (const p of this.list()) { const s = p.steps.find((x) => key(x.title) === want) ?? p.steps.find((x) => want.split(' ').length > 2 && key(x.title).includes(want)); if (s) return { title: s.title, style: p.style }; } return null; }
  /** A practice about this step has ended. Returns the path when it belonged to one. */
  finished(topic: string): LearningPath | null { for (const p of this.list()) { const at = p.steps.findIndex((s) => s.title.toLowerCase() === topic.toLowerCase()); if (at >= 0) { this.tick(p.id, at, true); return this.get(p.id); } } return null; }
  remove(id: number): (() => void) | null { const r = this.db.prepare('SELECT * FROM paths WHERE id=?').get(id) as Row | undefined; if (!r) return null; this.db.prepare('DELETE FROM paths WHERE id=?').run(id); return () => { this.db.prepare('INSERT INTO paths (topic, style, steps, created_at) VALUES (?,?,?,?)').run(r.topic, r.style, r.steps, r.created_at); }; }
}
