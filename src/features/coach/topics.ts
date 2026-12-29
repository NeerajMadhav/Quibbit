/**
 * Practice topics that are not the same every day: the person's own ones, and fresh ideas mixed from their life and a bank of starters.
 * A good online or local model writes ideas too. A small one is not asked, because its ideas are often no real topics.
 */
import type { Db, Row } from '../../storage/database.ts';
import type { StyleId } from '../../shared/types.ts';
import type { ModelRouter } from '../../ai/router.ts';
import { AnswerCache } from '../../ai/cache.ts';

const ABOUT_THEM: Record<StyleId, string[]> = {
  interview: ['How does {x} make you a better candidate?', 'Tell me about a problem you solved with {x}', 'What did you learn from {x}?', 'Convince me that {x} matters for this job'],
  explain: ['Explain {x} to a ten-year-old', 'The biggest mistake people make about {x}', 'How would you start with {x} from zero?', 'Why {x} matters today'],
  casual: ['How did you get into {x}?', 'The best moment you had with {x}', 'Talk a friend into trying {x}', 'What annoys you about {x}?'],
  workplace: ['Give a two-minute update about {x}', 'Ask your manager for more time for {x}', 'Present one idea to improve {x}', 'Explain a delay with {x} to a client'],
};
const STARTERS: Record<StyleId, string[]> = {
  interview: ['Tell me about yourself in one minute', 'A time you disagreed with someone at work', 'A mistake you made and what changed after it', 'Why should we choose you?', 'Your proudest result, with numbers', 'How you handle two urgent tasks at once', 'A time you had to learn something fast', 'What would your last manager say about you?', 'Where do you want to be in three years?', 'A time you helped a teammate', 'How do you handle feedback you don’t like?', 'What questions do you have for us?'],
  explain: ['How a credit card works', 'Why the sky is blue', 'How to make your favourite dish', 'What inflation means for a family', 'How the internet finds a website', 'Why sleep matters', 'How a vaccine protects you', 'The rules of a sport you like', 'How to save money every month', 'What artificial intelligence can’t do', 'How planes stay in the air', 'Why habits are hard to break'],
  casual: ['The best meal you ever had', 'A film you could watch again and again', 'What you would do with a free month', 'A funny thing that happened at school', 'Your perfect Sunday', 'A place everyone should visit once', 'Something you changed your mind about', 'The most useful thing you own', 'A person who made you laugh this week', 'Cats, dogs or otters?', 'What was different when you were ten?', 'A small thing that makes your day better'],
  workplace: ['Say no to extra work, politely', 'Open a meeting and set the goal', 'Explain a problem without blaming anyone', 'Ask a colleague for help', 'Give kind but honest feedback', 'Sum up a long discussion in one minute', 'Interrupt politely in a call', 'Tell the team about a change', 'Ask for a raise', 'Welcome a new colleague', 'Push back on an unrealistic deadline', 'End a call that runs too long'],
};
const LOOK: Record<StyleId, string> = { interview: 'job interview questions', explain: 'things to explain in simple words', casual: 'casual conversation topics', workplace: 'situations at work to practise speaking about' };
const shuffle = <T>(l: T[], random: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };

export class TopicService {
  private db: Db; private router: Pick<ModelRouter, 'places' | 'chat'>; private random: () => number; private cache: AnswerCache;
  constructor(db: Db, router: Pick<ModelRouter, 'places' | 'chat'>, random: () => number = Math.random) { this.db = db; this.cache = new AnswerCache(db); this.router = router; this.random = random; }
  own(): { id: number; topic: string; style: StyleId }[] { return this.db.prepare('SELECT id, topic, style FROM topics ORDER BY created_at DESC, id DESC').all() as unknown as { id: number; topic: string; style: StyleId }[]; }
  add(topic: string, style: StyleId): void { const same = this.own().some((t) => t.style === style && t.topic.toLowerCase() === topic.toLowerCase()); if (same) throw new Error('That topic is already on your list.'); if (this.own().length >= 200) throw new Error('Your list is full. Remove a topic first.'); this.db.prepare('INSERT INTO topics (topic, style, created_at) VALUES (?,?,?)').run(topic, style, Date.now()); }
  remove(id: number): (() => void) | null { const r = this.db.prepare('SELECT * FROM topics WHERE id=?').get(id) as Row | undefined; if (!r) return null; this.db.prepare('DELETE FROM topics WHERE id=?').run(id); return () => { this.db.prepare('INSERT OR IGNORE INTO topics (topic, style, created_at) VALUES (?,?,?)').run(r.topic, r.style, r.created_at); }; }

  /** Six ideas that were not practised before. `subjects` are things from the person's life, such as interests and projects. */
  async fresh(style: StyleId, subjects: string[], share: boolean): Promise<string[]> {
    const done = new Set((this.db.prepare('SELECT DISTINCT lower(topic) AS t FROM sessions').all() as Row[]).map((r) => r.t as string)), fits = (t: string) => !done.has(t.toLowerCase());
    const mine = shuffle(subjects, this.random).slice(0, 3).map((x, i) => shuffle(ABOUT_THEM[style], this.random)[i % 4]!.replace('{x}', x)), bank = shuffle(STARTERS[style], this.random); const mixed = [...new Set([...mine, ...bank.filter(fits), ...bank])].slice(0, 6);
    // It writes more than fit, so the next "New ideas" is there at once.
    const key = `${style}|${[...subjects].sort().join('|')}`, spare = (this.cache.get('ideas', key)?.text ?? '').split('\n').filter((t) => t && fits(t)); if (spare.length >= 4) { this.cache.drop('ideas', key); return spare.slice(0, 6); }
    for (const s of await this.router.places()) if (!s.basic) try {
      const about = share && subjects.length ? ` The person cares about: ${shuffle(subjects, this.random).slice(0, 5).map((x) => x.replace(/[\r\n"<>]/g, ' ').slice(0, 60)).join(', ')}.` : '', text = await this.router.chat({ where: s.where, messages: [{ role: 'user', content: `Write 12 different ${LOOK[style]} for someone who practises speaking English.${about} One per line, under 12 words each, no numbers, nothing else.` }], maxTokens: 350, temperature: 1, signal: AbortSignal.timeout(15_000) });
      const lines = [...new Set(text.split('\n').map((l) => l.replace(/^[\s\d.)*•-]+/, '').replace(/[*_"“”]/g, '').trim()).filter((l) => l.length > 7 && l.length < 100 && /^\p{L}/u.test(l) && !/:$/.test(l) && fits(l)))]; if (lines.length < 4) continue;
      if (lines.length >= 10) this.cache.put('ideas', key, s.label, s.where, lines.slice(6).join('\n')); return lines.slice(0, 6);
    } catch { /* The ones by hand are always there. */ }
    return mixed;
  }
}
