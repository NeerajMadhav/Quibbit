/**
 * Finds what a text is mainly about: its topics and its most telling sentences.
 * Every sentence it returns was really written by the person. Nothing is reworded, so nothing can be invented, whatever the model.
 */
const COMMON = new Set(`about above actually after again against almost already also although always another anything around asked away back because been before being below better between both came can't cannot come could couldn't did didn't does doesn't doing don't done down during each either else enough even ever every everyone everything feel felt first from getting give given goes going gone good great have haven't having hello help here himself how however i'll i'm i've into isn't it's itself just keep kind know last later least less let's like little long look lots made make making many maybe mean might more most much must myself need never next nice nothing often okay only other others ourselves over people perhaps please point pretty quite rather really right said same saying says seem should shouldn't since some someone something sometimes soon still such sure take tell than thank thanks that that's their them themselves then there there's these they they're thing things think this those though thought through time today together told tomorrow tonight took towards tried trying under until upon used using very want wanted wants was wasn't week well went were what what's when where whether which while who whole will with within without won't would wouldn't yeah year years yes yesterday your yours yourself morning evening afternoon night days monday tuesday wednesday thursday friday saturday sunday question answer talk talking chat remember remind reminder note list quibbit otter english start started stop speak happened practise practice practising practicing quiz joke report weekly monthly summary louder slower dance climb breathe undo happened hour hours minute minutes`.split(/\s+/));
/** The part of a word that stays the same: "meeting", "meetings". */
export const stem = (w: string): string => { const s = w.toLowerCase().replace(/['’]s$/, ''); return s.length > 4 ? s.replace(/(?:ies|es|s)$/, (e) => (e === 'ies' ? 'y' : e === 'es' && /(?:[sxz]|ch|sh)es$/.test(s) ? '' : e === 'es' ? 'e' : /ss$/.test(s) ? 's' : '')) : s; };
export const content = (text: string): string[] => (text.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}][\p{L}\p{N}'-]{3,24}/gu) ?? []).filter((w) => !COMMON.has(w)).map(stem).filter((w) => w.length > 3 && !COMMON.has(w));

/** Words that come up in the most messages, best first. */
export function topicsOf(texts: string[], most = 5, once = true): string[] {
  const seen = new Map<string, number>(); for (const t of texts) for (const w of new Set(content(t))) seen.set(w, (seen.get(w) ?? 0) + 1);
  const order = [...seen].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length); return order.filter(([, n], i) => n > 1 || (once && i < 2)).slice(0, most).map(([w]) => w);
}
export const sentences = (text: string): string[] => (text.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|[^.!?]+[.!?]+/g) ?? []).map((s) => s.trim()).filter(Boolean);
/** The sentences that say the most, in the order they were said. */
export function keySentences(texts: string[], most: number): string[] {
  const all = texts.flatMap(sentences).filter((s) => { const n = s.split(' ').length; return n >= 5 && n <= 45 && !/\?$/.test(s); }), weight = new Map<string, number>(); for (const s of all) for (const w of new Set(content(s))) weight.set(w, (weight.get(w) ?? 0) + 1);
  return all.map((s, i) => { const w = [...new Set(content(s))]; return { s, i, n: w.reduce((n, x) => n + weight.get(x)!, 0) / Math.sqrt(s.split(' ').length + 3) + (i === 0 ? 0.6 : 0) + (/\b(?:because|so|decided|finished|plan|important|main|problem|result|deadline|must|need)\b/i.test(s) ? 0.5 : 0) }; })
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n).filter((x, k, l) => l.findIndex((y) => y.s === x.s) === k).slice(0, most).sort((a, b) => a.i - b.i).map(({ s }) => (s.length > 200 ? `${s.slice(0, 197).replace(/\s+\S*$/, '')}…` : s));
}
