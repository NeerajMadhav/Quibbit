/** The practice part of the chat: one kind correction at a time, then the next question about the topic. Works without any AI. */
import type { Correction, PracticeSession } from '../../shared/types.ts';
import { coverage } from '../coach/measure.ts';
import { oneNew } from '../../shared/words.ts';

const FINE = ['That was clear and correct.', 'Good sentence!', 'Nicely said.', 'I understood every word.'], GENERAL = ['Tell me about your day in three sentences.', 'What are you working on these days?', 'Describe your job or your studies to someone new.', 'What did you learn this week?', 'Tell me about a problem you solved.', 'What would you do with a free month?', 'Explain something you know well, in simple words.', 'What do you want to be better at, and why?'];
const MORE = ['Can you give me an example?', 'Why is that important?', 'Can you say it once more, in one sentence?', 'What would you tell a beginner?'];
/** The most useful correction, said the way a mentor would. At most two, because more is forgotten. */
export function remarks(found: Correction[], turn: number): string { const l = found.slice(0, 2); return l.length ? `Small fix: not “${l[0]!.said}”, but “${l[0]!.better}”. ${l[0]!.why}${l[1] ? ` And “${l[1].better}” instead of “${l[1].said}”.` : ''}` : FINE[turn % FINE.length]!; }
/** What to talk about next: the questions of the topic, then the points they have not mentioned yet, then something general. */
export function nextQuestion(s: Pick<PracticeSession, 'topic' | 'brief'> | null, turn: number, asked: string[], said: string): string {
  const fresh = (q: string) => !asked.some((a) => a.includes(q)); if (s) { const own = s.brief.followUps.filter(fresh); if (own[0]) return own[0]; const open = coverage(said, s.brief.points).filter((p) => !p.covered).map((p) => `What can you say about this: ${p.label.replace(/[.?!]+$/, '')}?`).filter(fresh); if (open[0]) return open[0]; return oneNew(MORE, turn, asked); }
  return oneNew(GENERAL, turn, asked);
}
