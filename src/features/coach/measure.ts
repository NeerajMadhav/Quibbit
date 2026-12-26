/** Turns a transcript and its audio timing into numbers. Everything here is counted, never estimated by a model. */
import type { Brief, Measurement, SkillScores, SpeechTiming, StyleId } from '../../shared/types.ts';

export const wordsOf = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu) ?? [];
export const sentencesOf = (text: string) => (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => wordsOf(s).length > 0);

/** "like" and "so" count only where they add nothing, so "I like tea" is never flagged. */
const FILLERS: [string, RegExp][] = [
  ['um', /\bu+m+\b/gi], ['uh', /\b(?:u+h+|er+m?|ah)\b/gi], ['like', /(?:,\s*like\b,?|\blike,|\b(?:was|is|and|so|it's) like(?=,| (?:um|uh|you know|really|super)))/gi], ['you know', /\byou know\b(?! (?:that|what|how|why|where|who|when|if|the|about|me|him|her|them|it))/gi],
  ['kind of', /\bkind of\b(?! (?:the|a|person|work|thing|problem|project)\b)(?<!(?:a|what|this|that|the|some|any|every|which|one|another) kind of)/gi], ['sort of', /\bsort of\b(?<!(?:a|what|this|that|the|some|any) sort of)/gi],
  ['basically', /\bbasically\b/gi], ['actually', /\bactually\b/gi], ['I mean', /\bi mean\b/gi], ['and stuff', /\b(?:and|or) (?:stuff|things) like that\b|\band stuff\b/gi],
];
const VAGUE = ['thing', 'things', 'stuff', 'something', 'nice', 'good', 'bad', 'very', 'really', 'lot', 'lots', 'etc'];
const STOP = new Set('the a an and or but so to of in on at for with from by as is are was were be been being am i you he she it we they me my your our their his her its this that these those there here have has had do does did not no yes can could will would should may might just also then than when what which who how why if because about into over out up down all any some more most very really um uh like know mean get got go one two'.split(' '));
const CONNECT = /\b(?:first(?:ly)?|second(?:ly)?|third(?:ly)?|then|next|after that|because|for example|for instance|however|but|also|in addition|so that|therefore|as a result|which means|this means|while|although|another|on the other hand|such as|finally)\b/gi;
const OPEN = /\b(?:my name is|i(?:'m| am) (?:a|an|going to|currently)|i(?:'d| would) like to|today|let me|i want to (?:talk|explain|share)|in (?:short|simple|my)|the main|basically|is (?:a|an|the|when|about)|means|refers to|i work|i have \w+ years)\b/i;
const CLOSE = /\b(?:in (?:short|summary|conclusion|the end)|to (?:sum up|summari[sz]e|conclude)|overall|so,? (?:that's|that is|this is|in)|that's (?:why|how|what|all)|that is (?:why|how|what)|finally|as a result|thank you|thanks|which is why|this is why|because of this|i(?:'m| am) (?:excited|looking forward)|i learned|i learnt|the result)\b/i;

export const LONG_PAUSE = 1.5;

export function measure(text: string, timing: SpeechTiming | null, topic = ''): Measurement {
  const words = wordsOf(text), sentences = sentencesOf(text);
  const fillers = FILLERS.map(([word, re]) => ({ word, count: (text.replace(/[’‘]/g, "'").match(re) ?? []).length })).filter((f) => f.count > 0);
  const fillerTotal = fillers.reduce((n, f) => n + f.count, 0);
  const counts = new Map<string, number>(); const topicWords = new Set(wordsOf(topic));
  for (const w of words) if (w.length > 3 && !STOP.has(w) && !topicWords.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  let restarts = 0;
  for (let i = 1; i < words.length; i++) if (words[i] === words[i - 1] && !['very', 'really', 'had', 'that', 'bye', 'no', 'yes', 'so'].includes(words[i]!)) restarts++;
  restarts += (text.match(/\b(\w+ \w+)[,. -]+\1\b/gi) ?? []).length;
  const first = sentences[0] ?? '', last = sentences.at(-1) ?? '';
  const mentions = (s: string) => wordsOf(s).some((w) => topicWords.has(w) && !STOP.has(w));
  const spoken = timing && timing.seconds > 1;
  return {
    words: words.length, wordsPerMinute: spoken ? Math.round(words.length / (timing.seconds / 60)) : null,
    pauses: spoken ? timing.pauses.filter((p) => p >= 0.5).length : null, longPauses: spoken ? timing.pauses.filter((p) => p >= LONG_PAUSE).length : null,
    longestPause: spoken ? Math.round(Math.max(0, ...timing.pauses) * 10) / 10 : null,
    fillers, fillerTotal, fillersPerHundred: words.length ? Math.round((fillerTotal / words.length) * 1000) / 10 : 0,
    repeatedWords: [...counts].filter(([, c]) => c >= 4 && c / words.length > 0.035).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([word, count]) => ({ word, count })),
    vagueWords: [...new Set(words.filter((w) => VAGUE.includes(w)))], restarts, averageSentence: sentences.length ? Math.round(words.length / sentences.length) : 0,
    structure: { opening: sentences.length > 1 && (OPEN.test(first) || mentions(first)), middle: new Set((text.match(CONNECT) ?? []).map((m) => m.toLowerCase())).size >= 2, ending: sentences.length > 2 && CLOSE.test(last) },
  };
}

/** The same answer without fillers and restarts, and with the corrections in place. The words stay the learner's own. */
export function polish(text: string, corrections: { said: string; better: string }[]): string {
  let t = text; for (const c of corrections) { const at = t.toLowerCase().indexOf(c.said.toLowerCase()); if (at >= 0) t = t.slice(0, at) + (/^[A-Z]/.test(t.slice(at)) ? c.better[0]!.toUpperCase() + c.better.slice(1) : c.better) + t.slice(at + c.said.length); }
  t = t.replace(/[’‘]/g, "'"); for (const [word, re] of FILLERS) if (!['actually', 'and stuff'].includes(word)) t = t.replace(re, (m) => (word === 'like' && /^(?:was|is|and|so|it's)/i.test(m) ? m.replace(/ like$/i, '') : ' '));
  return t.replace(/\b(\w+(?: \w+)?)(?:[, ]+\1\b)+/gi, '$1').replace(/\s+([,.!?])/g, '$1').replace(/([,.])(?:\s*,)+/g, '$1').replace(/\b(and|but|so|because|or),(?= )/gi, '$1').replace(/(^|[.!?]\s+),\s*/g, '$1').replace(/\s+/g, ' ').trim().replace(/(^|[.!?]\s+)([a-z])/g, (_m, a, b) => a + b.toUpperCase()).replace(/\bi\b(?=[ '])/g, 'I');
}

/** Spelling-tolerant check that a key point was mentioned. */
export function coverage(text: string, points: Brief['points']): { label: string; covered: boolean }[] {
  const said = ` ${wordsOf(text).join(' ')} `;
  const has = (k: string) => { const parts = wordsOf(k); return parts.every((w) => said.includes(` ${w.length > 4 ? w.replace(/(?:ing|ed|es|s|e)$/, '') : w}`)); };
  return points.map((p) => ({ label: p.label, covered: p.keywords.some(has) }));
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** 0–100 per skill. Spoken-only skills are left out for typed answers, never guessed. */
export function score(m: Measurement, mistakes: number, style: StyleId, level: number): SkillScores {
  const scores: SkillScores = {}, strict = style === 'interview' || style === 'workplace' ? 1.2 : 1, per100 = (n: number) => (m.words ? (n / m.words) * 100 : 0);
  if (m.words < 8) return scores;
  if (m.wordsPerMinute !== null) {
    const w = m.wordsPerMinute, off = w < 110 ? 110 - w : w > 165 ? w - 165 : 0;
    scores.pace = clamp(100 - off * 1.1 - (m.longPauses ?? 0) * 6 * strict);
    scores.fluency = clamp(100 - per100(m.restarts) * 12 - per100(m.longPauses ?? 0) * 9 - m.fillersPerHundred * 2);
  }
  scores.fillers = clamp(100 - m.fillersPerHundred * 9 * strict);
  scores.sentences = clamp(100 - per100(mistakes) * 14 * strict - (m.averageSentence > 32 ? (m.averageSentence - 32) * 1.5 : 0) - (m.averageSentence < 5 ? 15 : 0));
  scores.wording = clamp(100 - m.repeatedWords.length * 10 - m.vagueWords.length * 6 * strict);
  const target = [25, 40, 60, 80, 110][level - 1] ?? 40;
  scores.structure = clamp((m.structure.opening ? 34 : 0) + (m.structure.middle ? 33 : 0) + (m.structure.ending ? 33 : 0) - (m.words < target ? 20 : 0));
  return scores;
}
