/** Levels rise after steady success and ease after repeated difficulty, one skill at a time. */
import type { SkillId, SkillLevel } from '../../shared/types.ts';

/** Fundamentals first: this is also the order in which practice is suggested. */
export const SKILLS: SkillId[] = ['pace', 'fillers', 'sentences', 'wording', 'fluency', 'structure'];
export const skillName: Record<SkillId, string> = { pace: 'Pace and pauses', fillers: 'Fewer fillers', sentences: 'Sentences', wording: 'Word choice', fluency: 'Fluency', structure: 'Structure' };
export const PASS = [55, 62, 70, 77, 84];

export function advance(current: SkillLevel, score: number): SkillLevel {
  const recent = [...current.recent, score].slice(-4), pass = PASS[current.level - 1]!;
  const good = recent.filter((s) => s >= pass).length;
  if (current.level < 5 && recent.length >= 3 && good >= 3) return { skill: current.skill, level: current.level + 1, recent: [], change: `${skillName[current.skill]} moved up to level ${current.level + 1}: you met the target in ${good} of your last ${recent.length} sessions.` };
  if (current.level > 1 && recent.length >= 3 && recent.slice(-3).every((s) => s < pass - 10)) return { skill: current.skill, level: current.level - 1, recent: [], change: `${skillName[current.skill]} eased to level ${current.level - 1}, so you can rebuild it comfortably.` };
  return { skill: current.skill, level: current.level, recent, change: null };
}

export function weakest(levels: SkillLevel[]): { skill: SkillId; reason: string } {
  const average = (l: SkillLevel) => (l.recent.length ? l.recent.reduce((a, b) => a + b, 0) / l.recent.length : null);
  const known = levels.map((l) => ({ l, a: average(l) })).filter((x): x is { l: SkillLevel; a: number } => x.a !== null);
  if (!known.length) return { skill: 'pace', reason: 'A steady pace makes everything else easier, so it is a good place to start.' };
  const low = known.sort((a, b) => a.l.level - b.l.level || a.a - b.a || SKILLS.indexOf(a.l.skill) - SKILLS.indexOf(b.l.skill))[0]!;
  return { skill: low.l.skill, reason: `${skillName[low.l.skill]} is your lowest skill right now, averaging ${Math.round(low.a)} out of 100.` };
}
